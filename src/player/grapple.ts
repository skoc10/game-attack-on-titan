import * as THREE from 'three';
import type { Game } from '../game';
import type { Giant } from '../enemies/giant';
import type { Player } from './player';
import { CFG } from '../data/config';
import { FLIGHT, ropeWave } from '../systems/flight';

const G = CFG.grapple;
const dir = new THREE.Vector3();
const tmp = new THREE.Vector3();
const from = new THREE.Vector3();
const side = new THREE.Vector3();
const pt = new THREE.Vector3();
const prev = new THREE.Vector3();
const next = new THREE.Vector3();
const AHEAD = new THREE.Vector3(0, 0, 1);
/** Telin çizildiği parça sayısı. */
const SEG = 30;

/** Kancanın ucu: sivri bir gövde ve geriye açılan üç tırnak (+Z ileri, metre). */
function clawMesh() {
  const steel = new THREE.MeshStandardMaterial({ color: 0xb4bbc2, roughness: 0.32, metalness: 0.75 });
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 8).rotateX(Math.PI / 2), steel);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.12, 8).rotateX(Math.PI / 2), steel);
  tail.position.z = -0.16;
  g.add(core, tail);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const barb = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.15, 6).rotateX(-Math.PI / 2 + 0.55), steel);
    barb.position.set(0, 0.05, -0.05);
    const arm = new THREE.Group();
    arm.rotation.z = a;
    arm.add(barb);
    g.add(arm);
  }
  g.visible = false;
  return g;
}

export interface AimHit {
  point: THREE.Vector3;
  giant: Giant | null;
}

/** Kanca Teçhizatı: nişan alınan yüzeye saplanır, oyuncuyu sarkaç gibi çeker. */
export class Grapple {
  active = false;
  readonly anchor = new THREE.Vector3();
  giant: Giant | null = null;
  /** Çift kancada eş kanca: bu kanca bırakılınca o da bırakılır. */
  link: Grapple | null = null;
  /** Kancayı koparan bir deve saplandığından beri geçen süre. */
  private tug = 0;
  private readonly local = new THREE.Vector3();
  private readonly ray = new THREE.Raycaster();
  /** Görünen tel: kameraya dönük ince şerit; atılınca dalgalanır, gerilince düzleşir. */
  private readonly rope: THREE.Mesh;
  private readonly ropePos: THREE.BufferAttribute;
  private readonly claw: THREE.Group;
  /** Telin ucunun şu anki yeri ve atıldığından beri geçen süre. */
  private readonly head = new THREE.Vector3();
  private age = 0;
  private landed = false;
  /** Bırakılınca geri sarılma süresi; −1: sarılmıyor. */
  private rewind = -1;

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry();
    this.ropePos = new THREE.BufferAttribute(new Float32Array((SEG + 1) * 6), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.ropePos);
    const idx: number[] = [];
    for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geo.setIndex(idx);
    this.rope = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xa4abb1, side: THREE.DoubleSide }));
    this.rope.frustumCulled = false;
    this.rope.visible = false;
    this.rope.raycast = () => {};
    this.claw = clawMesh();
    scene.add(this.rope, this.claw);
  }

  /** Nişangâhın gösterdiği, menzil içindeki tutunma noktası. */
  aim(game: Game): AimHit | null {
    this.ray.setFromCamera(game.cursor, game.camera);
    this.ray.near = game.camEff * 0.85;
    this.ray.far = G.range + game.camEff + 20;
    const targets: THREE.Object3D[] = [...game.world.grappleTargets];
    for (const g of game.giants) if (g.alive) targets.push(g.body.root);
    const hits = this.ray.intersectObjects(targets, true);
    for (const h of hits) {
      if (h.point.distanceTo(game.player.pos) > G.range) return null;
      return { point: h.point, giant: (h.object.userData.giant as Giant | undefined) ?? null };
    }
    return null;
  }

  /** `from` noktasından `d` yönüne (birim vektör) atılan ışının menzil içindeki tutunma noktası. */
  aimRay(game: Game, from: THREE.Vector3, d: THREE.Vector3): AimHit | null {
    this.ray.set(from, d);
    this.ray.near = 0.5;
    this.ray.far = G.range;
    const targets: THREE.Object3D[] = [...game.world.grappleTargets];
    for (const g of game.giants) if (g.alive) targets.push(g.body.root);
    const h = this.ray.intersectObjects(targets, true)[0];
    return h ? { point: h.point.clone(), giant: (h.object.userData.giant as Giant | undefined) ?? null } : null;
  }

  fire(game: Game) {
    const p = game.player;
    if (p.gas <= 0) return false;
    const hit = this.aim(game);
    if (!hit) return false;
    this.attach(hit.point, hit.giant);
    p.onGround = false;
    game.audio.hook();
    return true;
  }

  attach(point: THREE.Vector3, giant: Giant | null) {
    this.active = true;
    this.tug = 0;
    this.anchor.copy(point);
    this.giant = giant;
    if (giant) {
      giant.body.root.updateWorldMatrix(true, false);
      giant.body.root.worldToLocal(this.local.copy(point));
    }
    this.age = 0;
    this.landed = false;
    this.rewind = -1;
  }

  release() {
    if (this.active) this.rewind = 0;
    this.active = false;
    this.giant = null;
    if (this.link?.active) this.link.release();
  }

  /** Halat kuvvetlerini oyuncunun hızına uygular. */
  apply(dt: number, p: Player, pull = 1) {
    if (!this.active) return;
    if (this.giant) {
      if (this.giant.gone || (!this.giant.alive && this.giant.stateT > 0.6)) {
        this.release();
        return;
      }
      this.giant.body.root.updateWorldMatrix(true, false);
      this.giant.body.root.localToWorld(this.anchor.copy(this.local));
      if (this.giant.type.snapsHook && this.giant.alive) {
        this.tug += dt;
        if (this.tug >= G.snap) {
          p.breakHook(this.giant, this.anchor);
          return;
        }
      }
    }
    dir.copy(this.anchor).sub(tmp.set(p.pos.x, p.pos.y + 1, p.pos.z));
    const dist = dir.length();
    if (dist < 1e-4) return;
    dir.multiplyScalar(1 / dist);
    if (dist > G.holdDist) {
      p.vel.addScaledVector(dir, G.reelAccel * p.reelNow * pull * dt);
      p.gas -= G.gasPerSec * p.gasUse * dt;
    } else {
      // Tutunma noktasında asılı kal.
      p.vel.multiplyScalar(Math.max(0, 1 - 8 * dt));
      p.vel.y += CFG.player.gravity * 0.55 * dt;
    }
    const vr = p.vel.dot(dir);
    if (vr < 0) p.vel.addScaledVector(dir, -vr);
    if (p.gas <= 0) {
      p.gas = 0;
      this.release();
    }
  }

  /** Teli ve ucundaki kancayı çizer. `hip`: telin çıktığı kalça (1 sağ, −1 sol). */
  updateLine(game: Game, hip: number, dt: number) {
    const show = this.active || this.rewind >= 0;
    this.rope.visible = this.claw.visible = show;
    if (!show) return;
    const p = game.player;
    const c = Math.cos(p.faceYaw);
    const s = Math.sin(p.faceYaw);
    from.set(p.pos.x - c * 0.19 * hip, p.pos.y + 0.98, p.pos.z + s * 0.19 * hip);
    let wave = this.age;
    if (this.active) {
      this.age += dt;
      wave = this.age;
      const d = from.distanceTo(this.anchor);
      const k = Math.min(1, (this.age * FLIGHT.hookSpeed) / Math.max(1, d));
      this.head.lerpVectors(from, this.anchor, k);
      if (k >= 1 && !this.landed) {
        // Saplandı: taştan kıvılcım ve toz, etten birkaç damla.
        this.landed = true;
        if (this.giant) game.particles.burst(this.anchor, 6, 5, 0.35, 0xb01812, 0.7, -14);
        else {
          game.particles.burst(this.anchor, 9, 8, 0.3, 0xffd9a0, 0.6, -14);
          game.smoke.burst(this.anchor, 4, 2.4, 0.7, 0xa89a88, 0.5, 0.2, 0.7, 1.2);
        }
      }
    } else {
      // Geri sarılır: uç, avcının beline döner.
      this.rewind += dt;
      const k = this.rewind / FLIGHT.rewind;
      if (k >= 1) {
        this.rewind = -1;
        this.rope.visible = this.claw.visible = false;
        return;
      }
      this.head.lerp(from, 1 - Math.exp(-dt * (8 + k * 40)));
      wave = 0.1 + this.rewind * 0.6;
    }
    dir.copy(this.head).sub(from);
    const len = Math.max(0.01, dir.length());
    dir.multiplyScalar(1 / len);
    side.set(dir.z, 0, -dir.x);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    // Tel kendi ağırlığıyla hafifçe sarkar; asılı dururken daha çok.
    const sag = len * 0.006 + Math.max(0, 1 - len / 12) * 0.05;
    const eye = game.camera.position;
    const at = (i: number, out: THREE.Vector3) => {
      const u = i / SEG;
      const w = ropeWave(u, wave, len);
      out.copy(from).addScaledVector(dir, u * len).addScaledVector(side, w);
      out.y += w * 0.55 - Math.sin(Math.PI * u) * sag;
      return out;
    };
    at(0, prev);
    at(0, pt);
    for (let i = 0; i <= SEG; i++) {
      at(Math.min(SEG, i + 1), next);
      tmp.copy(next).sub(prev).cross(side.copy(eye).sub(pt));
      // Uzaktaki tel de en az bir piksel kalınlıkta görünür.
      const l = tmp.length();
      tmp.multiplyScalar(l > 1e-6 ? Math.max(0.013, eye.distanceTo(pt) * 0.00085) / l : 0);
      this.ropePos.setXYZ(i * 2, pt.x + tmp.x, pt.y + tmp.y, pt.z + tmp.z);
      this.ropePos.setXYZ(i * 2 + 1, pt.x - tmp.x, pt.y - tmp.y, pt.z - tmp.z);
      side.set(dir.z, 0, -dir.x);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      prev.copy(pt);
      pt.copy(next);
    }
    this.ropePos.needsUpdate = true;
    this.claw.position.copy(this.head);
    this.claw.quaternion.setFromUnitVectors(AHEAD, dir);
  }
}
