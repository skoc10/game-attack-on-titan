import * as THREE from 'three';
import type { Game } from '../game';
import { CFG } from '../data/config';

interface Bones {
  group: THREE.Group;
  mat: THREE.MeshLambertMaterial;
  t: number;
  h: number;
  steamT: number;
}

const D = CFG.dissolve;
const MAX = 12;
const v = new THREE.Vector3();

/**
 * Ölen devin kalıntısı: gövde yavaşça buhara dönüşüp erirken altından iskeleti belirir.
 * Kemikler bir süre yerde kalır, sonra onlar da buharlaşıp kaybolur.
 */
export class Remains {
  private readonly list: Bones[] = [];
  private readonly bone = new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateX(Math.PI / 2);
  private readonly knob = new THREE.SphereGeometry(0.5, 8, 6);
  private readonly rib = new THREE.TorusGeometry(1, 0.11, 5, 10, Math.PI);
  private readonly block = new THREE.BoxGeometry(1, 1, 1);

  constructor(private readonly game: Game) {}

  /**
   * (x, z)'de ayakları olan, `yaw` yönüne doğru `h` metre boyunca yere serilmiş bir iskelet bırakır.
   * `dir` gövdenin devrildiği yön: 1 öne, -1 arkaya.
   */
  spawn(x: number, z: number, yaw: number, h: number, dir: 1 | -1 = 1) {
    const g = this.game;
    const mat = new THREE.MeshLambertMaterial({ color: 0xcfc3a2, transparent: true, opacity: 0 });
    const group = new THREE.Group();
    // Yerel eksenler: z gövde boyunca (0 ayak, 1 baş), x yanlara, y yukarı. Birim boy; `h` ile ölçeklenir.
    const add = (geo: THREE.BufferGeometry, px: number, py: number, pz: number, sx: number, sy: number, sz: number, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.rotation.set(0, ry, rz);
      m.castShadow = true;
      group.add(m);
      return m;
    };
    // İki ucu topuzlu uzun kemik: (x0, z0) ile (x1, z1) arasında yere yatar.
    const long = (x0: number, z0: number, x1: number, z1: number, r: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      add(this.bone, (x0 + x1) / 2, r, (z0 + z1) / 2, r * 2, r * 2, len, Math.atan2(x1 - x0, z1 - z0));
      add(this.knob, x0, r, z0, r * 3, r * 2.4, r * 3);
      add(this.knob, x1, r, z1, r * 3, r * 2.4, r * 3);
    };
    for (const s of [-1, 1]) {
      long(s * 0.075, 0.03, s * 0.07, 0.26, 0.016); // kaval
      long(s * 0.07, 0.28, s * 0.06, 0.5, 0.02); // uyluk
      long(s * 0.15, 0.79, s * 0.19, 0.6, 0.015); // pazı
      long(s * 0.19, 0.58, s * 0.17, 0.4, 0.012); // ön kol
      add(this.block, s * 0.078, 0.012, 0.005, 0.04, 0.02, 0.07); // ayak
    }
    add(this.block, 0, 0.03, 0.525, 0.2, 0.05, 0.07); // leğen
    long(0, 0.55, 0, 0.84, 0.014); // omurga
    add(this.bone, 0, 0.03, 0.8, 0.02, 0.02, 0.3, Math.PI / 2); // köprücük
    // Kaburgalar: omurganın üstünde yay gibi durur, bele doğru daralır.
    for (let i = 0; i < 6; i++) {
      const r = 0.105 - i * 0.008;
      add(this.rib, 0, 0.012, 0.77 - i * 0.032, r, r * 0.78, r);
    }
    add(this.knob, 0, 0.055, 0.915, 0.115, 0.105, 0.13); // kafatası
    add(this.block, 0, 0.022, 0.865, 0.075, 0.03, 0.05); // çene
    group.scale.setScalar(h);
    group.position.set(x, g.world.heightAt(x, z) + 0.02, z);
    group.rotation.y = dir === 1 ? yaw : yaw + Math.PI;
    g.scene.add(group);
    this.list.push({ group, mat, t: 0, h, steamT: 0 });
    while (this.list.length > MAX) this.drop(0);
  }

  private drop(i: number) {
    const b = this.list[i];
    this.game.scene.remove(b.group);
    b.mat.dispose();
    this.list.splice(i, 1);
  }

  update(dt: number) {
    const g = this.game;
    const end = D.start + D.time + D.bonesStay;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      b.t += dt;
      // Et eridikçe kemikler belirir; süre dolunca onlar da buharlaşır.
      const show = Math.min(1, Math.max(0, (b.t - D.time * 0.25) / (D.time * 0.6)));
      const hide = Math.min(1, Math.max(0, (b.t - end) / D.bonesFade));
      b.mat.opacity = show * (1 - hide);
      // Kemiklerden ince buhar tüter: erime boyunca gür, sonra seyrek.
      b.steamT -= dt;
      const fresh = b.t < D.time + 3;
      if (b.steamT <= 0 && (fresh || hide > 0)) {
        b.steamT = fresh ? 0.07 : 0.12;
        const along = Math.random() * b.h * 0.92;
        const yaw = b.group.rotation.y;
        v.set(b.group.position.x + Math.sin(yaw) * along, b.group.position.y + b.h * 0.04, b.group.position.z + Math.cos(yaw) * along);
        g.smoke.burst(v, 1, 1.2, 2.4, 0xe6e6e6, b.h * 0.16, 1.6 + b.h * 0.1, 1.2 + b.h * 0.1, 1.5);
      }
      if (b.t > end + D.bonesFade) this.drop(i);
    }
  }

  clear() {
    while (this.list.length) this.drop(0);
  }
}
