import * as THREE from 'three';
import type { Game } from '../../game';
import { clamp, lerp, turnToward } from '../../core/rng';
import { FORMS, type FormId } from '../../data/titans';
import { Giant } from '../../enemies/giant';
import { BOSSES, GIANT_TYPES, shifterType, type BossId, type CommonKind, type GiantType } from '../../enemies/giantTypes';
import { applyGait, autoBend, buildHumanoid, disposeHumanoid, setLean, setMood, setTwist, settleHips, type Humanoid } from '../../enemies/humanoid';
import { gaitPose, runAmount, strideLength } from '../../systems/gait';

/** Sahnedeki oyuncunun kim olduğu: asker, sıradan dev, bölüm sonu devi ya da dönüşümcü. */
export type Role = 'soldier' | 'hooded' | CommonKind | `boss:${BossId}` | `form:${FormId}`;

/**
 * Ne yaptığı: hidden görünmez, idle durur, reach elini uzatır, point ileriyi gösterir, run hedefine koşar,
 * roar kükrer, rise yerin altından çıkar, drop gökten iner.
 */
export type Deed = 'hidden' | 'idle' | 'reach' | 'point' | 'run' | 'roar' | 'rise' | 'drop';

function typeOf(role: string): { type: GiantType; form: (typeof FORMS)[FormId] | null } {
  if (role.startsWith('boss:')) return { type: BOSSES[role.slice(5) as BossId], form: null };
  if (role.startsWith('form:')) {
    const f = FORMS[role.slice(5) as FormId];
    return { type: shifterType(f), form: f };
  }
  return { type: GIANT_TYPES[role as CommonKind], form: null };
}

/** Yapay zekâsı olmayan, yalnızca sahnede oynatılan gövde. */
export class Actor {
  readonly body: Humanoid;
  readonly h: number;
  readonly pos = new THREE.Vector3();
  readonly human: boolean;
  yaw = 0;
  deed: Deed = 'idle';
  /** Başladığından beri geçen süre. */
  t = 0;
  goal: THREE.Vector3 | null = null;
  speed = 0;
  private pace = 0;
  private phase = Math.random() * 6;
  private readonly giant: Giant | null;
  private readonly lantern: THREE.Object3D | null = null;
  /** Yerin yüksekliği. */
  ground = 0;

  constructor(private readonly game: Game, readonly role: Role) {
    this.human = role === 'soldier' || role === 'hooded';
    if (this.human) {
      this.giant = null;
      this.h = 1.78;
      const cloak = role === 'hooded' ? 0x26303a : 0x2a5a3a;
      const skin = [0xf2cfae, 0xe0b48e, 0xc99a78][Math.floor(Math.random() * 3)];
      this.body = buildHumanoid(this.h, { skin, top: cloak, sleeve: cloak, legs: 0xd8d0c0, boots: 0x3a2a1c, hair: role === 'hooded' ? 0xd9b85a : 0x3a2618, hairStyle: 'short', eye: 0x2a2a2a }, { style: 'human', female: role === 'hooded' });
      game.scene.add(this.body.root);
      if (role === 'hooded') {
        this.hood(cloak);
        this.lantern = this.makeLantern();
      }
    } else {
      const { type, form } = typeOf(role);
      this.giant = new Giant(type, 0, 0, game, form);
      this.body = this.giant.body;
      this.h = this.giant.h;
      setMood(this.body, 1.2, 1);
    }
    this.body.root.visible = false;
  }

  /** Başlık: başın çevresinde derin bir kumaş, omuzlarda kısa pelerin. */
  private hood(color: number) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, envMapIntensity: 0.4, side: THREE.DoubleSide });
    this.body.mats.push(mat);
    // Küre geriye yatık durur: açık ağzı öne bakar, kenarı alnın ve yanakların önüne taşar.
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.096, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.63), mat);
    hood.rotation.x = -1.28;
    hood.position.set(0, 0.076, -0.006);
    hood.scale.set(0.98, 1.1, 1.16);
    hood.castShadow = true;
    this.body.head.add(hood);
    const cloth = new THREE.CylinderGeometry(0.058, 0.19, 0.27, 56, 8, true);
    const P = cloth.attributes.position;
    for (let i = 0; i < P.count; i++) {
      // Kumaş omuzdan dökülür: aşağı indikçe derinleşen kıvrımlar, düz olmayan etek.
      const a = Math.atan2(P.getX(i), P.getZ(i));
      const down = 0.5 - P.getY(i) / 0.27;
      const fold = (Math.sin(a * 9 + 0.6) * 0.6 + Math.sin(a * 5 + 2) * 0.5 + Math.sin(a * 14) * 0.25) * 0.085 * down * down;
      const belly = Math.sin(Math.min(1, down * 1.7) * Math.PI * 0.5) * 0.2 - down * 0.16;
      P.setXYZ(i, P.getX(i) * (1 + fold + belly), P.getY(i) + Math.sin(a * 3 + 1) * 0.008 * down, P.getZ(i) * (1 + fold + belly));
    }
    cloth.computeVertexNormals();
    const cape = new THREE.Mesh(cloth, mat);
    cape.position.set(0, 0.7, -0.01);
    cape.scale.set(1.06, 1, 0.86);
    cape.castShadow = true;
    this.body.torso.add(cape);
  }

  private makeLantern() {
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.5, metalness: 0.7 });
    const fire = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.6) });
    this.body.mats.push(iron, fire);
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), fire);
    flame.scale.y = 1.5;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.022, 8), iron);
    top.position.y = 0.036;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.03, 0.01, 8), iron);
    base.position.y = -0.033;
    g.add(flame, top, base);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.066, 4), iron);
      bar.position.set(Math.cos(a) * 0.024, 0, Math.sin(a) * 0.024);
      g.add(bar);
    }
    g.position.set(0, -0.075, 0.01);
    this.body.handL.add(g);
    return g;
  }

  /** `y`: durduğu zemine yakın bir yükseklik (surun tepesi, iskele); yoksa arazi. */
  place(x: number, z: number, yaw: number, y = this.game.world.heightAt(x, z)) {
    this.ground = this.game.world.groundAt(x, z, y + 1);
    this.pos.set(x, this.ground, z);
    this.yaw = yaw;
  }

  act(deed: Deed, goal: THREE.Vector3 | null = null, speed = 0) {
    this.deed = deed;
    this.t = 0;
    this.goal = goal;
    this.speed = speed;
    if (deed === 'rise') this.pos.y = this.ground - this.h * 1.02;
    if (deed === 'drop') this.pos.y = this.ground + 62;
  }

  update(dt: number) {
    const g = this.game;
    const b = this.body;
    this.t += dt;
    b.root.visible = this.deed !== 'hidden';
    if (!b.root.visible) return;
    let want = 0;
    if (this.deed === 'run' && this.goal) {
      const dx = this.goal.x - this.pos.x;
      const dz = this.goal.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.4) {
        want = this.speed;
        this.yaw = turnToward(this.yaw, Math.atan2(dx, dz), (this.human ? 9 : 2.4) * dt);
        const step = Math.min(d, this.pace * dt);
        this.pos.x += (dx / d) * step;
        this.pos.z += (dz / d) * step;
        const y = this.pos.y;
        this.ground = g.world.groundAt(this.pos.x, this.pos.z, y + 0.6);
        this.pos.y = this.ground;
      }
    }
    this.pace = lerp(this.pace, want, 1 - Math.exp(-dt * 5));
    if (this.deed === 'rise') {
      // Taşları yararak doğrulur.
      const u = clamp(this.t / 1.5, 0, 1);
      this.pos.y = this.ground - this.h * 1.02 * (1 - u * u * (3 - 2 * u));
      if (u < 1 && Math.random() < dt * 40) {
        const a = Math.random() * Math.PI * 2;
        g.smoke.emit(this.pos.x + Math.sin(a) * 4, this.ground + 1, this.pos.z + Math.cos(a) * 4, Math.sin(a) * 7, 5, Math.cos(a) * 7, 1.6, 0xa89a82, 1, 5, 1.2);
      }
    } else if (this.deed === 'drop') {
      const u = clamp(this.t / 0.7, 0, 1);
      const was = this.pos.y;
      this.pos.y = this.ground + 62 * (1 - u * u);
      if (this.pos.y <= this.ground && was > this.ground) {
        g.blasts.dustRing(this.pos.x, this.pos.z, 4, 26, 0xa89a82, 34);
        g.rings.spawn(this.pos.x, this.ground + 0.4, this.pos.z, 34, 0xe0d4b8, 0.7);
        g.shakeCam(1.1);
        g.audio.explosion(this.pos.x, this.pos.z);
      }
    }
    this.pose(dt);
    b.root.position.copy(this.pos);
    b.root.rotation.set(0, this.yaw, 0);
    if (this.lantern) this.lantern.rotation.x = -b.armL.rotation.x - b.foreL.rotation.x + Math.sin(this.t * 2.1) * 0.08;
  }

  private pose(dt: number) {
    const b = this.body;
    const k = 1 - Math.exp(-dt * 10);
    const br = Math.sin(this.t * 1.6 + this.phase);
    if (this.pace > 0.3) {
      this.phase += (this.pace * dt * Math.PI * 2) / strideLength(this.pace, this.h);
      const gait = gaitPose(this.phase, runAmount(this.pace, this.h), Math.min(1, this.pace / (this.h * 0.4)));
      applyGait(b, gait, 1 - Math.exp(-dt * 30), { arms: this.human });
      if (!this.human) {
        // Koşan devin iki eli önde, avına uzanır.
        b.armL.rotation.x = lerp(b.armL.rotation.x, -1.05 + gait.armL * 0.4, k);
        b.armR.rotation.x = lerp(b.armR.rotation.x, -1.2 + gait.armR * 0.4, k);
        b.foreL.rotation.x = lerp(b.foreL.rotation.x, -0.55, k);
        b.foreR.rotation.x = lerp(b.foreR.rotation.x, -0.45, k);
      }
      b.jaw.rotation.x = lerp(b.jaw.rotation.x, this.human ? b.jawRest : b.jawRest + 0.35, k);
      return;
    }
    let aL = this.lantern ? -0.55 : 0.05 + br * 0.03;
    let aR = 0.02 - br * 0.03;
    let outL = 0.1;
    let outR = 0.1;
    let elL = this.lantern ? -0.75 : -0.3;
    let elR = -0.32;
    let lean = 0.03 + br * 0.015;
    let twist = 0;
    let head = 0;
    let jaw = b.jawRest;
    if (this.deed === 'reach') {
      // El uzatır: kol omuz hizasına yakın öne gelir, gövde ona doğru hafifçe döner.
      const u = clamp(this.t / 0.9, 0, 1);
      const e = u * u * (3 - 2 * u);
      aR = lerp(aR, -1.28 + br * 0.02, e);
      elR = lerp(elR, -0.14, e);
      outR = lerp(outR, 0.04, e);
      twist = 0.22 * e;
      lean = 0.12 * e;
      head = 0.1;
    } else if (this.deed === 'point') {
      aR = -1.5;
      elR = -0.06;
      outR = 0.12;
      twist = 0.18;
      head = -0.06;
    } else if (this.deed === 'roar' || this.deed === 'rise') {
      const u = clamp(this.t / 0.5, 0, 1);
      aL = aR = lerp(-0.4, 0.55, u);
      outL = outR = 0.55 * u;
      elL = elR = -0.75;
      lean = lerp(0.5, -0.1, clamp(this.t / 1.1, 0, 1));
      head = -0.5 * u;
      jaw = this.t > 0.5 ? 0.95 : 0.3;
    } else if (this.deed === 'drop') {
      const land = this.t > 0.7 ? Math.exp(-(this.t - 0.7) * 2.4) : 0;
      aL = aR = this.t < 0.7 ? -2.6 : lerp(-0.2, 0.45, 1 - land);
      outL = outR = 0.5;
      lean = 0.1 + land * 0.55;
      head = -0.3;
      jaw = 0.8;
    } else if (!this.human) {
      outL = outR = 0.12;
    }
    settleHips(b, k);
    b.legL.rotation.x = lerp(b.legL.rotation.x, 0.04, k);
    b.legR.rotation.x = lerp(b.legR.rotation.x, -0.08, k);
    setLean(b, lean, k);
    setTwist(b, twist, 0, k);
    b.armL.rotation.x = lerp(b.armL.rotation.x, aL, k);
    b.armR.rotation.x = lerp(b.armR.rotation.x, aR, k);
    b.armL.rotation.z = lerp(b.armL.rotation.z, -outL, k);
    b.armR.rotation.z = lerp(b.armR.rotation.z, outR, k);
    b.head.rotation.x = lerp(b.head.rotation.x, head, k);
    b.head.rotation.y = lerp(b.head.rotation.y, -twist, k);
    b.jaw.rotation.x = lerp(b.jaw.rotation.x, jaw, k);
    autoBend(b, k, { elbowL: elL, elbowR: elR, kneeL: 0.06, kneeR: 0.1 });
  }

  dispose() {
    if (this.giant) {
      this.giant.dispose(this.game.scene);
      return;
    }
    this.game.scene.remove(this.body.root);
    disposeHumanoid(this.body);
  }
}
