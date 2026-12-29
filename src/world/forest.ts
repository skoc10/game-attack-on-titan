import * as THREE from 'three';
import { rockMaterial } from '../core/masonry';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../data/config';
import { LOW_POWER } from '../core/device';
import { mulberry32, type Rng } from '../core/rng';
import { treeMaterial } from '../core/foliage';
import { bushGeo, giantGeo, leafyGeo, pineGeo, rockGeo } from './treeGeo';
import { heightAt } from './terrain';
import { DIRS, EDGE, GIANT_FOREST, ROAD_END, STORY_VILLAGES, districtGap, inGiantForest, onRoad, wallDist } from './layout';

export interface Tree {
  x: number;
  z: number;
  y: number;
  r: number;
  h: number;
  /** 0: çam, 1: geniş yapraklı, 2: dev ağaç (gövdesi yüz metreyi aşar). */
  kind: 0 | 1 | 2;
  /** Çizildiği toplu ağ ve oradaki sırası (ağaç sökülünce gizlemek için). */
  mesh?: THREE.InstancedMesh;
  slot?: number;
}

const STORY_SPOTS = Object.values(STORY_VILLAGES);

function validSpot(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < CFG.world.walls[0].r + 50 || r > EDGE - 60) return false;
  if (onRoad(x, z, 26)) return false; // ana yollar açık kalsın
  if (districtGap(x, z) < 12) return false; // kasabaların içi ve önü açık
  if (inGiantForest(x, z, 40)) return false; // orada dev ağaçlar var
  if (STORY_SPOTS.some((v) => Math.hypot(v.x - x, v.z - z) < 90)) return false; // hikâye köylerinde ara sahne oynar
  return wallDist(x, z) >= 34;
}

export function generateTrees(rng: Rng): Tree[] {
  const trees: Tree[] = [];
  const cluster = (minR: number, maxR: number, count: number) => {
    for (let c = 0; c < count; c++) {
      const a = rng() * Math.PI * 2;
      const rr = minR + rng() * (maxR - minR);
      const cx = Math.sin(a) * rr;
      const cz = Math.cos(a) * rr;
      const spread = 50 + rng() * 110;
      const n = 22 + Math.floor(rng() * 50);
      // Her koru ağırlıklı olarak tek türdendir.
      const leafy = rng() < 0.35;
      for (let i = 0; i < n; i++) {
        const ta = rng() * Math.PI * 2;
        const td = Math.sqrt(rng()) * spread;
        const x = cx + Math.sin(ta) * td;
        const z = cz + Math.cos(ta) * td;
        if (!validSpot(x, z)) continue;
        const kind = (rng() < 0.85 ? leafy : !leafy) ? 1 : 0;
        const h = kind === 1 ? 24 + rng() * 14 : 28 + rng() * 22;
        trees.push({ x, z, y: heightAt(x, z) - 1, r: 1.1 + rng() * 1.0, h, kind });
      }
    }
  };
  const [w0, w1, w2] = CFG.world.walls;
  cluster(w0.r + 80, w1.r - 50, 44);
  cluster(w1.r + 50, w2.r - 50, 74);
  cluster(w2.r + 60, EDGE - 120, 92);
  giantTrees(trees, rng);
  // Yol kenarı ağaçları: kapılar arası rotalarda kanca noktası sağlar.
  for (const ang of DIRS) {
    const fx = Math.sin(ang);
    const fz = Math.cos(ang);
    for (let d = CFG.world.walls[0].r + 80; d < ROAD_END; d += 50) {
      for (const side of [-1, 1]) {
        const off = side * (30 + rng() * 14);
        const along = d + rng() * 20;
        const x = fx * along + fz * off;
        const z = fz * along - fx * off;
        if (!validSpot(x, z)) continue;
        trees.push({ x, z, y: heightAt(x, z) - 1, r: 1.2 + rng() * 0.6, h: 30 + rng() * 14, kind: rng() < 0.3 ? 1 : 0 });
      }
    }
  }
  return trees;
}

/** Haritayı saran orman kuşağı: iç kenarı seyrek başlar, dünyanın sınırına doğru sıklaşır. */
export const EDGE_FOREST = { inner: EDGE - 480, dense: EDGE - 160, outer: EDGE + 300 } as const;

/**
 * Dünyanın kenarını baştan sona saran sık orman. Kendi rastgele sayı akışını kullanır (öbür ağaçların,
 * köylerin ve evlerin yeri değişmez). `skip` doğruysa o noktaya ağaç konmaz (köyler gibi).
 */
/** Sınırdaki dev ağaçların aralığı (m). */
export const EDGE_GIANT_STEP = 58;

export function edgeForest(skip: (x: number, z: number) => boolean): Tree[] {
  const rng = mulberry32(4242);
  const F = EDGE_FOREST;
  const half = CFG.world.size / 2 - 6;
  const trees: Tree[] = [];
  const STEP = 16;
  for (let gx = -half; gx <= half; gx += STEP) {
    for (let gz = -half; gz <= half; gz += STEP) {
      const r0 = Math.hypot(gx, gz);
      if (r0 < F.inner - STEP || r0 > F.outer + STEP) continue;
      const x = gx + (rng() - 0.5) * STEP * 0.9;
      const z = gz + (rng() - 0.5) * STEP * 0.9;
      const r = Math.hypot(x, z);
      if (r < F.inner || r > F.outer || Math.abs(x) > half || Math.abs(z) > half) continue;
      // İç kenarda seyrek, sınıra yaklaştıkça sık.
      const k = r >= F.dense ? 1 : (r - F.inner) / (F.dense - F.inner);
      if (rng() > 0.15 + 0.85 * k * k) continue;
      if (inGiantForest(x, z, 30) || skip(x, z)) continue;
      // Sık kuşak ve haritanın dışı dev ağaçlardan oluşur (aşağıda); iç kenarda olağan ağaçlar kalır.
      if (r > F.dense) continue;
      const kind = rng() < 0.7 ? 0 : 1;
      const h = kind === 0 ? 32 + rng() * 22 : 26 + rng() * 16;
      trees.push({ x, z, y: heightAt(x, z) - 1, r: 1.3 + rng() * 1.1, h, kind });
    }
  }
  // Dev ağaçlar: Kız Dev'in ormanındaki gibi 80–130 m'lik gövdeler, haritayı çepeçevre sarar.
  const G = EDGE_GIANT_STEP;
  for (let gx = -half; gx <= half; gx += G) {
    for (let gz = -half; gz <= half; gz += G) {
      const x = gx + (rng() - 0.5) * G * 0.55;
      const z = gz + (rng() - 0.5) * G * 0.55;
      const r = Math.hypot(x, z);
      if (r <= F.dense || r > F.outer || Math.abs(x) > half || Math.abs(z) > half) continue;
      if (inGiantForest(x, z, 60) || skip(x, z)) continue;
      const h = 80 + rng() * 50;
      trees.push({ x, z, y: heightAt(x, z) - 1.5, r: h * GIANT_TRUNK, h, kind: 2 });
    }
  }
  return trees;
}

/** Dev ağaç gövdesinin taban yarıçapı (boyun oranı olarak). */
export const GIANT_TRUNK = 0.062;

/** Dev ağacın dalları (birim ağaçta): gövdedeki yükseklik, yön, uzunluk ve dikeyden açı; ucunda yaprak kümesi. */
const BRANCHES = Array.from({ length: 8 }, (_, i) => ({
  y: 0.42 + i * 0.058,
  a: i * 2.4,
  len: 0.17 - i * 0.009,
  up: 1.05 - i * 0.04,
  blob: 0.09 + (i % 3) * 0.014,
}));
/** Tepe tacının yaprak kümeleri: merkez ve yarıçaplar (birim ağaçta). */
const CROWN: [number, number, number, number, number][] = [
  [0, 0.93, 0, 0.11, 0.06],
  [0.05, 0.88, 0.04, 0.08, 0.045],
  [-0.05, 0.86, -0.03, 0.085, 0.045],
];
const BLOB_RY = 0.045;

/** Dev ağacın kendi ekseni etrafındaki dönüşü: konumundan türetilir (rastgele sayı akışını bozmaz). */
export function giantYaw(t: Tree) {
  const s = Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453;
  return (s - Math.floor(s)) * Math.PI * 2;
}

/** Üstünde durulabilen yaprak kümesi (yatay yarıçap rx, dikey yarıçap ry). */
export interface Canopy {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
}
/** Üstünde yürünebilen dal: tabandan uca, uçta incelen yarıçapla. */
export interface Bough {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  ra: number;
  rb: number;
}

/** Dev ağacın dünyadaki dalları ve yaprak kümeleri: görselle aynı ölçüler. */
export function giantPerches(t: Tree): { canopies: Canopy[]; boughs: Bough[] } {
  const h = t.h;
  const yaw = giantYaw(t);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  // Birim ağaçtaki (x, z) noktasını ağacın dönüşüyle dünyaya taşır.
  const wx = (x: number, z: number) => t.x + (x * cy + z * sy) * h;
  const wz = (x: number, z: number) => t.z + (-x * sy + z * cy) * h;
  const canopies: Canopy[] = [];
  const boughs: Bough[] = [];
  for (const b of BRANCHES) {
    const tx = Math.sin(b.up) * b.len;
    const ty = b.y + Math.cos(b.up) * b.len;
    const ux = Math.cos(b.a) * tx;
    const uz = -Math.sin(b.a) * tx;
    boughs.push({ ax: t.x, ay: t.y + b.y * h, az: t.z, bx: wx(ux, uz), by: t.y + ty * h, bz: wz(ux, uz), ra: 0.013 * h, rb: 0.005 * h });
    canopies.push({ x: wx(ux, uz), y: t.y + (ty + 0.01) * h, z: wz(ux, uz), rx: b.blob * h, ry: BLOB_RY * h });
  }
  for (const [x, y, z, rad, ry] of CROWN) canopies.push({ x: wx(x, z), y: t.y + y * h, z: wz(x, z), rx: rad * h, ry: ry * h });
  return { canopies, boughs };
}

/**
 * Dev ağaçlar ormanı: 90–140 m'lik gövdeler, aralarında atla geçilebilecek kadar boşluk.
 * Ortasından geçen orman yolu açık kalır.
 */
function giantTrees(trees: Tree[], rng: Rng) {
  const out: Tree[] = [];
  const F = GIANT_FOREST;
  for (let tries = 0; tries < 6000 && out.length < 520; tries++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * (F.r - 20);
    const x = F.x + Math.sin(a) * d;
    const z = F.z + Math.cos(a) * d;
    if (onRoad(x, z, 24) || Math.hypot(x, z) > EDGE - 80) continue;
    if (out.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 56 * 56)) continue;
    const h = 90 + rng() * 50;
    out.push({ x, z, y: heightAt(x, z) - 1.5, r: h * GIANT_TRUNK, h, kind: 2 });
  }
  trees.push(...out);
}

/** Ağaç ve süs bölgelerinin kenar uzunluğu (m). */
const CHUNK = 340;

/**
 * Kanca ışını için sade gövde ve taç biçimleri: çizilen yaprak kartlarının boşluklarından etkilenmez, hesabı ucuzdur.
 * Birim ağaçta kurulur (dev ağaç her eksende boyla, öbürleri gövde yarıçapı ve boyla ölçeklenir).
 */
function solidGeo(kind: 0 | 1 | 2) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    parts.push(n);
  };
  const ball = (x: number, y: number, z: number, rx: number, ry: number) => {
    const b = new THREE.IcosahedronGeometry(1, 1);
    b.scale(rx, ry, rx);
    b.translate(x, y, z);
    add(b);
  };
  if (kind === 2) {
    const trunk = new THREE.CylinderGeometry(GIANT_TRUNK * 0.48, GIANT_TRUNK, 0.92, 12, 1);
    trunk.translate(0, 0.46, 0);
    add(trunk);
    for (const { y, a, len, up, blob } of BRANCHES) {
      const br = new THREE.CylinderGeometry(0.005, 0.013, len, 6);
      br.translate(0, len / 2, 0);
      br.rotateZ(-up);
      br.rotateY(a);
      br.translate(0, y, 0);
      add(br);
      const tx = Math.sin(up) * len;
      ball(Math.cos(a) * tx, y + Math.cos(up) * len + 0.01, -Math.sin(a) * tx, blob, BLOB_RY);
    }
    for (const [x, y, z, rad, ry] of CROWN) ball(x, y, z, rad, ry);
  } else {
    const trunk = new THREE.CylinderGeometry(0.3, 1.1, 0.9, 8, 1);
    trunk.translate(0, 0.45, 0);
    add(trunk);
    if (kind === 0) {
      const cone = new THREE.ConeGeometry(5, 0.72, 9, 1);
      cone.translate(0, 0.64, 0);
      add(cone);
    } else {
      ball(0, 0.75, 0, 4.4, 0.2);
      ball(0, 0.63, 0, 5.4, 0.13);
    }
  }
  return mergeGeometries(parts)!;
}

/** Bu uzaklıktan sonra bölgeler az kartlı ağaçlarla çizilir (m). */
const LOD_NEAR = LOW_POWER ? 90 : 420;

/** Bölgelerin ayrıntı düzeyini oyuncuya göre seçer: yakında tam ağaç, uzakta sade sürümü. */
export function updateForestLod(meshes: THREE.InstancedMesh[], x: number, z: number) {
  for (const m of meshes) {
    const s = m.boundingSphere!;
    const near = Math.hypot(s.center.x - x, s.center.z - z) < LOD_NEAR + CHUNK * 0.5;
    const geo = (near ? m.userData.near : m.userData.far) as THREE.BufferGeometry;
    if (m.geometry !== geo) m.geometry = geo;
  }
}

let forestMat: THREE.Material | null = null;
let forestGeo: { near: THREE.BufferGeometry; far: THREE.BufferGeometry; solid: THREE.BufferGeometry }[] | null = null;

export function buildForest(trees: Tree[], rng: Rng) {
  // Ağaçlar rüzgârda tepeden sallanır (dev ağaçlar çok az).
  const mat = (forestMat ??= treeMaterial(0.02, 45));
  const shape = { trunk: GIANT_TRUNK, branches: BRANCHES, crown: CROWN, blobRy: BLOB_RY };
  const kinds = (forestGeo ??= ([pineGeo, leafyGeo, (far: boolean) => giantGeo(shape, far)] as const).map((make, i) => ({
    near: make(false),
    far: make(true),
    solid: solidGeo(i as 0 | 1 | 2),
  })));
  const meshes: THREE.InstancedMesh[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  // Ağaçlar bölgelere ayrılır: görüş ve gölge alanı dışındaki bölgeler hiç çizilmez.
  const chunks = new Map<string, Tree[]>();
  for (const t of trees) {
    const k = `${t.kind}:${Math.floor(t.x / CHUNK)}:${Math.floor(t.z / CHUNK)}`;
    let list = chunks.get(k);
    if (!list) chunks.set(k, (list = []));
    list.push(t);
  }
  for (const list of chunks.values()) {
    const kind = kinds[list[0].kind];
    const im = new THREE.InstancedMesh(kind.far, mat, list.length);
    im.userData = { near: kind.near, far: kind.far };
    list.forEach((t, i) => {
      const spin = rng() * 6.28;
      // Dev ağacın dönüşü sabittir: üstünde durulan dallar ve yaprak kümeleri aynı yerde hesaplanır.
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t.kind === 2 ? giantYaw(t) : spin);
      // Dev ağaçlar her eksende aynı ölçeklenir (dalları yatay uzanır); diğerleri gövde yarıçapı ve boyla.
      if (t.kind === 2) s.setScalar(t.h);
      else s.set(t.r, t.h, t.r);
      m.compose(p.set(t.x, t.y, t.z), q, s);
      im.setMatrixAt(i, m);
      t.mesh = im;
      t.slot = i;
      im.setColorAt(i, c.setHSL(0.1 + rng() * 0.08, 0.12, 0.78 + rng() * 0.22));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true;
    im.receiveShadow = true;
    // Kanca ışını sade biçime atılır; örnek yerleri aynı diziyi paylaşır (sökülen ağaç ikisinde de kaybolur).
    const solid = new THREE.InstancedMesh(kind.solid, mat, list.length);
    solid.instanceMatrix = im.instanceMatrix;
    solid.boundingSphere = im.boundingSphere;
    im.raycast = (ray, hits) => solid.raycast(ray, hits);
    meshes.push(im);
  }
  return meshes;
}

/** Çalılar ve kayalar: çarpışması olmayan ufak süsler, ağaçların ve yolun çevresinde. */
export function buildProps(trees: Tree[], rng: Rng) {
  const spots: { x: number; z: number; rock: boolean }[] = [];
  for (const t of trees) {
    const n = rng() < 0.55 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.28;
      const d = t.r + 2 + rng() * 9;
      spots.push({ x: t.x + Math.sin(a) * d, z: t.z + Math.cos(a) * d, rock: rng() < 0.3 });
    }
  }
  for (const ang of DIRS) {
    const fx = Math.sin(ang);
    const fz = Math.cos(ang);
    for (let d = CFG.world.walls[0].r + 30; d < ROAD_END; d += 11) {
      if (rng() < 0.5) continue;
      const off = (rng() < 0.5 ? -1 : 1) * (8 + rng() * 14);
      const along = d + rng() * 8;
      spots.push({ x: fx * along + fz * off, z: fz * along - fx * off, rock: rng() < 0.45 });
    }
  }
  const valid = spots.filter((sp) => {
    const r = Math.hypot(sp.x, sp.z);
    return r > CFG.world.walls[0].r + 45 && r < EDGE && wallDist(sp.x, sp.z) >= 12 && !onRoad(sp.x, sp.z, 7.5) && districtGap(sp.x, sp.z) > 2;
  });
  const bushMat = treeMaterial(0.04, 2);
  const rockMat = rockMaterial({ vertexColors: true }, 0.42);
  const bushes = valid.filter((v) => !v.rock);
  const rocks = valid.filter((v) => v.rock);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  const out: THREE.InstancedMesh[] = [];
  const make = (geo: THREE.BufferGeometry, all: typeof valid, rock: boolean) => {
    const chunks = new Map<string, typeof valid>();
    for (const sp of all) {
      const k = `${Math.floor(sp.x / CHUNK)}:${Math.floor(sp.z / CHUNK)}`;
      let l = chunks.get(k);
      if (!l) chunks.set(k, (l = []));
      l.push(sp);
    }
    for (const list of chunks.values()) out.push(makeChunk(geo, list, rock));
  };
  const makeChunk = (geo: THREE.BufferGeometry, list: typeof valid, rock: boolean) => {
    const im = new THREE.InstancedMesh(geo, rock ? rockMat : bushMat, list.length);
    list.forEach((sp, i) => {
      const k = rock ? 0.5 + rng() * 1.4 : 0.8 + rng() * 1.3;
      q.setFromEuler(e.set(rock ? rng() * 3 : 0, rng() * 6.28, rock ? rng() * 3 : 0));
      m.compose(p.set(sp.x, heightAt(sp.x, sp.z) + k * (rock ? 0.25 : 0.45), sp.z), q, s.set(k * (1 + rng() * 0.5), k * (rock ? 0.7 : 0.75), k * (1 + rng() * 0.5)));
      im.setMatrixAt(i, m);
      im.setColorAt(i, c.setHSL(0.1, 0.08, 0.78 + rng() * 0.22));
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = !rock;
    im.receiveShadow = true;
    return im;
  };
  make(bushGeo(), bushes, false);
  make(rockGeo(), rocks, true);
  return out;
}
