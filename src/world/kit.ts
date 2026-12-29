import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Rng } from '../core/rng';

/** Yapı takımı: dokulu ilkel parçalar (kutu, silindir, beşik çatı) ve onları malzemeye göre birleştiren toplayıcı. */

/** `ashlar`: yosunsuz, açık renk kesme taş; `slate`: arduvaz çatı. */
export type MatKey = 'stone' | 'ashlar' | 'slate' | 'wood' | 'roof' | 'cloth' | 'water';
const CHUNK = 420;

/** Kutu: doku her yüzde gerçek ölçüsüne göre döşenir (bir karo = tile metre). */
export function tbox(w: number, h: number, d: number, tile = 4) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const span: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * span[f][0]) / tile, (uv.getY(i) * span[f][1]) / tile);
  }
  return geo;
}

export function tcyl(rt: number, rb: number, h: number, seg: number, tile = 4, open = false) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const around = (2 * Math.PI * Math.max(rt, rb)) / tile;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * h) / tile);
  return geo;
}

/** Beşik çatı prizması: X ekseni boyunca `len`, genişlik `w`, tabandan mahyaya `h`. Taban y=0. */
export function prism(len: number, w: number, h: number) {
  const x = len / 2;
  const z = w / 2;
  // prettier-ignore
  const p = [
    -x, 0, z, x, 0, z, x, h, 0, -x, 0, z, x, h, 0, -x, h, 0,
    x, 0, -z, -x, 0, -z, -x, h, 0, x, 0, -z, -x, h, 0, x, h, 0,
    x, 0, z, x, 0, -z, x, h, 0,
    -x, 0, -z, -x, 0, z, -x, h, 0,
  ];
  const s = Math.hypot(z, h) / 3;
  const u = len / 3;
  // prettier-ignore
  const uv = [0, 0, u, 0, u, s, 0, 0, u, s, 0, s, 0, 0, u, 0, u, s, 0, 0, u, s, 0, s, 0, 0, w / 3, 0, w / 6, h / 3, 0, 0, w / 3, 0, w / 6, h / 3];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
export const tmpC = new THREE.Color();

/**
 * Yapının birleşik ağdaki bir parçası: hangi ağda, hangi köşelerde ve nerede. Yıkılınca bu köşeler
 * kırık bir yığına indirilir.
 */
export interface LandmarkPiece {
  mesh: THREE.Mesh | null;
  start: number;
  count: number;
  x: number;
  z: number;
  wrecked: boolean;
  /** Birleştirmeden önce: ağın anahtarı. */
  key: string;
}

/** Parçaları malzemeye ve bölgeye göre toplayıp birleştirir; her köşeye renk yazar. */
export class Kit {
  private readonly buckets = new Map<string, Map<MatKey, THREE.BufferGeometry[]>>();
  private readonly used = new Map<string, number>();
  readonly pieces: LandmarkPiece[] = [];
  /** Açıkken konan parçalar yıkılamaz (şato, sarayın kuleleri): kayıtları tutulmaz. */
  strong = false;

  /** `geo`yu (x, y, z)'ye yerleştirip `color` ile boyar. Dönüş: ry (Y), rx, rz. */
  put(mat: MatKey, geo: THREE.BufferGeometry, x: number, y: number, z: number, color: number, ry = 0, rx = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    tmpM.compose(tmpP.set(x, y, z), tmpQ.setFromEuler(tmpE.set(rx, ry, rz, 'YXZ')), ONE);
    g.applyMatrix4(tmpM);
    tmpC.setHex(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = tmpC.r;
      col[i * 3 + 1] = tmpC.g;
      col[i * 3 + 2] = tmpC.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const k = `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
    let byMat = this.buckets.get(k);
    if (!byMat) this.buckets.set(k, (byMat = new Map()));
    let list = byMat.get(mat);
    if (!list) byMat.set(mat, (list = []));
    list.push(g);
    const mk = `${k}|${mat}`;
    const start = this.used.get(mk) ?? 0;
    this.used.set(mk, start + n);
    if (!this.strong) this.pieces.push({ mesh: null, start, count: n, x, z, wrecked: false, key: mk });
    geo.dispose();
  }

  build(mats: Record<MatKey, THREE.Material>) {
    const group = new THREE.Group();
    const byKey = new Map<string, THREE.Mesh>();
    for (const [k, byMat] of this.buckets) {
      for (const [mat, list] of byMat) {
        const merged = mergeGeometries(list, false);
        for (const g of list) g.dispose();
        if (!merged) continue;
        const m = new THREE.Mesh(merged, mats[mat]);
        m.castShadow = mat !== 'water';
        m.receiveShadow = true;
        group.add(m);
        byKey.set(`${k}|${mat}`, m);
      }
    }
    for (const p of this.pieces) p.mesh = byKey.get(p.key) ?? null;
    return group;
  }
}

// Renkler: üç surun sancakları ve yapı malzemeleri.
export const BANNER = [0xa8322a, 0x3a5f8a, 0x4f7a3a];
export const STONE = 0xc9c2b4;
export const STONE_DARK = 0x8f897c;
export const MOSS = 0x8e9479;
export const WOOD = 0x7a5a3c;
export const WOOD_DARK = 0x4e3826;
export const SLATE = 0x5a6470;
export const TILE = 0xb0634a;
export const HOLE = 0x1c1a18;

/** Taş kulenin mazgal dişleri: kare tepenin dört kenarı boyunca. */
export function merlons(kit: Kit, x: number, y: number, z: number, half: number, color: number, rng: Rng, broken = 0) {
  const step = 2.3;
  const n = Math.max(2, Math.round((half * 2) / step));
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i <= n; i++) {
      if (i % 2 === 1) continue;
      if (broken > 0 && rng() < broken) continue;
      const t = -half + (i * half * 2) / n;
      const ox = side < 2 ? t : (side === 2 ? -1 : 1) * (half - 0.5);
      const oz = side < 2 ? (side === 0 ? -1 : 1) * (half - 0.5) : t;
      kit.put('stone', tbox(1.4, 1.7, 1.4), x + ox, y + 0.85, z + oz, color);
    }
  }
}
