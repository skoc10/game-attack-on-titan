import * as THREE from 'three';
import { noise1 } from '../systems/gait';

const W = 11;
const H = 13;
const v = new THREE.Vector3();
const inv = new THREE.Matrix4();

/**
 * Kumaş pelerin: omza tutturulmuş bir düğüm ağı. Yerçekimi, rüzgâr ve taşıyanın hızıyla savrulur,
 * sırtın ve bacakların içine girmez.
 */
export class Cape {
  readonly mesh: THREE.Mesh;
  private readonly now: Float32Array;
  private readonly old: Float32Array;
  private readonly pin: THREE.Vector3[] = [];
  private readonly links: [number, number, number][] = [];
  private live = false;
  private t = 0;

  /** `anchor`: göğse bağlı grup (birim boy koordinatlarında). `unit`: gerçek boy. */
  constructor(
    private readonly anchor: THREE.Object3D,
    mat: THREE.MeshStandardMaterial,
    private readonly unit: number,
  ) {
    const geo = new THREE.PlaneGeometry(1, 1, W - 1, H - 1);
    const count = W * H;
    this.now = new Float32Array(count * 3);
    this.old = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let j = 0; j < H; j++) {
      const f = j / (H - 1);
      for (let i = 0; i < W; i++) {
        const u = (i / (W - 1)) * 2 - 1;
        // Üst kenar omuzları sarar, etek aşağıda genişler.
        const half = 0.112 + f * 0.05;
        const x = u * half;
        const z = -0.082 - f * 0.055 + (j === 0 ? u * u * 0.062 : u * u * 0.03);
        this.pin.push(new THREE.Vector3(x, 0.79 - (j === 0 ? u * u * 0.012 : 0) - f * 0.43 * (1 - u * u * 0.06), z));
        // Etek ucunda açık renk şerit; yukarıda kıvrımların içi hafif koyu.
        const c = j >= H - 1 ? 1.55 : 0.86 + 0.14 * f;
        col.fill(c, (j * W + i) * 3, (j * W + i) * 3 + 3);
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('position', new THREE.BufferAttribute(this.now, 3).setUsage(THREE.DynamicDrawUsage));
    const link = (a: number, b: number) => this.links.push([a, b, this.pin[a].distanceTo(this.pin[b]) * unit]);
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const a = j * W + i;
        if (i < W - 1) link(a, a + 1);
        if (j < H - 1) link(a, a + W);
        if (i < W - 1 && j < H - 1) {
          link(a, a + W + 1);
          link(a + 1, a + W);
        }
        if (j < H - 2) link(a, a + W * 2); // bükülmeye direnç
      }
    }
    mat.side = THREE.DoubleSide;
    mat.vertexColors = true;
    // Astar: kumaşın iç yüzü daha koyu.
    mat.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tif ( ! gl_FrontFacing ) diffuseColor.rgb *= 0.55;');
    };
    mat.customProgramCacheKey = () => 'cape';
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.raycast = () => {};
  }

  /** `windX/Z`: hava akımı (m/sn); `ground`: zeminin yüksekliği. */
  update(dt: number, windX: number, windZ: number, ground: number) {
    this.anchor.updateWorldMatrix(true, false);
    const M = this.anchor.matrixWorld;
    const P = this.now;
    const O = this.old;
    v.copy(this.pin[0]).applyMatrix4(M);
    // İlk karede, ışınlanınca ya da uzun duraklamada kumaş yerine oturtulur.
    if (!this.live || Math.hypot(v.x - P[0], v.y - P[1], v.z - P[2]) > 4) {
      this.pin.forEach((p, i) => v.copy(p).applyMatrix4(M).toArray(P, i * 3));
      O.set(P);
      this.live = true;
    }
    this.t += dt;
    const steps = dt > 0.02 ? 3 : 2;
    const h = Math.min(0.05, dt) / steps;
    if (h > 0) {
      inv.copy(M).invert();
      const damp = Math.exp(-h * 2.2);
      for (let s = 0; s < steps; s++) {
        for (let i = W; i < W * H; i++) {
          const k = i * 3;
          const f = Math.floor(i / W) / H;
          // Sürüklenme: kumaş, hava ile kendi hızı arasındaki farkla itilir; eteğe doğru dalgalanma büyür.
          const vx = (P[k] - O[k]) / h;
          const vy = (P[k + 1] - O[k + 1]) / h;
          const vz = (P[k + 2] - O[k + 2]) / h;
          const gust = noise1(this.t * 2.6 - f * 3 + (i % W) * 0.35) * 2;
          const drag = 2.1;
          const flut = Math.min(12, Math.hypot(vx - windX, vz - windZ)) * f;
          const ax = (windX * (1 + gust * 0.4) - vx) * drag + noise1(this.t * 9 - f * 6 + (i % W) * 0.8) * flut * 3.4;
          const ay = -13 - vy * drag * 0.7 + noise1(this.t * 7 - f * 5 + (i % W) * 0.6 + 40) * flut * 2.2;
          const az = (windZ * (1 + gust * 0.4) - vz) * drag + noise1(this.t * 8 - f * 6 + (i % W) * 0.8 + 80) * flut * 3.4;
          const px = P[k];
          const py = P[k + 1];
          const pz = P[k + 2];
          P[k] += (px - O[k]) * damp + ax * h * h;
          P[k + 1] += (py - O[k + 1]) * damp + ay * h * h;
          P[k + 2] += (pz - O[k + 2]) * damp + az * h * h;
          O[k] = px;
          O[k + 1] = py;
          O[k + 2] = pz;
        }
        for (let i = 0; i < W; i++) v.copy(this.pin[i]).applyMatrix4(M).toArray(P, i * 3);
        for (let it = 0; it < 4; it++) {
          for (const [a, b, len] of this.links) {
            const i = a * 3;
            const j = b * 3;
            const dx = P[j] - P[i];
            const dy = P[j + 1] - P[i + 1];
            const dz = P[j + 2] - P[i + 2];
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5;
            const wa = a < W ? 0 : b < W ? 1 : 0.5;
            const wb = b < W ? 0 : 1 - wa;
            const e = (d - len) / d;
            P[i] += dx * e * wa;
            P[i + 1] += dy * e * wa;
            P[i + 2] += dz * e * wa;
            P[j] -= dx * e * wb;
            P[j + 1] -= dy * e * wb;
            P[j + 2] -= dz * e * wb;
          }
        }
        // Gövdeye çarpma: sırt, kalça ve bacakları saran yassı bir elips.
        for (let i = W; i < W * H; i++) {
          const k = i * 3;
          v.set(P[k], P[k + 1], P[k + 2]).applyMatrix4(inv);
          const rx = 0.135;
          const rz = v.y > 0.5 ? 0.092 : 0.1;
          const q = Math.hypot(v.x / rx, v.z / rz);
          if (q < 1 && v.y > 0.05 && v.y < 0.85) {
            // Önden değil hep arkadan çıkar.
            v.z = -Math.sqrt(Math.max(0, 1 - (v.x / rx) ** 2)) * rz;
            v.applyMatrix4(M).toArray(P, k);
          }
          if (P[k + 1] < ground + 0.04) P[k + 1] = ground + 0.04;
        }
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  /** Bir sonraki karede yerine yeniden oturur. */
  reset() {
    this.live = false;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
