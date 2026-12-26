import * as THREE from 'three';
import { masonryMaterial, rockMaterial, stoneSurface } from '../core/masonry';
import type { Game } from '../game';
import { BRICK, breakBricks, houseBricks, type Brick } from '../systems/bricks';
import { rockGeo } from './treeGeo';

const MAX = 2400;
const DEBRIS = 70;
/** Taş sıralarının yüksekliği (m): bir tuğla iki sıra taştır, kırık kenarlar derze denk gelir. */
const COURSE = BRICK / 2;
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const one = new THREE.Vector3(1, 1, 1);
const zero = new THREE.Vector3(0, 0, 0);
const pos = new THREE.Vector3();
const col = new THREE.Color();

interface Debris {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  t: number;
}

/**
 * Delik deşik yıkık evler: duvarları tek tek tuğlalardan örülüdür. Bir darbe yalnızca değdiği yerdeki
 * tuğlaları söker (delik açar); evin kalanı durur. Yaya oyuncu tuğlalardan geçemez, deliklerden geçer;
 * devler ve dev formu yürürken önündeki tuğlaları devirir.
 */
export class BrickHouses {
  private bricks: Brick[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly debris: Debris[] = [];
  private box = { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  private next = 0;

  constructor(private readonly game: Game) {
    const mat = masonryMaterial(stoneSurface(), { color: new THREE.Color(2.3, 2.3, 2.3), streaks: 0.35, bump: 1.2 });
    // Doku dünyaya göre döşenir: duvar, küplerin değil örülmüş taşların sırasını gösterir ve küpten küpe sürer.
    const weather = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      weather.call(mat, sh, r);
      sh.vertexShader = sh.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vec3 bw = ( instanceMatrix * vec4( position, 1.0 ) ).xyz;
        vMapUv = vNormalMapUv = ( abs( normal.x ) > 0.5 ? vec2( - bw.z * normal.x, bw.y ) : abs( normal.z ) > 0.5 ? vec2( bw.x * normal.z, bw.y ) : bw.xz ) / ${(COURSE * 8).toFixed(2)};`,
      );
    };
    mat.customProgramCacheKey = () => 'bricks';
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(BRICK, BRICK, BRICK), mat, MAX);
    this.mesh.count = 0;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    game.scene.add(this.mesh);
    const geo = rockGeo();
    const dmat = rockMaterial({ vertexColors: true, color: 0xb4a894 }, 0.7, 0);
    for (let i = 0; i < DEBRIS; i++) {
      const mesh = new THREE.Mesh(geo, dmat);
      mesh.visible = false;
      mesh.castShadow = true;
      mesh.scale.set(0.34 + (i % 5) * 0.06, 0.3 + (i % 3) * 0.05, 0.36 + (i % 4) * 0.05);
      game.scene.add(mesh);
      this.debris.push({ mesh, vel: new THREE.Vector3(), t: 0 });
    }
  }

  get active() {
    return this.bricks.length > 0;
  }

  /** Ayakta kalan tuğla sayısı. */
  get standing() {
    return this.bricks.reduce((n, b) => n + (b.alive ? 1 : 0), 0);
  }

  /** (cx, cz) çevresine `count` yıkık ev kurar; evlerde baştan birkaç delik vardır. */
  build(cx: number, cz: number, count = 8) {
    this.clear();
    const g = this.game;
    const r = Math.random;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + r() * 0.4;
      const dist = 26 + r() * 30;
      const x = cx + Math.sin(a) * dist;
      const z = cz + Math.cos(a) * dist;
      const part = houseBricks(x, z, 11 + r() * 6, 10 + r() * 5, 6 + Math.floor(r() * 3), Math.floor((g.world.heightAt(x, z) - 0.3) / COURSE) * COURSE, r);
      if (this.bricks.length + part.length > MAX) break;
      // Eski delikler: her evde bir iki yer baştan oyuk.
      for (let k = 0; k < 2; k++) {
        const b = part[Math.floor(r() * part.length)];
        breakBricks(part, b.x, b.z, 1.2 + r() * 1.4, b.y - 1.5, b.y + 2.5);
      }
      this.bricks.push(...part.filter((b) => b.alive));
    }
    const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    this.bricks.forEach((b, i) => {
      box.minX = Math.min(box.minX, b.x);
      box.maxX = Math.max(box.maxX, b.x);
      box.minZ = Math.min(box.minZ, b.z);
      box.maxZ = Math.max(box.maxZ, b.z);
      m.compose(pos.set(b.x, b.y, b.z), q, one);
      this.mesh.setMatrixAt(i, m);
      const shade = 0.29 + r() * 0.05;
      this.mesh.setColorAt(i, col.setRGB(shade * 1.04, shade, shade * 0.92));
    });
    this.box = box;
    this.mesh.count = this.bricks.length;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = true;
  }

  clear() {
    this.bricks = [];
    this.mesh.count = 0;
    this.mesh.visible = false;
    for (const d of this.debris) d.mesh.visible = false;
  }

  private near(x: number, z: number, r: number) {
    const b = this.box;
    return this.bricks.length > 0 && x > b.minX - r - BRICK && x < b.maxX + r + BRICK && z > b.minZ - r - BRICK && z < b.maxZ + r + BRICK;
  }

  /**
   * Darbe: (x, z) çevresinde `r` yarıçaplı, y0..y1 arasındaki tuğlalar sökülür ve parçaları savrulur.
   * Kaç tuğla söküldüğünü döner. `quiet` ses ve tozu kısar (yürürken devrilen tuğlalar).
   */
  hit(x: number, z: number, r: number, y0: number, y1: number, quiet = false) {
    if (!this.near(x, z, r)) return 0;
    const g = this.game;
    const out = breakBricks(this.bricks, x, z, r, y0, y1);
    if (out.length === 0) return 0;
    m.compose(zero, q, zero);
    for (const i of out) {
      const b = this.bricks[i];
      this.mesh.setMatrixAt(i, m);
      this.fling(b, x, z);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    const b0 = this.bricks[out[0]];
    pos.set(b0.x, b0.y, b0.z);
    g.smoke.burst(pos, quiet ? 2 : 6, 4, 1.6, 0x9a9184, 2, 1, 3, 1.4);
    if (!quiet) {
      g.particles.burst(pos, 14, 9, 0.7, 0xb0a898, 1.6, -6, 1.4, -0.2);
      g.audio.stomp(0.5);
    }
    return out.length;
  }

  private fling(b: Brick, x: number, z: number) {
    const d = this.debris[this.next];
    this.next = (this.next + 1) % DEBRIS;
    d.mesh.position.set(b.x, b.y, b.z);
    d.mesh.visible = true;
    const dx = b.x - x;
    const dz = b.z - z;
    const l = Math.hypot(dx, dz) || 1;
    d.vel.set((dx / l) * (3 + Math.random() * 7), 3 + Math.random() * 6, (dz / l) * (3 + Math.random() * 7));
    d.t = 6;
  }

  /** Nokta ayakta bir tuğlanın içinde mi (gülle çarpması için). */
  blocks(x: number, y: number, z: number) {
    if (!this.near(x, z, 0)) return false;
    const h = BRICK * 0.5;
    for (const b of this.bricks) if (b.alive && Math.abs(b.x - x) < h && Math.abs(b.z - z) < h && Math.abs(b.y - y) < h) return true;
    return false;
  }

  update(dt: number) {
    const g = this.game;
    for (const d of this.debris) {
      if (!d.mesh.visible) continue;
      d.t -= dt;
      d.vel.y -= 26 * dt;
      d.mesh.position.addScaledVector(d.vel, dt);
      d.mesh.rotation.x += dt * 3;
      d.mesh.rotation.z += dt * 2;
      const gy = g.world.heightAt(d.mesh.position.x, d.mesh.position.z) + 0.3;
      if (d.mesh.position.y < gy) {
        d.mesh.position.y = gy;
        d.vel.set(0, 0, 0);
      }
      if (d.t <= 0) d.mesh.visible = false;
    }
    if (!this.active) return;
    const p = g.player;
    // Devler ve dev formu yürürken önlerindeki tuğlaları devirir.
    for (const gi of g.giants) if (gi.alive) this.hit(gi.pos.x, gi.pos.z, gi.radius * 0.6, gi.pos.y, gi.pos.y + gi.h * 0.7, true);
    if (p.dead) return;
    if (p.mode === 'titan') {
      const H = p.titan.def.height;
      this.hit(p.pos.x, p.pos.z, H * 0.07, p.pos.y, p.pos.y + H * 0.7, true);
      return;
    }
    // Yaya oyuncu tuğlalardan geçemez: en yakın yüzeyden dışarı itilir.
    if (!this.near(p.pos.x, p.pos.z, 1)) return;
    const R = 0.45;
    const h = BRICK * 0.5;
    for (const b of this.bricks) {
      if (!b.alive || p.pos.y + 1.7 < b.y - h || p.pos.y > b.y + h - 0.15) continue;
      const dx = p.pos.x - b.x;
      const dz = p.pos.z - b.z;
      if (Math.abs(dx) > h + R || Math.abs(dz) > h + R) continue;
      if (Math.abs(dx) > Math.abs(dz)) {
        p.pos.x = b.x + Math.sign(dx || 1) * (h + R);
        p.vel.x = 0;
      } else {
        p.pos.z = b.z + Math.sign(dz || 1) * (h + R);
        p.vel.z = 0;
      }
    }
  }
}
