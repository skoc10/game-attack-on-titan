import * as THREE from 'three';
import { decalAtlas } from './textures';

export type DecalKind = 'blood' | 'scorch' | 'crack';
const COLOR: Record<DecalKind, number> = { blood: 0x5a0806, scorch: 0x14100c, crack: 0x2a2219 };
const UP = new THREE.Vector3(0, 1, 0);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

/** Zemindeki izler: kan sıçraması, yanık ve çatlak. Eğime yatar, ışık ve gölge alır, süresi dolunca solar. */
export class Decals {
  private readonly mesh: THREE.InstancedMesh;
  private readonly info: THREE.InstancedBufferAttribute;
  private readonly t: Float32Array;
  private readonly life: Float32Array;
  private next = 0;
  private lastX = 0;
  private lastZ = 0;
  private lastT = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly nrm = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor(
    scene: THREE.Scene,
    private readonly heightAt: (x: number, z: number) => number,
    private readonly count = 220,
  ) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    geo.setAttribute('info', this.info);
    this.t = new Float32Array(count);
    this.life = new Float32Array(count);
    const mat = new THREE.MeshLambertMaterial({ map: decalAtlas(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 info;\nvarying float vFadeOut;')
        .replace('#include <uv_vertex>', 'vMapUv = vec2( ( uv.x * 0.98 + 0.01 + info.x ) / 4.0, uv.y );\n\tvFadeOut = info.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFadeOut;')
        .replace(
          '#include <map_fragment>',
          `vec4 dt = texture2D( map, vMapUv );
          diffuseColor.rgb *= 0.55 + dt.b * 0.9;
          diffuseColor.a *= dt.a * vFadeOut;
          if ( diffuseColor.a < 0.01 ) discard;`,
        );
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, count);
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, HIDE);
      this.mesh.setColorAt(i, this.c.setHex(0xffffff));
    }
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 1;
    scene.add(this.mesh);
  }

  /** (x, z)'ye `size` metre genişliğinde bir iz bırakır. */
  add(kind: DecalKind, x: number, z: number, size: number, life = 40, color?: number) {
    const now = performance.now();
    // Aynı yere art arda düşen damlalar tek iz sayılır: havuz küçük damlalarla dolmaz.
    if (kind === 'blood' && now - this.lastT < 120 && Math.hypot(x - this.lastX, z - this.lastZ) < size * 0.7) return;
    if (kind === 'blood') {
      this.lastX = x;
      this.lastZ = z;
      this.lastT = now;
    }
    const i = this.next;
    this.next = (this.next + 1) % this.count;
    const e = Math.max(0.6, size * 0.4);
    const h = this.heightAt;
    this.nrm.set(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize();
    this.q.setFromUnitVectors(UP, this.nrm).multiply(this.q2.setFromAxisAngle(UP, Math.random() * 6.28));
    // Büyük izler tümseğe gömülmesin diye biraz daha yukarıda durur.
    this.m.compose(new THREE.Vector3(x, h(x, z) + 0.1 + size * 0.004, z), this.q, new THREE.Vector3(size, 1, size));
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.c.setHex(color ?? COLOR[kind]));
    this.info.setXY(i, kind === 'scorch' ? 2 : kind === 'crack' ? 3 : Math.random() < 0.5 ? 0 : 1, 1);
    this.t[i] = 0;
    this.life[i] = life;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.info.needsUpdate = true;
  }

  update(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.t[i] += dt;
      const left = this.life[i] - this.t[i];
      if (left < 8) {
        this.info.setY(i, Math.max(0, left / 8));
        dirty = true;
      }
      if (left <= 0) {
        this.life[i] = 0;
        this.mesh.setMatrixAt(i, HIDE);
        this.mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (dirty) this.info.needsUpdate = true;
  }
}
