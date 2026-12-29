import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodMaterial } from '../core/masonry';
import { CFG } from '../data/config';
import type { Game } from '../game';
import { armsSpots, type ArmsSpot } from './city';
import type { World } from './world';

interface Stand extends ArmsSpot {
  y: number;
  /** Kutuda duran kılıç takımı ve bir sonrakinin dolmasına kalan süre. */
  stock: number;
  timer: number;
}

const m = new THREE.Matrix4();
const base = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Matrix4().makeScale(0, 0, 0);

/** Kapalı kutular: yığın düzeni (sağ, yukarı, ön, dönüş). Açık kutu önde ve ortadadır. */
const CLOSED: [number, number, number, number][] = [
  [1.75, 0, -0.35, 0.12],
  [1.65, 0.86, -0.4, -0.18],
  [-1.8, 0, -0.5, -0.1],
];
const tint = (g: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/**
 * Kılıç ikmal yerleri: üst üste kapalı kutular ve ağzı açık bir kılıç kutusu. Açık kutudaki kılıçlar görünür;
 * alındıkça azalır, zamanla yeniden dolar. Şatoda, her demircide, sur kapılarında ve karakollarda bulunur.
 */
export class Armory {
  readonly stands: Stand[] = [];
  private readonly swords: THREE.InstancedMesh;

  constructor(scene: THREE.Scene, private readonly world: World) {
    const spots = armsSpots();
    // Karakolların avlusunda da birer ikmal yeri durur.
    for (const l of world.landmarks) if (l.kind === 'fort') spots.push({ x: l.sx, z: l.sz, face: Math.atan2(l.sx - l.x, l.sz - l.z), name: l.name || 'Karakol' });
    for (const s of spots) {
      const at = this.clear(s);
      this.stands.push({ ...s, ...at, y: world.heightAt(at.x, at.z), stock: CFG.arms.stock, timer: 0 });
    }
    const n = this.stands.length;
    const wood = woodMaterial(0x7a5632);
    const iron = new THREE.MeshLambertMaterial({ color: 0x34343a });
    const bands = (h: number) => mergeGeometries([-0.52, 0.52].map((x) => box(0.12, h + 0.03, 0.89, x, h / 2, 0)))!;
    const closed = mergeGeometries([box(1.5, 0.7, 0.86, 0, 0.35, 0), box(1.56, 0.14, 0.92, 0, 0.77, 0)])!;
    // Açık kutu: dört yan, taban ve arkaya devrilmiş kapak.
    const lid = new THREE.BoxGeometry(1.66, 0.12, 0.96).translate(0, 0.06, -0.48).rotateX(1.15).translate(0, 0.74, -0.46);
    const open = mergeGeometries([box(1.6, 0.74, 0.08, 0, 0.37, 0.42), box(1.6, 0.74, 0.08, 0, 0.37, -0.42), box(0.08, 0.74, 0.8, 0.76, 0.37, 0), box(0.08, 0.74, 0.8, -0.76, 0.37, 0), box(1.5, 0.1, 0.8, 0, 0.05, 0), lid])!;
    // Kılıç: uzun düz namlu, demir balçak, deri kabza; kabzası yukarıda durur.
    const sword = mergeGeometries([
      tint(box(0.018, 0.95, 0.05, 0, 0.475, 0), 0xdfe5ec),
      tint(box(0.05, 0.035, 0.16, 0, 0.97, 0), 0x7d858d),
      tint(box(0.035, 0.24, 0.045, 0, 1.1, 0), 0x4a3222),
      tint(box(0.045, 0.03, 0.055, 0, 1.23, 0), 0xc9a24a),
    ])!;
    const pole = mergeGeometries([tint(new THREE.CylinderGeometry(0.05, 0.07, 4.4, 6).translate(-2.9, 2.2, -0.7), 0x4a3524), tint(box(1.0, 1.5, 0.04, -2.36, 3.4, -0.7), 0x8e1f22), tint(box(0.1, 0.8, 0.06, -2.36, 3.45, -0.7), 0xe8d9b0), tint(box(0.42, 0.09, 0.06, -2.36, 3.2, -0.7), 0xe8d9b0)])!;
    const inst = (g: THREE.BufferGeometry, mat: THREE.Material, k: number) => {
      const im = new THREE.InstancedMesh(g, mat, k);
      im.castShadow = true;
      im.receiveShadow = true;
      scene.add(im);
      return im;
    };
    const vc = new THREE.MeshLambertMaterial({ vertexColors: true });
    const cl = inst(closed, wood, n * CLOSED.length);
    const cb = inst(bands(0.84), iron, n * CLOSED.length);
    const op = inst(open, wood, n);
    const ob = inst(bands(0.74), iron, n);
    const pl = inst(pole, vc, n);
    this.swords = inst(sword, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.45 }), n * CFG.arms.stock * 2);
    this.stands.forEach((s, i) => {
      base.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.face, 0)), one.clone());
      CLOSED.forEach(([x, y, z, r], k) => {
        m.compose(v.set(x, y, z), q.setFromEuler(e.set(0, r, 0)), one).premultiply(base);
        cl.setMatrixAt(i * CLOSED.length + k, m);
        cb.setMatrixAt(i * CLOSED.length + k, m);
      });
      op.setMatrixAt(i, base);
      ob.setMatrixAt(i, base);
      pl.setMatrixAt(i, base);
      this.layout(i);
    });
    for (const im of [cl, cb, op, ob, pl, this.swords]) im.computeBoundingSphere();
  }

  /** Bir yapının ya da ağacın içine düşen nokta yakındaki açık yere kayar. */
  private clear(s: ArmsSpot) {
    const w = this.world;
    let { x, z } = s;
    for (let k = 0; k < 24 && (w.solidAt(x, w.heightAt(x, z) + 0.8, z, 1.6) || w.treeNear(x, z, 1.8)); k++) {
      const a = k * 2.4;
      x = s.x + Math.sin(a) * (2 + k * 0.8);
      z = s.z + Math.cos(a) * (2 + k * 0.8);
    }
    return { x, z };
  }

  /** Açık kutudaki kılıçları stoka göre dizer: takım başına iki kılıç, kabzaları yukarıda, hafif dağınık. */
  private layout(i: number) {
    const s = this.stands[i];
    const N = CFG.arms.stock;
    base.compose(v.set(s.x, s.y, s.z), q.setFromEuler(e.set(0, s.face, 0)), one);
    for (let k = 0; k < N * 2; k++) {
      const id = i * N * 2 + k;
      if (k >= s.stock * 2) {
        this.swords.setMatrixAt(id, zero);
        continue;
      }
      const col = k % N;
      const row = k < N ? 0 : 1;
      const wob = Math.sin(id * 12.9) * 0.5;
      m.compose(v.set(-0.6 + (col * 1.2) / (N - 1), 0.1, row ? -0.16 : 0.16), q.setFromEuler(e.set((row ? -0.16 : 0.13) + wob * 0.1, wob * 0.6, wob * 0.16)), one).premultiply(base);
      this.swords.setMatrixAt(id, m);
    }
    this.swords.instanceMatrix.needsUpdate = true;
  }

  near(pos: THREE.Vector3) {
    return this.stands.find((s) => Math.hypot(s.x - pos.x, s.z - pos.z) < CFG.arms.reach && Math.abs(s.y - pos.y) < 3) ?? null;
  }

  /** En yakın ikmal yeri (haritada ve uyarılarda gösterilir). */
  nearest(x: number, z: number) {
    return this.stands.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
  }

  /** E: açık kutudan kılıçları alır; bıçaklar ve mermi de yanında gelir. */
  take(s: Stand, g: Game) {
    const p = g.player;
    const need = p.swordsNeeded;
    const inv = g.save.inv;
    if (need === 0 && inv.knives >= CFG.inv.knifeMax && p.ammo >= CFG.rifle.ammo) {
      g.hud.toast('Kılıçların tam, bıçakların dolu');
      return;
    }
    if (need > 0 && s.stock <= 0) {
      g.hud.toast(`Kutu boş — yeni kılıçlar ${Math.ceil(s.timer)} sn sonra gelir`);
      g.audio.clang();
      return;
    }
    const got = Math.min(need, s.stock);
    s.stock -= got;
    if (got > 0) p.giveSwords(got);
    inv.knives = CFG.inv.knifeMax;
    p.ammo = CFG.rifle.ammo;
    this.layout(this.stands.indexOf(s));
    g.audio.pickup();
    g.audio.clang();
    g.particles.burst(v.set(s.x, s.y + 1.1, s.z), 14, 4, 0.5, 0xfff0c0, 0.3, 2);
    g.hud.toast(got > 0 ? `${got} yeni kılıç aldın — belinde ${p.spares} yedek var` : 'Bıçak ve mermi tamamlandı');
  }

  update(dt: number) {
    this.stands.forEach((s, i) => {
      if (s.stock >= CFG.arms.stock) return;
      if (s.timer <= 0) s.timer = CFG.arms.refill;
      s.timer -= dt;
      if (s.timer > 0) return;
      s.stock += 1;
      this.layout(i);
    });
  }
}
