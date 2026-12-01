import * as THREE from 'three';
import type { Game } from '../game';

interface Print {
  mesh: THREE.Mesh;
  t: number;
}

const MAX = 70;
const LIFE = 45;

/** Dev yıkıcıların ayak izleri: yere basılan yerde kalan koyu, çökük izler; bir süre sonra solar. */
export class Footprints {
  private readonly list: Print[] = [];
  private readonly geo = (() => {
    // Ayak biçimi: uzun bir oval ve önünde parmak çukurları.
    const shape = new THREE.Shape();
    shape.absellipse(0, 0, 0.42, 1, 0, Math.PI * 2, false, 0);
    const toes: THREE.Shape[] = [];
    for (const tx of [-0.3, -0.1, 0.1, 0.3]) {
      const t = new THREE.Shape();
      t.absellipse(tx, 1.18, 0.11, 0.14, 0, Math.PI * 2, false, 0);
      toes.push(t);
    }
    const g = new THREE.ShapeGeometry([shape, ...toes]);
    g.rotateX(-Math.PI / 2);
    return g;
  })();

  constructor(private readonly game: Game) {}

  /** (x, z)'ye `size` metre uzunluğunda, `yaw` yönüne bakan bir ayak izi bırakır. */
  add(x: number, z: number, size: number, yaw: number) {
    const g = this.game;
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a2218, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const m = new THREE.Mesh(this.geo, mat);
    m.position.set(x, g.world.heightAt(x, z) + 0.08, z);
    m.rotation.y = yaw;
    m.scale.setScalar(size * 0.5);
    g.scene.add(m);
    this.list.push({ mesh: m, t: 0 });
    while (this.list.length > MAX) {
      const old = this.list.shift()!;
      g.scene.remove(old.mesh);
      (old.mesh.material as THREE.Material).dispose();
    }
  }

  update(dt: number) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.55 * Math.min(1, Math.max(0, (LIFE - p.t) / 10));
      if (p.t > LIFE) {
        this.game.scene.remove(p.mesh);
        mat.dispose();
        this.list.splice(i, 1);
      }
    }
  }
}
