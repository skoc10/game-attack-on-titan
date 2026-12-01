import * as THREE from 'three';
import type { Game } from '../game';

interface Spike {
  mesh: THREE.Mesh;
  t: number;
  life: number;
  h: number;
}

/** Kozayla dev arasındaki kablo: kozadan gövdeye gerilen çizgi ve kablonun boyu. */
export interface Tether {
  cocoon: THREE.Group;
  line: THREE.Line;
  len: number;
}

const v = new THREE.Vector3();

/**
 * Kristal Dev'in kristalleri: yerden fırlayıp sönen kristal dikenler, dönüşülen yerde kalan koza ve
 * kozayla gövde arasındaki kablo, güçlenince elde oluşan dev kristal çekiç.
 */
export class Crystals {
  private readonly spikes: Spike[] = [];
  private readonly geo = new THREE.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0);
  readonly mat = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, emissive: 0x3a6a8a, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.88 });

  constructor(private readonly game: Game) {}

  /** (x, z) çevresinde `r` metrelik alana `n` diken fırlatır; en uzunu `h` metre. */
  burst(x: number, z: number, r: number, n: number, h: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * r;
      this.spike(x + Math.sin(a) * d, z + Math.cos(a) * d, h * (0.45 + Math.random() * 0.55), 0.18 + Math.random() * 0.1);
    }
  }

  /** Tek bir kristal diken; `w` boyunun kaçta kaçı kadar kalın. */
  spike(x: number, z: number, h: number, w = 0.2) {
    const g = this.game;
    const m = new THREE.Mesh(this.geo, this.mat);
    m.position.set(x, g.world.heightAt(x, z) - 0.5, z);
    m.scale.set(h * w, 0.01, h * w);
    m.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 6.28, (Math.random() - 0.5) * 0.4);
    m.castShadow = true;
    g.scene.add(m);
    this.spikes.push({ mesh: m, t: 0, life: 3.2 + Math.random(), h });
    g.particles.burst(v.set(x, m.position.y + 1, z), 6, 6, 0.6, 0xd8f0ff, h * 0.05);
  }

  /** Kristal koza ve kablo: dönüşülen yerde kalır, gövde ondan `len` metreden uzağa gidemez. */
  makeTether(x: number, z: number, len: number): Tether {
    const g = this.game;
    const cocoon = new THREE.Group();
    const y = g.world.heightAt(x, z);
    cocoon.position.set(x, y, z);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), this.mat);
    shell.scale.set(2.2, 3.4, 2.2);
    shell.position.y = 3.2;
    const base = new THREE.Mesh(this.geo, this.mat);
    for (let i = 0; i < 6; i++) {
      const s = base.clone();
      const a = (i / 6) * Math.PI * 2;
      s.position.set(Math.sin(a) * 1.9, 0, Math.cos(a) * 1.9);
      s.scale.set(0.7, 3 + (i % 3), 0.7);
      s.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4);
      cocoon.add(s);
    }
    cocoon.add(shell);
    g.scene.add(cocoon);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xffffff }));
    line.frustumCulled = false;
    g.scene.add(line);
    return { cocoon, line, len };
  }

  /** Kabloyu kozadan `to` noktasına gerer; gövde kablonun boyundan uzaksa geri çeker (true döner). */
  holdTether(t: Tether, pos: THREE.Vector3, to: THREE.Vector3) {
    const c = t.cocoon.position;
    const p = t.line.geometry.attributes.position as THREE.BufferAttribute;
    p.setXYZ(0, c.x, c.y + 4.5, c.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const d = Math.hypot(dx, dz);
    if (d <= t.len) return false;
    pos.x = c.x + (dx / d) * t.len;
    pos.z = c.z + (dz / d) * t.len;
    return true;
  }

  dropTether(t: Tether) {
    const g = this.game;
    g.particles.burst(v.copy(t.cocoon.position).setY(t.cocoon.position.y + 3), 30, 10, 1, 0xd8f0ff, 2);
    g.scene.remove(t.cocoon, t.line);
    t.line.geometry.dispose();
  }

  /** Elde tutulan kristal çekiç (birim boyda; elin altına takılır). */
  makeHammer() {
    const g = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), this.mat);
    handle.position.y = -0.14;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.09), this.mat);
    head.position.y = -0.3;
    const spikeA = new THREE.Mesh(this.geo, this.mat);
    spikeA.scale.set(0.04, 0.08, 0.04);
    spikeA.rotation.z = Math.PI / 2;
    spikeA.position.set(-0.08, -0.3, 0);
    g.add(handle, head, spikeA);
    g.traverse((o) => (o.castShadow = true));
    return g;
  }

  update(dt: number) {
    for (let i = this.spikes.length - 1; i >= 0; i--) {
      const s = this.spikes[i];
      s.t += dt;
      // Hızla fırlar, bir süre durur, sonra yere geri çekilip kaybolur.
      const up = Math.min(1, s.t / 0.18);
      const down = s.t > s.life ? Math.max(0, 1 - (s.t - s.life) / 0.6) : 1;
      s.mesh.scale.y = Math.max(0.01, s.h * up * down);
      if (s.t > s.life + 0.6) {
        this.game.scene.remove(s.mesh);
        this.spikes.splice(i, 1);
      }
    }
  }
}
