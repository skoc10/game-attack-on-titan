import * as THREE from 'three';
import { KIND } from '../systems/fxRules';
import type { Decals } from './decals';
import type { Particles } from './particles';

const v = new THREE.Vector3();

/** Patlama: beyaz çakım, kabarıp kuruma dönen alev, ağır duman, kıvılcım, savrulan toprak ve yerde kalan yanık. */
export class Blasts {
  /** Işık sahnede hep durur (gücü 0): eklenip çıkarılsaydı bütün malzemeler yeniden derlenirdi. */
  private readonly light: THREE.PointLight | null = null;
  private power = 0;

  constructor(
    scene: THREE.Scene,
    private readonly fx: Particles,
    private readonly smoke: Particles,
    private readonly decals: Decals,
    private readonly heightAt: (x: number, z: number) => number,
    lowPower: boolean,
  ) {
    if (lowPower) return;
    this.light = new THREE.PointLight(0xffa050, 0, 90, 1.6);
    scene.add(this.light);
  }

  /** `r`: patlamanın yarıçapı (m). */
  explode(at: THREE.Vector3, r: number) {
    const gy = this.heightAt(at.x, at.z);
    const low = at.y - gy < r * 0.8;
    const fx = this.fx;
    // Çakım: tek karelik ışık ve geniş hale.
    fx.emit(at.x, at.y, at.z, 0, 0, 0, 0.16, 0xfff0d0, 0, r * 5, 0.4, KIND.glow);
    fx.emit(at.x, at.y, at.z, 0, 0, 0, 0.45, 0xff8a30, 0, r * 5, 0.5, KIND.glow);
    fx.burst(at, 26, r * 2.6, 0.95, 0xffa040, r * 0.35, 3, r * 0.42, 1.5, KIND.flame);
    fx.burst(at, 70, r * 7.5, 0.8, 0xffb858, r * 0.3, -9, 1.5, undefined, KIND.spark);
    this.smoke.burst(at, 20, r * 1.5, 3.6, 0x4a443d, r * 0.7, 2.2, r * 0.5, 1.9, KIND.smoke);
    this.smoke.burst(at, 10, r * 0.8, 5, 0x837a6e, r * 0.8, 1.6, r * 0.55, 2.4, KIND.smoke);
    if (low) {
      // Yerden kalkan toprak: yukarı savrulan parçalar ve yere yayılan toz halkası.
      v.set(at.x, gy + 0.3, at.z);
      for (let i = 0; i < 34; i++) {
        const a = Math.random() * 6.28;
        const s = r * (0.6 + Math.random() * 1.6);
        fx.emit(v.x, v.y, v.z, Math.cos(a) * s, r * (1.2 + Math.random() * 2.2), Math.sin(a) * s, 1.3, 0x5a4a38, -18, 0.8 + Math.random() * 1.6, 0, KIND.chunk);
      }
      this.dustRing(at.x, at.z, r * 0.6, r * 2.4, 0x9c8c72);
      this.decals.add('scorch', at.x, at.z, r * 1.9, 60);
    }
    if (this.light) {
      this.light.position.set(at.x, Math.max(at.y, gy + 1.5) + r * 0.3, at.z);
      this.light.distance = r * 11;
      this.power = r * 260;
    }
  }

  /** Yerden dışa doğru yayılan alçak toz halkası: `r0` yarıçapında başlar, `speed` m/sn ile açılır. */
  dustRing(x: number, z: number, r0: number, speed: number, color = 0xa89a82, n = 22) {
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * 6.28;
      const px = x + Math.cos(a) * r0;
      const pz = z + Math.sin(a) * r0;
      const s = speed * (0.7 + Math.random() * 0.6);
      this.smoke.emit(px, this.heightAt(px, pz) + 0.4, pz, Math.cos(a) * s, 0.5 + Math.random() * 1.2, Math.sin(a) * s, 1.3 + Math.random() * 0.9, color, 0.5, 0.7 + speed * 0.09, 2.2, KIND.smoke);
    }
  }

  update(dt: number) {
    if (!this.light) return;
    this.power *= Math.exp(-dt * 9);
    this.light.intensity = this.power < 1 ? 0 : this.power;
  }
}
