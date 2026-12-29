import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../data/config';
import type { Giant } from '../enemies/giant';
import type { Game } from '../game';

interface Knife {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  /** Kilitlendiği dev ve vuracağı yer. */
  target: Giant | null;
  spot: 'eye' | 'body';
  life: number;
  spin: number;
  /** Saplandı: bir süre durup kaybolur. */
  stuck: boolean;
}

const to = new THREE.Vector3();
const Z = new THREE.Vector3(0, 0, 1);

const box = (w: number, h: number, d: number, z: number, hex: number) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(0, 0, z);
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
/** Bıçak modeli: ucu +Z yönünde, toplam 0,42 m. */
export const knifeGeometry = () => mergeGeometries([box(0.012, 0.045, 0.24, 0.17, 0xe2e8ee), box(0.03, 0.07, 0.02, 0.045, 0x7d858d), box(0.024, 0.034, 0.13, -0.03, 0x4a3222)])!;

/** Fırlatma bıçakları: göze isabet kör eder, gövdeye isabet devi bir an sendeletir. */
export class Knives {
  private readonly list: Knife[] = [];
  private readonly geo = knifeGeometry();
  private readonly mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 });

  constructor(private readonly scene: THREE.Scene) {}

  throw(from: THREE.Vector3, dir: THREE.Vector3, target: Giant | null, spot: 'eye' | 'body') {
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.scale.setScalar(1.5);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.list.push({ mesh, vel: dir.clone().normalize().multiplyScalar(CFG.knife.speed), target, spot, life: 2.2, spin: 0, stuck: false });
  }

  update(dt: number, g: Game) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const k = this.list[i];
      k.life -= dt;
      const p = k.mesh.position;
      if (!k.stuck) {
        const gi = k.target;
        if (gi && gi.alive) {
          if (k.spot === 'eye') gi.eyesWorld(to);
          else gi.chestWorld(to, p);
          const d = to.sub(p).length();
          const step = CFG.knife.speed * dt;
          k.vel.copy(to).setLength(CFG.knife.speed);
          if (d <= step + 0.6) {
            this.hit(k, gi, g);
            this.drop(i);
            continue;
          }
        } else k.vel.y -= 14 * dt;
        p.addScaledVector(k.vel, dt);
        k.spin += dt * 26;
        k.mesh.quaternion.setFromUnitVectors(Z, to.copy(k.vel).normalize());
        k.mesh.rotateX(k.spin);
        if (Math.random() < 0.7) g.particles.emit(p.x, p.y, p.z, 0, 0, 0, 0.18, 0xdfe8f0, 0, 0.18, 0);
        const gy = g.world.heightAt(p.x, p.z);
        if (p.y < gy + 0.05 || g.world.solidAt(p.x, p.y, p.z)) {
          k.stuck = true;
          k.life = 2.5;
          k.mesh.quaternion.setFromUnitVectors(Z, to.copy(k.vel).normalize());
          g.audio.clang();
        }
      }
      if (k.life <= 0) this.drop(i);
    }
  }

  private hit(k: Knife, gi: Giant, g: Game) {
    const K = CFG.knife;
    const at = k.mesh.position;
    const r = k.spot === 'eye' ? gi.hitEyes(true) : 'none';
    if (r === 'blind') {
      g.audio.hit();
      g.particles.burst(at, 20, 9, 0.6, 0xd8302a, 0.5);
      g.hud.callout('GÖZÜNDEN VURULDU');
      g.hud.toast(`${gi.type.name} kör oldu — arkasına dolan!`);
      return;
    }
    if (r === 'blocked' || gi.type.armored) {
      g.audio.clang();
      g.particles.burst(at, 12, 10, 0.4, 0xfff0b0, 0.4);
      g.hud.toast('Zırh bıçağı tutmadı');
      return;
    }
    gi.titanHit(K.dmg, g, false, g.player.pos, true);
    if (gi.alive && !gi.heavy) gi.stun(K.stun);
    g.audio.hit();
    g.particles.burst(at, 12, 8, 0.5, 0xc8201a, 0.4);
  }

  private drop(i: number) {
    this.scene.remove(this.list[i].mesh);
    this.list.splice(i, 1);
  }
}
