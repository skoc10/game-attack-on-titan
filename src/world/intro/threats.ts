import * as THREE from 'three';
import type { Game } from '../../game';
import { masonryMaterial, rockMaterial, stoneSurface, woodMaterial } from '../../core/masonry';
import { treeMaterial } from '../../core/foliage';
import { clamp, lerp, smooth } from '../../core/rng';
import { applyGait } from '../../enemies/humanoid';
import { gaitPose, strideLength } from '../../systems/gait';
import { KIND } from '../../systems/fxRules';
import type { Beat } from '../../systems/escape';
import { pineGeo, rockGeo } from '../treeGeo';
import { Actor, type Role } from './actor';
import { GiantHand } from './hand';
import { frame, offset, type Frame, type Track } from './track';
import { TUNNEL } from './tunnel';

/** Koşu boyunca çıkan tehlike. `u`: darbeye göre saniye (eksi = daha inmedi, artı = geçti). */
export interface Threat {
  update(u: number, dt: number): void;
  dispose(): void;
}

/** Tehlikenin biçimi: duvardan çıkan el, yandan atılan dev, üstten aşan dev, kaya, devrilen ağaç. */
export type ThreatKind = { kind: 'hand'; scale: number; skin: number; muscle?: number } | { kind: 'lunge'; role: Role; sink?: number } | { kind: 'leap'; role: Role } | { kind: 'rock' } | { kind: 'trunk' };

export interface ThreatCtx {
  game: Game;
  track: Track;
  rubble: Rubble;
  /** Kayaların geldiği yan: 1 sağ, −1 sol, 0 önden. */
  from: number;
  /** Ortadan kaçılan şeridin uzaklığı (m). */
  lane: number;
  /** Bir önceki tehlikeden bu yana geçen süre (sn). */
  since: number;
}

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const d = new THREE.Vector3();
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();

/** Kopan taşlar: hepsi tek çizimde; düşer, seker, durur. */
export class Rubble {
  private readonly mesh: THREE.InstancedMesh;
  private readonly list: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: THREE.Vector3; t: number }[] = [];
  private next = 0;
  private static readonly N = 220;

  constructor(private readonly game: Game, private readonly floor: (x: number, z: number, y: number) => number) {
    const mat = masonryMaterial(stoneSurface(0.14, 0.14), { color: new THREE.Color(1.3, 1.22, 1.1) });
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, Rubble.N);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    m.makeScale(0, 0, 0);
    for (let i = 0; i < Rubble.N; i++) {
      this.list.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: new THREE.Vector3(), t: -1 });
      this.mesh.setMatrixAt(i, m);
    }
    game.scene.add(this.mesh);
  }

  /** `at`tan `dir` yönüne `n` taş savurur. */
  burst(at: THREE.Vector3, dir: THREE.Vector3, n: number, speed: number, size = 1, spread = 0.9) {
    const r = Math.random;
    for (let i = 0; i < n; i++) {
      const o = this.list[this.next];
      this.next = (this.next + 1) % Rubble.N;
      o.p.set(at.x + (r() - 0.5) * spread, at.y + (r() - 0.5) * spread, at.z + (r() - 0.5) * spread);
      const k = speed * (0.35 + r());
      o.v.set(dir.x * k + (r() - 0.5) * speed * 0.9, dir.y * k + r() * speed * 0.35, dir.z * k + (r() - 0.5) * speed * 0.9);
      o.r.set(r() * 6, r() * 6, r() * 6);
      o.w.set((r() - 0.5) * 16, (r() - 0.5) * 16, (r() - 0.5) * 16);
      const z = size * (0.13 + r() * r() * 0.42);
      o.s.set(z * (1 + r() * 0.8), z * (0.6 + r() * 0.3), z * (0.7 + r() * 0.5));
      o.t = 0;
    }
  }

  update(dt: number) {
    let any = false;
    this.list.forEach((o, i) => {
      if (o.t < 0) return;
      any = true;
      o.t += dt;
      o.v.y -= 22 * dt;
      o.p.addScaledVector(o.v, dt);
      const y = this.floor(o.p.x, o.p.z, o.p.y) + o.s.y * 0.4;
      if (o.p.y < y) {
        o.p.y = y;
        if (o.v.y < 0) o.v.y *= -0.28;
        o.v.x *= 0.6;
        o.v.z *= 0.6;
        o.w.multiplyScalar(0.45);
      }
      o.r.x += o.w.x * dt;
      o.r.y += o.w.y * dt;
      o.r.z += o.w.z * dt;
      const k = o.t > 5 ? Math.max(0, 1 - (o.t - 5)) : 1;
      if (k === 0) o.t = -1;
      this.mesh.setMatrixAt(i, m.compose(o.p, q.setFromEuler(o.r), c.copy(o.s).multiplyScalar(k)));
    });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}

/** Tek bir dönüşümcü kovalıyorsa bu kadar saniye sonra (kameranın ardında) kaybolur: aynı anda iki tane görünmez. */
const GONE = 0.78;
const sign = (beat: Beat) => (beat.side === 'left' ? -1 : beat.side === 'right' ? 1 : 0);
const easeOut = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;

/** Tünelin duvarını ya da tavanını delip çıkan dev eli: önce açılır, yoklar; sonra yolun ortasına atılıp kapanır. */
class HandThreat implements Threat {
  private readonly hand: GiantHand;
  private readonly hole: THREE.Group;
  private readonly f: Frame;
  private readonly s: number;
  private burst = false;
  private grabbed = false;
  private t = 0;

  constructor(private readonly x: ThreatCtx, private readonly beat: Beat, k: Extract<ThreatKind, { kind: 'hand' }>) {
    this.s = sign(beat);
    this.f = x.track.at(beat.s, frame());
    this.hand = new GiantHand(x.game.scene, k.scale, k.skin, k.muscle);
    this.hand.root.visible = false;
    // Sol taraftan çıkan el aynalanır: başparmak hep üstte kalır.
    if (this.s < 0) this.hand.root.scale.x *= -1;
    this.hole = new THREE.Group();
    const R = k.scale * 0.046;
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < 18; i++) {
      const an = (i / 18) * Math.PI * 2;
      const r = R * (0.86 + Math.random() * 0.36);
      pts.push(new THREE.Vector2(Math.cos(an) * r, Math.sin(an) * r));
    }
    const dark = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(pts)), new THREE.MeshBasicMaterial({ color: 0x020202, side: THREE.DoubleSide }));
    this.hole.add(dark);
    // Deliğin kıyısında yerinden oynamış taşlar.
    const stone = masonryMaterial(stoneSurface(0.12, 0.12), { color: new THREE.Color(0.75, 0.7, 0.66) });
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const p of pts) {
      const o = new THREE.Mesh(box, stone);
      o.position.set(p.x * 1.05, p.y * 1.05, -0.04);
      o.scale.set(0.34 + Math.random() * 0.26, 0.24 + Math.random() * 0.12, 0.2 + Math.random() * 0.22);
      o.rotation.set((Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, Math.atan2(p.y, p.x) + Math.PI / 2 + (Math.random() - 0.5) * 0.5);
      this.hole.add(o);
    }
    this.hole.visible = false;
    x.game.scene.add(this.hole);
  }

  /** Elin çıktığı yer ve içeri bakan yön. */
  private root(out: THREE.Vector3, dir: THREE.Vector3) {
    const { half, spring } = TUNNEL;
    if (this.s === 0) {
      offset(this.f, 0, spring + half - 0.1, 0, out);
      dir.set(0, -1, 0);
    } else {
      offset(this.f, this.s * (half - 0.08), 1.75, 0, out);
      dir.set(Math.cos(this.f.yaw) * this.s, 0, -Math.sin(this.f.yaw) * this.s);
    }
  }

  update(u: number, dt: number) {
    const g = this.x.game;
    const lead = this.beat.lead;
    const on = u > -lead && u < 1.3;
    this.hand.root.visible = on;
    if (!on) return;
    this.t += dt;
    this.root(a, b);
    if (!this.burst) {
      this.burst = true;
      this.hole.visible = true;
      this.hole.position.copy(a).addScaledVector(b, 0.1);
      this.hole.lookAt(c.copy(a).add(b));
      this.x.rubble.burst(a, b, 46, 9, 0.8, this.hand.scale * 0.07);
      for (let i = 0; i < 12; i++) g.smoke.emit(a.x + b.x * 0.5, a.y + b.y * 0.5, a.z + b.z * 0.5, b.x * 5 + (Math.random() - 0.5) * 5, b.y * 3 + (Math.random() - 0.3) * 3, b.z * 5 + (Math.random() - 0.5) * 5, 1.1, 0x6a5c4a, 0.4, 1.3, 1.4, KIND.smoke);
      g.audio.crumble(a.x, a.z, 1.1);
      g.shakeCam(0.45);
    }
    const reach = this.s === 0 ? TUNNEL.spring + TUNNEL.half - 1.25 : TUNNEL.half + 1.1;
    const out = easeOut((u + lead) / 0.28) * reach * 0.52;
    const dive = smooth(-0.34, 0.02, u);
    const back = smooth(0.42, 1.25, u);
    const ext = lerp(lerp(out, reach, dive), -0.8, back);
    // Yoklarken koşana doğru döner, atılırken yolu baştan başa süpürür.
    const turn = lerp(0.62, -0.06, dive);
    const sway = Math.sin(this.t * 5.3) * 0.12 * (1 - dive);
    d.set(-Math.sin(this.f.yaw), 0, -Math.cos(this.f.yaw)); // koşana doğru
    c.copy(b).addScaledVector(d, turn + sway);
    if (this.s !== 0) c.y += lerp(0.16 + sway * 0.6, -0.12, dive);
    c.normalize();
    a.addScaledVector(c, ext);
    // Avuç koşana bakar.
    this.hand.aim(a, c, d.negate().addScaledVector(THREE.Object3D.DEFAULT_UP, this.s === 0 ? 0 : 0.25));
    const grip = smooth(-0.1, 0.16, u);
    const claw = 0.2 + Math.sin(this.t * 6) * 0.07;
    this.hand.pose({ curl: lerp(claw, 0.9, grip), spread: lerp(1.15, 0.25, grip), wrist: lerp(-0.25 + sway, lerp(0.38, 0.55, grip), dive) }, this.t);
    if (u > 0 && !this.grabbed) {
      this.grabbed = true;
      g.audio.stomp(0.9);
      g.shakeCam(0.35);
    }
  }

  dispose() {
    this.hand.dispose();
    this.x.game.scene.remove(this.hole);
    this.hole.traverse((o) => {
      const k = o as THREE.Mesh;
      if (!k.geometry) return;
      k.geometry.dispose();
      (k.material as THREE.Material).dispose();
    });
  }
}

/** Devi bir koşu karesine sokar; kolları ayrıca verilir. */
function runPose(act: Actor, phase: number, k: number) {
  applyGait(act.body, gaitPose(phase, 0.9, 1), k);
}

/** Yolun kıyısından atılan dev: eğilip iki koluyla yolu süpürür. */
class LungeThreat implements Threat {
  private readonly act: Actor;
  private readonly f: Frame;
  private readonly s: number;
  /** Darbe anında devin yoldan uzaklığı ve çömelme payı: el tam koşanın geçtiği yere insin diye ölçülür. */
  private readonly lat: number;
  private readonly drop: number;
  private readonly face: number;
  private phase = Math.random() * 6;
  private spoke = false;
  private hit = false;
  private readonly sink: number;
  private readonly alone: boolean;

  constructor(private readonly x: ThreatCtx, private readonly beat: Beat, k: Extract<ThreatKind, { kind: 'lunge' }>) {
    this.s = sign(beat) || 1;
    this.f = x.track.at(beat.s, frame());
    this.act = new Actor(x.game, k.role);
    this.alone = k.role.startsWith('form:');
    const act = this.act;
    const h = act.h;
    // Yüzü yola, biraz da koşana dönüktür.
    this.face = Math.atan2(Math.cos(this.f.yaw) * this.s, -Math.sin(this.f.yaw) * this.s) + this.s * 0.3;
    this.strike(0, 1);
    act.body.root.position.set(0, 0, 0);
    act.body.root.rotation.set(0, this.face, 0);
    act.body.root.updateMatrixWorld(true);
    act.body.handL.getWorldPosition(a);
    act.body.handR.getWorldPosition(b);
    a.add(b).multiplyScalar(0.5);
    // Elin yola doğru uzanışı: sağ yön (−cos, sin).
    const over = -(a.x * -Math.cos(this.f.yaw) + a.z * Math.sin(this.f.yaw)) * this.s;
    this.lat = Math.max(3.4, over - 0.15);
    this.sink = (k.sink ?? 0) * h;
    this.drop = k.sink ? 0 : clamp((a.y - 1.3) / h, 0, 0.17);
  }

  /** Vuruş duruşu: `u` −0.5 gerilir, 0 eller yolun ortasında, 0.5 savrulup geçmiştir. */
  private strike(u: number, k: number) {
    const o = this.act.body;
    const w = smooth(-0.5, -0.16, u);
    const s = smooth(-0.2, 0.04, u);
    const r = smooth(0.1, 0.75, u);
    const lean = lerp(lerp(0.35, 0.05, w), 0.95, s) * (1 - r * 0.45);
    const arm = lerp(lerp(-1.2, -2.7, w), -1.45, s) + r * 0.5;
    const sq = s * (1 - r * 0.4);
    const set = (q0: THREE.Object3D, x0: number) => (q0.rotation.x = lerp(q0.rotation.x, x0, k));
    set(o.chest, lean);
    set(o.tilt, 0.12 * sq);
    o.tilt.position.y = lerp(o.tilt.position.y, -(this.drop ?? 0) * sq, k);
    o.chest.rotation.y = lerp(o.chest.rotation.y, lerp(0.45, -0.5, smooth(-0.2, 0.3, u)) * this.s, k);
    o.tilt.rotation.y = lerp(o.tilt.rotation.y, 0, k);
    set(o.armL, arm);
    set(o.armR, arm + 0.1);
    o.armL.rotation.z = lerp(o.armL.rotation.z, 0.1, k);
    o.armR.rotation.z = lerp(o.armR.rotation.z, -0.1, k);
    set(o.foreL, lerp(-0.9, -0.16, s));
    set(o.foreR, lerp(-0.9, -0.12, s));
    const bend = (this.drop ?? 0) * 7 * sq;
    set(o.legL, -0.45 * s - bend * 0.55);
    set(o.legR, 0.28 * s - bend * 0.5);
    set(o.shinL, 0.2 + 0.35 * s + bend);
    set(o.shinR, 0.3 + bend);
    set(o.head, -0.55 * s);
    set(o.jaw, o.jawRest + lerp(0.2, 0.8, s));
  }

  update(u: number, dt: number) {
    const g = this.x.game;
    const act = this.act;
    const b0 = act.body;
    const early = Math.min(this.beat.lead + 0.9, this.alone ? this.x.since - GONE : 9);
    const on = u > -early && u < (this.alone ? GONE : 2.2);
    b0.root.visible = on;
    if (!on) return;
    if (!this.spoke && u > -this.beat.lead) {
      this.spoke = true;
      offset(this.f, this.s * 12, 0, 0, a);
      g.audio.giant('shriek', act.h, a.x, a.z, 2);
      if (this.sink === 0) g.demolition.rampage(a.x, a.z, 6, a, 2);
    }
    // Yola kadar koşar, son yarım saniyede gerilip atılır.
    const run = clamp((u + early) / (early - 0.42), 0, 1);
    const lat = this.sink > 0 ? this.lat : lerp(this.lat + 15, this.lat, easeOut(run));
    offset(this.f, this.s * lat, 0, 0, a);
    if (this.sink > 0) a.y -= this.sink + (1 - easeOut(run)) * act.h * 0.6;
    else a.y = g.world.groundAt(a.x, a.z, this.f.y + 1.5);
    b0.root.position.copy(a);
    b0.root.rotation.set(0, this.face, 0);
    if (u < -0.45 && this.sink === 0) {
      const v = (15 / early) * 1.5 * (1 - run * 0.6);
      this.phase += (v * dt * Math.PI * 2) / strideLength(v, act.h);
      runPose(act, this.phase, 1 - Math.exp(-dt * 24));
      b0.armL.rotation.x = lerp(b0.armL.rotation.x, -1.2, 0.3);
      b0.armR.rotation.x = lerp(b0.armR.rotation.x, -1.3, 0.3);
      b0.jaw.rotation.x = lerp(b0.jaw.rotation.x, 0.6, 0.2);
    } else this.strike(u, 1 - Math.exp(-dt * 26));
    if (u > 0 && !this.hit) {
      this.hit = true;
      offset(this.f, 0, 0.3, 0, a);
      d.set(Math.cos(this.f.yaw) * this.s, 0.5, -Math.sin(this.f.yaw) * this.s);
      this.x.rubble.burst(a, d, 16, 7, 0.7, 2);
      g.smoke.burst(a, 8, 6, 1, 0xa89a82, 1.2, 1, 2, 1.2);
      g.shakeCam(0.5);
      g.audio.stomp(1);
    }
  }

  dispose() {
    this.act.dispose();
  }
}

/** Yolun bir yanından öbürüne, koşanın başının üstünden atlayan dev: altından kayılır. */
class LeapThreat implements Threat {
  private readonly act: Actor;
  private readonly f: Frame;
  private readonly s: number;
  private phase = Math.random() * 6;
  private spoke = false;
  private landed = false;
  private readonly alone: boolean;
  private static readonly HALF = 0.72;

  constructor(private readonly x: ThreatCtx, private readonly beat: Beat, k: Extract<ThreatKind, { kind: 'leap' }>) {
    this.s = Math.random() < 0.5 ? -1 : 1;
    this.f = x.track.at(beat.s, frame());
    this.act = new Actor(x.game, k.role);
    this.alone = k.role.startsWith('form:');
  }

  update(u: number, dt: number) {
    const g = this.x.game;
    const act = this.act;
    const o = act.body;
    const H = LeapThreat.HALF;
    const early = Math.max(LeapThreat.HALF + 0.05, Math.min(this.beat.lead + 0.7, this.alone ? this.x.since - GONE : 9));
    const on = u > -early && u < (this.alone ? GONE : 2.4);
    o.root.visible = on;
    if (!on) return;
    const h = act.h;
    // Gittiği yön: `s` yanından öbür yana.
    const yaw = Math.atan2(Math.cos(this.f.yaw) * this.s, -Math.sin(this.f.yaw) * this.s);
    if (!this.spoke && u > -this.beat.lead) {
      this.spoke = true;
      offset(this.f, this.s * 14, 0, 0, a);
      g.audio.giant('shriek', h, a.x, a.z, 2.4);
    }
    const span = 13 + h * 0.6;
    o.root.rotation.order = 'YXZ';
    if (u < -H) {
      // Kıyıdan koşarak gelir, son adımda yaylanır.
      const r = (u + early) / (early - H);
      offset(this.f, this.s * lerp(span + 16, span, r), 0, 0, a);
      a.y = g.world.groundAt(a.x, a.z, this.f.y + 1.5);
      o.root.position.copy(a);
      o.root.rotation.set(0.35 * r, yaw, 0);
      const v = 16 / Math.max(0.3, early - H);
      this.phase += (v * dt * Math.PI * 2) / strideLength(v, h);
      runPose(act, this.phase, 1 - Math.exp(-dt * 24));
      return;
    }
    const w = clamp(u / H, -1, 1);
    const slide = u > H ? easeOut((u - H) / 0.9) : 0;
    const pitch = lerp(1.05, 1.62, (w + 1) / 2);
    // Gövdenin ortası yolun üstünden geçerken altında koşanın kayacağı kadar boşluk kalır.
    const lat = -this.s * (w * span + slide * 6);
    const y = this.f.y + lerp(h * 0.16, 2.15 + h * 0.07, 1 - w * w);
    offset(this.f, lat, 0, 0, a);
    a.y = y;
    d.set(Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch));
    o.root.position.copy(a).addScaledVector(d, -h * 0.55);
    o.root.rotation.set(pitch, yaw, 0);
    const k = 1 - Math.exp(-dt * 16);
    const set = (q0: THREE.Object3D, v: number) => (q0.rotation.x = lerp(q0.rotation.x, v, k));
    set(o.armL, -2.5);
    set(o.armR, -2.75);
    set(o.foreL, -0.35);
    set(o.foreR, -0.2);
    set(o.legL, 0.35);
    set(o.legR, -0.25);
    set(o.shinL, 0.5);
    set(o.shinR, 0.95);
    set(o.chest, -0.1);
    set(o.tilt, 0);
    set(o.head, -0.75);
    set(o.jaw, 0.85);
    if (u > H && !this.landed) {
      this.landed = true;
      g.blasts.dustRing(a.x, a.z, 3, 18, 0xa89a82, 24);
      g.shakeCam(0.6);
      g.audio.stomp(1.3);
      this.x.rubble.burst(a, d.set(-Math.cos(this.f.yaw) * -this.s, 0.4, 0), 14, 8, 0.9, 3);
    }
  }

  dispose() {
    this.act.dispose();
  }
}

/** Fırlatılan kaya: yan şeride iner ya da yolun üstünden alçak geçer. */
class RockThreat implements Threat {
  private readonly mesh: THREE.Mesh;
  private readonly f: Frame;
  private readonly s: number;
  private readonly cross: number;
  private readonly r: number;
  private hit = false;
  private warned = false;

  constructor(private readonly x: ThreatCtx, private readonly beat: Beat) {
    this.s = sign(beat);
    this.cross = x.from || (Math.random() < 0.5 ? -1 : 1);
    this.f = x.track.at(beat.s, frame());
    this.r = this.s === 0 ? 1.35 : 1.75;
    this.mesh = new THREE.Mesh(rockGeo(), rockMaterial({ vertexColors: true, color: 0xb8afa0 }, 0.3, 0));
    this.mesh.scale.set(this.r, this.r * 0.9, this.r * 1.1);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    x.game.scene.add(this.mesh);
  }

  update(u: number, dt: number) {
    const g = this.x.game;
    const fly = this.beat.lead + 0.55;
    const on = u > -fly && u < 4;
    this.mesh.visible = on;
    if (!on) return;
    const mid = this.s * (this.x.lane * 0.42);
    if (!this.warned && u > -this.beat.lead) {
      this.warned = true;
      offset(this.f, mid, 0.25, 0, a);
      if (this.s !== 0) g.rings.spawn(a.x, a.y, a.z, this.r * 1.7, 0xff3b2f, this.beat.lead);
      g.audio.whistle();
    }
    const M = this.mesh;
    if (this.s === 0) {
      // Seken kaya: uzaktan gelip başın hemen üstünden öbür yana geçer.
      if (u > 1.6) {
        M.visible = false;
        return;
      }
      offset(this.f, -this.cross * u * 30, 1.72 + this.r + u * u * (u < 0 ? 26 : -9), 0, a);
      M.position.copy(a);
      M.rotation.x += dt * 9;
      M.rotation.z += dt * 7;
      if (u < 0 && Math.random() < dt * 40) g.smoke.emit(a.x, a.y, a.z, 0, 0.5, 0, 0.7, 0x9a8f7c, 0.3, 0.9, 1);
      return;
    }
    if (u < 0) {
      const t = -u;
      // Yüksekten, geldiği yandan alçalır.
      offset(this.f, mid + this.cross * t * 24, this.r * 0.55 + t * 21 - t * t * 3, t * 17, a);
      M.position.copy(a);
      M.rotation.x += dt * 7;
      M.rotation.y += dt * 4;
      if (Math.random() < dt * 50) g.smoke.emit(a.x, a.y, a.z, 0, 0.5, 0, 0.8, 0x9a8f7c, 0.3, 1, 1);
      return;
    }
    if (!this.hit) {
      this.hit = true;
      offset(this.f, mid, this.r * 0.4, 0, a);
      M.position.copy(a);
      this.x.rubble.burst(a, d.set(0, 1, 0), 34, 9, 1, 2);
      g.smoke.burst(a, 16, 9, 1.3, 0xa89a82, 1.5, 1, 2.6, 1.4);
      g.rings.spawn(a.x, a.y, a.z, 9, 0xe0d4b8, 0.5);
      g.audio.explosion(a.x, a.z);
      g.shakeCam(0.8);
    }
  }

  dispose() {
    this.x.game.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Yola devrilen çam: kütüğünün üstüne yaslanıp asılı kalır, altından kayılır. */
class TrunkThreat implements Threat {
  private readonly rig = new THREE.Group();
  private readonly stump: THREE.Mesh;
  private readonly tree: THREE.InstancedMesh;
  private readonly f: Frame;
  private readonly s: number;
  private cracked = false;
  private hit = false;
  private static readonly H = 40;

  constructor(private readonly x: ThreatCtx, private readonly beat: Beat) {
    this.s = Math.random() < 0.5 ? -1 : 1;
    this.f = x.track.at(beat.s, frame());
    const H = TrunkThreat.H;
    this.tree = new THREE.InstancedMesh(pineGeo(false), treeMaterial(0.02, 45), 1);
    this.tree.setMatrixAt(0, m.compose(a.set(0, 0, 0), q.identity(), b.set(1.0, H, 1.0)));
    this.tree.setColorAt(0, new THREE.Color(0.9, 0.9, 0.86));
    this.tree.frustumCulled = false;
    this.tree.castShadow = true;
    this.rig.add(this.tree);
    this.stump = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 1.9, 14), woodMaterial(0x4a3626));
    this.stump.castShadow = true;
    offset(this.f, this.s * 7.6, 0, 0, a);
    a.y = x.game.world.heightAt(a.x, a.z);
    // Gövde yolun üstünde, koşanın başından biraz yukarıda durur.
    this.stump.position.set(a.x, Math.max(a.y + 0.9, this.f.y + 0.95), a.z);
    this.rig.position.set(a.x, this.f.y + 2.15, a.z);
    x.game.scene.add(this.rig, this.stump);
  }

  update(u: number, dt: number) {
    const g = this.x.game;
    const early = this.beat.lead + 0.5;
    const k = clamp((u + early) / early, 0, 1);
    // Önce ağır, sonra hızlanarak yatar; inince bir kez seker.
    const fall = (Math.PI / 2) * k ** 2.6 - (u > 0 ? Math.sin(Math.min(1, u * 3.2) * Math.PI) * 0.035 : 0);
    const yaw = Math.atan2(Math.cos(this.f.yaw) * this.s, -Math.sin(this.f.yaw) * this.s);
    this.rig.quaternion.setFromEuler(e.set(fall, yaw, 0, 'YXZ'));
    if (!this.cracked && u > -early) {
      this.cracked = true;
      g.audio.crumble(this.rig.position.x, this.rig.position.z, 1);
      this.x.rubble.burst(this.rig.position, d.set(0, 0.6, 0), 10, 6, 0.6);
    }
    if (k > 0.1 && k < 1 && Math.random() < dt * 30) {
      b.set(0, 12 + Math.random() * 24, 0).applyQuaternion(this.rig.quaternion).add(this.rig.position);
      g.particles.emit(b.x, b.y, b.z, (Math.random() - 0.5) * 3, 0.5, (Math.random() - 0.5) * 3, 2, 0x4f6b34, -1.5, 0.2, 0, KIND.leaf);
    }
    if (u > 0 && !this.hit) {
      this.hit = true;
      for (let i = 0; i < 12; i++) {
        b.set((Math.random() - 0.5) * 6, 10 + i * 2.4, 0).applyQuaternion(this.rig.quaternion).add(this.rig.position);
        g.smoke.emit(b.x, this.f.y + 0.6, b.z, (Math.random() - 0.5) * 7, 2.5, (Math.random() - 0.5) * 7, 1.5, 0x8f8468, 0.5, 2.4, 1.3);
      }
      g.audio.stomp(1.6);
      g.shakeCam(0.8);
    }
  }

  dispose() {
    this.x.game.scene.remove(this.rig, this.stump);
    this.tree.geometry.dispose();
    (this.tree.material as THREE.Material).dispose();
    this.tree.dispose();
    this.stump.geometry.dispose();
    (this.stump.material as THREE.Material).dispose();
  }
}

export function makeThreat(x: ThreatCtx, beat: Beat, k: ThreatKind): Threat {
  if (k.kind === 'hand') return new HandThreat(x, beat, k);
  if (k.kind === 'lunge') return new LungeThreat(x, beat, k);
  if (k.kind === 'leap') return new LeapThreat(x, beat, k);
  if (k.kind === 'trunk') return new TrunkThreat(x, beat);
  return new RockThreat(x, beat);
}
