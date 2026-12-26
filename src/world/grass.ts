import * as THREE from 'three';
import type { World } from './world';
import { CFG } from '../data/config';
import { TUFTS, leafShading, tuftAtlas } from '../core/foliage';
import { windUniforms } from '../core/wind';
import { districtGap, onRoad, wallDist } from './layout';

function hash(ix: number, iz: number, k: number) {
  const n = Math.sin(ix * 127.1 + iz * 311.7 + k * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Yavaş değişen çayır gürültüsü (0..1): başaklı otlar ve çiçekler öbek öbek çıkar. */
const patch = (x: number, z: number, s: number) => 0.5 + 0.25 * Math.sin(x * 0.031 * s + 1.7) + 0.25 * Math.cos(z * 0.027 * s - x * 0.011 * s);

/**
 * Oyuncunun çevresinde dolaşan ot öbekleri. Öbekler sabit bir ızgaraya göre yerleşir ve ızgara bir halka gibi
 * sarılır: oyuncu ilerleyince yalnızca geride kalan sıra öne taşınır, öbekler yerinden oynamaz.
 * Kenarda küçülerek kaybolmaları gölgelendiricide hesaplanır.
 */
class GrassLayer {
  readonly mesh: THREE.InstancedMesh;
  private readonly side: number;
  private readonly cellAt: Int32Array;
  private readonly kind: THREE.InstancedBufferAttribute;
  private readonly center = { value: new THREE.Vector2() };
  private lastX = NaN;
  private lastZ = NaN;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly c = new THREE.Color();

  /** `cell` öbek aralığı (m), `half` her yönde hücre sayısı, `size` boy çarpanı, `fill` dolu hücre oranı. */
  constructor(
    scene: THREE.Scene,
    private readonly world: World,
    private readonly cell: number,
    half: number,
    private readonly size: number,
    private readonly fill: number,
    private readonly seed: number,
  ) {
    this.side = half * 2;
    const n = this.side * this.side;
    this.cellAt = new Int32Array(n * 2).fill(0x7fffffff);
    // Üç çapraz düzlem; normaller yukarı bakar ki otlar zeminle aynı ışığı alsın.
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI;
      const cx = Math.cos(a) * 0.5;
      const cz = Math.sin(a) * 0.5;
      pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      const b = i * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(12).fill([0, 1, 0]).flat(), 3));
    geo.setIndex(idx);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    geo.setAttribute('kind', this.kind);
    const mat = new THREE.MeshLambertMaterial({ map: tuftAtlas(), alphaTest: 0.4, side: THREE.DoubleSide });
    mat.alphaToCoverage = true;
    const reach = half * cell;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = windUniforms.uWindTime;
      shader.uniforms.uWindGust = windUniforms.uWindGust;
      shader.uniforms.uCenter = this.center;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float kind;\nvarying float vLeaf;\nvarying float vTip;\nuniform float uWindTime;\nuniform float uWindGust;\nuniform vec2 uCenter;')
        .replace('#include <uv_vertex>', `vMapUv = vec2( ( uv.x * 0.98 + 0.01 + kind ) / ${TUFTS.toFixed(1)}, uv.y );`)
        .replace(
          '#include <project_vertex>',
          `
          vLeaf = 1.0;
          vTip = position.y;
          vec4 root = instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
          vec4 wPos = instanceMatrix * vec4( transformed, 1.0 );
          float gd = distance( root.xz, uCenter ) / ${reach.toFixed(1)};
          // Kenara doğru yere gömülerek kaybolur: öbekler birden belirmez.
          wPos.xyz = mix( root.xyz, wPos.xyz, 1.0 - smoothstep( 0.68, 0.97, gd ) );
          float tall = wPos.y - root.y;
          float ph = root.x * 0.11 + root.z * 0.083;
          // Rüzgâr çayırın üstünden dalga dalga geçer; uçlarda ince bir titreme kalır.
          float wave = sin( uWindTime * 1.6 - ph * 1.4 ) * 0.5 + 0.5;
          float fl = sin( uWindTime * 6.0 + ph * 9.0 ) * 0.14;
          float bend = ( wave * ( 0.25 + 0.75 * uWindGust ) + fl ) * tall * tall * 0.55;
          wPos.x += bend;
          wPos.z += bend * 0.5;
          wPos.y -= bend * 0.35;
          vec4 mvPosition = viewMatrix * wPos;
          gl_Position = projectionMatrix * mvPosition;
          `,
        );
      leafShading(shader, 1024, 0.5);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vTip;')
        // Dipte otlar birbirini gölgeler, uçlar ışık alır.
        .replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= mix( 0.62, 1.12, smoothstep( 0.0, 0.75, vTip ) );');
    };
    mat.customProgramCacheKey = () => `grass-${reach}`;
    this.mesh = new THREE.InstancedMesh(geo, mat, n);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  update(px: number, pz: number) {
    this.center.value.set(px, pz);
    const C = this.cell;
    const cx = Math.round(px / C);
    const cz = Math.round(pz / C);
    if (cx === this.lastX && cz === this.lastZ) return;
    this.lastX = cx;
    this.lastZ = cz;
    const N = this.side;
    const half = N / 2;
    let lo = Infinity;
    let hi = -1;
    for (let ix = cx - half; ix < cx + half; ix++) {
      const row = mod(ix, N) * N;
      for (let iz = cz - half; iz < cz + half; iz++) {
        const i = row + mod(iz, N);
        if (this.cellAt[i * 2] === ix && this.cellAt[i * 2 + 1] === iz) continue;
        this.cellAt[i * 2] = ix;
        this.cellAt[i * 2 + 1] = iz;
        this.place(i, ix, iz);
        if (i < lo) lo = i;
        if (i > hi) hi = i;
      }
    }
    if (hi < 0) return;
    for (const [a, k] of [[this.mesh.instanceMatrix, 16], [this.mesh.instanceColor!, 3], [this.kind, 1]] as [THREE.InstancedBufferAttribute, number][]) {
      a.clearUpdateRanges();
      a.addUpdateRange(lo * k, (hi - lo + 1) * k);
      a.needsUpdate = true;
    }
  }

  private place(i: number, ix: number, iz: number) {
    const W = CFG.world;
    const S = this.seed;
    const x = (ix + hash(ix, iz, S + 1)) * this.cell;
    const z = (iz + hash(ix, iz, S + 2)) * this.cell;
    let scale = 0;
    if (hash(ix, iz, S + 3) < this.fill && Math.hypot(x, z) > W.walls[0].r + 8 && !onRoad(x, z, 7.4) && districtGap(x, z) > 0 && wallDist(x, z) >= 9 && !this.world.bare?.(x, z)) {
      const y = this.world.heightAt(x, z);
      if (!this.world.solidAt(x, y + 0.5, z, 0.4)) {
        const h = hash(ix, iz, S + 4);
        const lush = patch(x, z, 1);
        const pick = hash(ix, iz, S + 7);
        // Öbek türü: çoğu kısa çayır; başaklı ot ve çiçekler kendi bölgelerinde yoğunlaşır.
        const kind = pick < 0.2 * lush ? 1 : pick > 1 - 0.16 * patch(z, x, 1.7) ? 2 : pick > 0.55 && pick < 0.68 ? 3 : 0;
        scale = this.size * (0.55 + h * 0.6) * (0.75 + lush * 0.45) * (kind === 1 ? 1.35 : 1);
        this.kind.setX(i, kind);
        this.p.set(x, y - 0.04, z);
        const v = hash(ix, iz, S + 6);
        this.c.setHSL(0.19 + lush * 0.045 + v * 0.02, 0.3, 0.74 + v * 0.14);
      }
    }
    if (scale <= 0.02) this.m.makeScale(0, 0, 0);
    else {
      this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash(ix, iz, S + 5) * 6.28);
      this.m.compose(this.p, this.q, this.s.set(scale * 1.5, scale, scale * 1.5));
    }
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.setColorAt(i, this.c);
  }
}

/** Çimen: ayak altında sık ve kısa bir kat, çevrede seyrek ve uzun öbekler. */
export class Grass {
  private readonly layers: GrassLayer[];

  constructor(scene: THREE.Scene, world: World, lowPower = false) {
    this.layers = lowPower
      ? [new GrassLayer(scene, world, 2.1, 26, 0.75, 0.8, 0)]
      : [new GrassLayer(scene, world, 1.75, 46, 0.78, 0.86, 0), new GrassLayer(scene, world, 0.72, 34, 0.42, 0.9, 20)];
  }

  update(px: number, pz: number) {
    for (const l of this.layers) l.update(px, pz);
  }
}
