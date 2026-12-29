import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp, mulberry32 } from '../core/rng';
import { Rig, type Humanoid } from './humanoid';

/**
 * Koruyucu Dev'in gövdesi: dört uzun kemik kol üstünde yürüyen, yarım kilometreyi aşan bir omurga.
 * Uzun boynunun ucunda minik bir kafa ve yere dek sarkan ak saçlar; ortasında içine girilebilen dev bir göğüs kafesi.
 * Kafesin tabanı (göğüs tablası) yürünebilir bir güvertedir; ortasında Buz Yürek asılıdır.
 * Ölçüler metredir ve `LONG.h` boyundaki dev içindir; başka boyda hepsi orantılı küçülür. İleri yön +Z, yer y = 0.
 */
export const LONG = {
  h: 150,
  /** Yürünebilir göğüs tablası: üst yüzü, yarı genişliği ve uçları. */
  deck: { y: 36, w: 17, z: 100 },
  heart: { y: 84, z: 0, r: 6 },
  /** Gövdenin önü (kafa) ve arkası (kuyruk ucu). */
  front: 205,
  back: -385,
  ribs: 15,
  /** Kafesin en geniş yerindeki yarı genişliği. */
  cage: 47,
};

/** Sırtın (omurganın ortasının) `z` hizasındaki yüksekliği. */
export const spineY = (z: number) => 139 - 0.00205 * (z - 10) * (z - 10);

/** Göğüs kafesinin `z` hizasındaki yarı genişliği. */
export const cageW = (z: number) => LONG.cage * Math.sqrt(Math.max(0, 1 - (z / 150) * (z / 150)));

/** `s` yanındaki kaburganın üstünde bir nokta: `u` 0 omurgada, 1 göğüs tablasının kenarında. */
export function ribPoint(z: number, s: number, u: number, out = new THREE.Vector3()) {
  const top = spineY(z) - 3;
  const bot = LONG.deck.y - 1.5;
  const a = lerp(1.5, -1.19, u);
  const x = Math.max(cageW(z) * Math.pow(Math.max(0, Math.cos(a)), 0.82), u > 0.5 ? LONG.deck.w + 0.4 : 2);
  // Kaburgalar aşağı indikçe geriye yatar.
  return out.set(s * x, (top + bot) / 2 + ((top - bot) / 2) * (Math.sin(a) / Math.sin(1.5)) * (a < 0 ? 1.07 : 1), z - Math.sin(u * Math.PI) * 9);
}

/** Yerel nokta (m) güvertenin üstünde mi (`m`: kenardan içeri pay). */
export const onDeck = (x: number, z: number, m = 0) => Math.abs(x) <= LONG.deck.w - m && Math.abs(z) <= LONG.deck.z - m;

/** Yerel nokta gövdenin içinde ya da kemiklerinin hizasında mı (yerdekiler sayılmaz). */
export function insideBones(x: number, y: number, z: number) {
  if (y < 9 || y > 185) return false;
  if (z > 130) return Math.abs(x) < 40 && z < LONG.front + 25;
  if (z < -140) return Math.abs(x) < 45 && z > LONG.back - 10;
  return Math.abs(x) < 95;
}

const ICE = 0x8fe0ff;
const BONE = 0xe4dac2;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Köşelere renk yazar: alt yüzler ve girintiler koyu, üstler açık; `k` genel ton. */
function tint(geo: THREE.BufferGeometry, k: number, seed: number) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const c = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const n = Math.sin(pos.getX(i) * 0.31 + seed) * Math.sin(pos.getY(i) * 0.23 + seed * 2) * Math.sin(pos.getZ(i) * 0.27 + seed * 3);
    const t = k * (0.74 + 0.24 * nor.getY(i) + 0.13 * n);
    c[i * 3] = t;
    c[i * 3 + 1] = t * (0.985 - 0.02 * n);
    c[i * 3 + 2] = t * (0.94 - 0.05 * n);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}

/** Eğri boyunca kalınlığı değişen, uçları kapalı kemik. `flat` < 1 ise yassıdır. */
function bone(pts: THREE.Vector3[], r: (u: number) => number, seg: number, sides: number, k = 1, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const fr = curve.computeFrenetFrames(seg, false);
  const p: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Vector3();
  const rings = seg + 3;
  for (let i = 0; i < rings; i++) {
    const j = Math.min(seg, Math.max(0, i - 1));
    const u = j / seg;
    curve.getPointAt(u, c);
    const rr = i === 0 || i === rings - 1 ? 0.001 : r(u);
    const N = fr.normals[j];
    const B = fr.binormals[j];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      const w = rr * (1 + 0.07 * Math.sin(a * 3 + u * 17 + pts[0].z));
      const ca = Math.cos(a) * w;
      const sa = Math.sin(a) * w * flat;
      p.push(c.x + N.x * ca + B.x * sa, c.y + N.y * ca + B.y * sa, c.z + N.z * ca + B.z * sa);
    }
  }
  for (let i = 0; i < rings - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a = i * sides + s;
      const b = i * sides + ((s + 1) % sides);
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return tint(g, k, pts[0].z + pts[0].x);
}

/** Uzun kemiğin kalınlığı: ortası ince, iki ucu topuzlu. */
const knob = (r: number, a = 0.55, b = 0.5) => (u: number) => r * (1 + a * Math.exp(-((u / 0.09) ** 2)) + b * Math.exp(-(((1 - u) / 0.09) ** 2)));
const taper = (a: number, b: number) => (u: number) => lerp(a, b, u);

function ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, k = 1, w = 14, h = 10) {
  const g = new THREE.SphereGeometry(1, w, h);
  g.deleteAttribute('uv');
  g.scale(rx, ry, rz);
  g.translate(x, y, z);
  return tint(g, k, x + z);
}

/** Buz dikeni: altı kenarlı sivri kristal. */
function shard(x: number, y: number, z: number, len: number, r: number, dir: THREE.Vector3) {
  const g = new THREE.ConeGeometry(r, len, 5, 1).translate(0, len / 2, 0);
  g.deleteAttribute('uv');
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), dir.clone().normalize()));
  g.translate(x, y, z);
  return g.toNonIndexed();
}

/** Omurlar: eğri boyunca makara biçimli gövdeler, sırtlarında diken, yanlarında çıkıntı. */
function vertebrae(pts: THREE.Vector3[], n: number, r: (u: number) => number, spike: (u: number) => number, side: number, out: THREE.BufferGeometry[]) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const c = new THREE.Vector3();
  const t = new THREE.Vector3();
  const up = new THREE.Vector3();
  const len = curve.getLength() / n;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    curve.getPointAt(u, c);
    curve.getTangentAt(u, t);
    up.set(1, 0, 0).cross(t).normalize();
    if (up.y < 0) up.negate();
    const rr = r(u);
    out.push(bone([c.clone().addScaledVector(t, -len * 0.42), c.clone(), c.clone().addScaledVector(t, len * 0.42)], (q) => rr * (0.86 + 0.32 * Math.abs(2 * q - 1) ** 2.4), 4, 10));
    const sp = spike(u);
    if (sp > 0.5) {
      // Diken, omurun gerisine doğru kıvrılır.
      const b = Math.sign(pts[pts.length - 1].z - pts[0].z) || -1;
      out.push(bone([c.clone().addScaledVector(up, rr * 0.6), c.clone().addScaledVector(up, rr + sp * 0.55).add(v(0, 0, b * sp * 0.12)), c.clone().addScaledVector(up, rr + sp).add(v(0, 0, b * sp * 0.42))], taper(rr * 0.42, rr * 0.07), 5, 7, 0.96, 0.6));
    }
    if (side > 0) {
      for (const s of [-1, 1]) out.push(bone([c.clone(), c.clone().add(v(s * (rr + side * 0.5), side * 0.12, 0)), c.clone().add(v(s * (rr + side), -side * 0.16, -side * 0.2))], taper(rr * 0.4, rr * 0.14), 4, 6, 0.92));
    }
  }
}

interface Parts {
  /** Kıpırdamayan gövde: omurga, kaburgalar, tabla, kürekler ve sütunlar. */
  frame: THREE.BufferGeometry[];
  frameIce: THREE.BufferGeometry;
  frameHit: THREE.BufferGeometry[];
  neck: THREE.BufferGeometry;
  neckHit: THREE.BufferGeometry;
  skull: THREE.BufferGeometry;
  sockets: THREE.BufferGeometry;
  jaw: THREE.BufferGeometry;
  crown: THREE.BufferGeometry;
  hair: THREE.BufferGeometry[];
  tail: THREE.BufferGeometry[];
  tailIce: THREE.BufferGeometry;
  tailHit: THREE.BufferGeometry[];
  /** [ön üst, ön alt, arka üst, arka alt]. */
  limbs: THREE.BufferGeometry[];
  limbHit: THREE.BufferGeometry[];
}

const NECK_AT = v(0, spineY(128), 128);
const NECK = [v(0, 0, 0), v(0, 9, 20), v(0, 7, 42), v(0, -5, 60), v(0, -13, 69)];
const TAIL_AT = v(0, spineY(-140), -140);
const TAIL = [v(0, 0, 0), v(0, -15, -34), v(0, -38, -74), v(0, -54, -112)];
const TAIL2 = [v(0, 0, 0), v(0, -12, -36), v(0, -17, -80), v(0, -8, -128)];
/** Kolların omuz, dirsek ve el noktaları (sağ yan; sol yan aynalanır). */
const LIMBS = [
  { s: v(30, 112, 108), e: v(82, 76, 90), f: v(70, 1, 124) },
  { s: v(26, 94, -126), e: v(76, 64, -102), f: v(66, 1, -138) },
];

let cache: Parts | null = null;

/** Parçaları bir kez kurar; sonraki yürüyüşlerde aynı geometriler kullanılır. */
function parts(): Parts {
  if (cache) return cache;
  const rng = mulberry32(90417);
  const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l, false)!;
  const D = LONG.deck;

  // ---- omurga
  const spine: THREE.BufferGeometry[] = [];
  const ridge: THREE.Vector3[] = [];
  for (let z = 132; z >= -144; z -= 23) ridge.push(v(0, spineY(z), z));
  vertebrae(ridge, 40, (u) => 5 + 1.6 * Math.sin(u * Math.PI), (u) => 9 + 19 * Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 1.5, 8, spine);
  // Kürek ve leğen kemikleri: omurgadan omuzlara inen geniş plakalar.
  for (const L of LIMBS) {
    for (const s of [-1, 1]) {
      const at = v(s * L.s.x, L.s.y, L.s.z);
      const y = spineY(L.s.z);
      spine.push(bone([v(0, y, L.s.z - 9), v(s * L.s.x * 0.55, y + 5, L.s.z - 5), at], knob(4.6, 0.3, 0.6), 10, 10));
      spine.push(bone([v(0, y, L.s.z + 10), v(s * L.s.x * 0.6, y - 7, L.s.z + 8), at], knob(3.4, 0.3, 0.5), 10, 9, 0.94));
      const blade = ball(0, 0, 0, 14, 21, 3.2, 0.97, 16, 10);
      blade.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.35, s * 0.5, s * 0.75)));
      blade.translate(s * L.s.x * 0.62, y - 3, L.s.z - 2);
      spine.push(blade);
      spine.push(ball(at.x, at.y, at.z, 8.5, 8, 8.5, 1));
    }
  }

  // ---- kaburgalar
  const ribs: THREE.BufferGeometry[] = [];
  const ribHit: THREE.BufferGeometry[][] = [[], [], [], [], []];
  const gap = (2 * (D.z - 5)) / (LONG.ribs - 1);
  for (let i = 0; i < LONG.ribs; i++) {
    const z = D.z - 5 - i * gap;
    for (const s of [-1, 1]) {
      const pts = Array.from({ length: 11 }, (_, k) => ribPoint(z, s, k / 10));
      const thick = 2.9 + 0.5 * Math.sin(i * 2.3);
      ribs.push(bone(pts, (u) => thick * (1.25 - 0.55 * u + 0.35 * Math.exp(-(((1 - u) / 0.05) ** 2))), 26, 9, 0.94 + rng() * 0.1, 0.78));
      ribHit[i % 5 === 0 ? 0 : Math.min(4, Math.floor(i / 3))].push(bone(pts, () => thick * 1.05, 9, 5));
      // Üç kaburgada bir dışa bakan uzun mahmuz.
      if (i % 3 === 1) {
        const a = ribPoint(z, s, 0.4);
        ribs.push(bone([a.clone(), a.clone().add(v(s * 9, 4, -3)), a.clone().add(v(s * 17, 13, -8))], taper(2.1, 0.2), 6, 7, 0.98));
      }
    }
  }

  // ---- göğüs tablası: birbirine geçen kemik plakalar, altta sırt, iki yanda korkuluk
  const deck: THREE.BufferGeometry[] = [];
  const plates = 24;
  const pl = (2 * D.z) / plates;
  for (let i = 0; i < plates; i++) {
    const g = new THREE.BoxGeometry(D.w * 2 + 2 + rng() * 2.5, 3.4, pl * 0.95, 8, 1, 2);
    g.deleteAttribute('uv');
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k);
      const top = p.getY(k) > 0;
      const e = Math.max(0, Math.abs(x) - D.w + 2);
      p.setY(k, top ? p.getY(k) - e * 0.25 - Math.abs(p.getZ(k)) * 0.04 : p.getY(k) - 2.4 * Math.cos((x / (D.w + 2)) * 1.4));
    }
    g.translate((rng() - 0.5) * 1.2, D.y - 1.7, -D.z + pl * (i + 0.5));
    g.computeVertexNormals();
    deck.push(tint(g, 0.66 + rng() * 0.14, i));
  }
  const line = (x: number, y: number, amp: number) => Array.from({ length: 13 }, (_, i) => v(x + Math.sin(i * 1.7) * amp, y + Math.cos(i * 2.1) * amp, D.z + 4 - i * ((2 * D.z + 8) / 12)));
  deck.push(bone(line(0, D.y - 6, 0.4), knob(3.6, 0.3, 0.3), 30, 9, 0.85));
  for (const s of [-1, 1]) deck.push(bone(line(s * (D.w + 0.6), D.y + 0.7, 0.35), () => 1.5, 40, 7, 0.95));
  // İçerideki kemik sütunlar: güverteden omurgaya; siper ve kanca noktası.
  const pillars = [
    [9.5, 56],
    [-9.5, 48],
    [9.5, -46],
    [-9.5, -58],
  ].map(([x, z]) => [v(x, D.y - 1, z), v(x * 1.5, D.y + 34, z * 0.96), v(x * 1.1, D.y + 70, z * 0.92), v(x * 0.2, spineY(z * 0.9), z * 0.9)]);
  for (const p of pillars) deck.push(bone(p, knob(1.9, 0.7, 0.5), 16, 8, 0.97));
  // Buz Yürek'i tutan kemik pençeler.
  const H = LONG.heart;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const c = Math.cos(a);
    const q = Math.sin(a);
    deck.push(bone([v(c * 2, spineY(q * 8) - 4, H.z + q * 8), v(c * 13, H.y + 22, H.z + q * 13), v(c * 10.5, H.y + 2, H.z + q * 10.5), v(c * 4, H.y - 9, H.z + q * 4)], taper(1.5, 0.25), 12, 6, 1));
  }

  // ---- buz: sırt dikenlerinin dibinde ve omuzlarda kristal kümeleri
  const ice: THREE.BufferGeometry[] = [];
  const cluster = (x: number, y: number, z: number, n: number, size: number, up: THREE.Vector3, into: THREE.BufferGeometry[]) => {
    for (let k = 0; k < n; k++) into.push(shard(x + (rng() - 0.5) * size * 0.7, y, z + (rng() - 0.5) * size * 0.7, size * (0.5 + rng() * 0.8), size * 0.13, v(up.x + (rng() - 0.5) * 1.1, up.y, up.z + (rng() - 0.5) * 1.1)));
  };
  for (let i = 0; i < 13; i++) cluster((i % 2 ? 1 : -1) * 4, spineY(118 - i * 19) + 3, 118 - i * 19, 4, 11, v(i % 2 ? 0.5 : -0.5, 1, -0.2), ice);
  for (const L of LIMBS) for (const s of [-1, 1]) cluster(s * L.s.x, L.s.y + 5, L.s.z, 6, 14, v(s * 0.5, 1, 0), ice);
  cluster(0, H.y - 10, H.z, 5, 8, v(0, -1, 0), ice);

  // ---- boyun ve minik kafa
  const neck: THREE.BufferGeometry[] = [];
  vertebrae(NECK, 12, (u) => lerp(5, 2.2, u), (u) => lerp(9, 2.5, u), 3, neck);
  const skull = [ball(0, 1.5, -0.6, 4.1, 4.5, 4.9, 1, 22, 16), ball(0, -1.4, 3, 2.9, 2.6, 2.6, 1), ball(0, 1.9, 3.1, 3.3, 0.9, 1.5, 0.97)];
  const sockets: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    skull.push(ball(s * 2.6, -0.7, 2.6, 1.3, 0.8, 1.5, 0.98), bone([v(s * 1.2, 5, 1.6), v(s * 2.6, 8.6, 0.6), v(s * 2.2, 12.6, -2.4)], taper(0.8, 0.08), 7, 7, 0.9));
    sockets.push(ball(s * 1.55, 0.55, 3.75, 1.15, 1.05, 0.95, 0.04));
  }
  sockets.push(ball(0, -1.3, 5.35, 0.5, 0.95, 0.4, 0.05));
  for (let t = 0; t < 8; t++) skull.push(ball((t - 3.5) * 0.52, -3.5, 4.9 - Math.abs(t - 3.5) * 0.22, 0.24, 0.62, 0.22, 1.08, 6, 5));
  const jaw = [bone([v(-3, 1.2, -0.6), v(-2.5, -1.6, 1.6), v(0, -2.2, 4.4), v(2.5, -1.6, 1.6), v(3, 1.2, -0.6)], () => 0.72, 16, 7, 0.96)];
  for (let t = 0; t < 7; t++) jaw.push(ball((t - 3) * 0.55, -1.15, 4.4 - Math.abs(t - 3) * 0.32, 0.22, 0.55, 0.2, 1.05, 6, 5));
  const crown: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    crown.push(shard(Math.sin(a) * 3.3, 4.4, -0.8 + Math.cos(a) * 3.7, 3.2 + (i % 3) * 1.7, 0.55, v(Math.sin(a) * 0.55, 1, Math.cos(a) * 0.55 - 0.2)));
  }
  // Saç: tepeden ve enseden çıkıp yere doğru sarkan uzun, dalgalı tutamlar (sol, sağ, arka).
  const hair: THREE.BufferGeometry[][] = [[], [], []];
  for (let i = 0; i < 46; i++) {
    const a = 0.75 + (i / 45) * (Math.PI * 2 - 1.5); // yüzün önü açık kalır
    const x = Math.sin(a);
    const z = Math.cos(a);
    const len = 46 + rng() * 34 + Math.max(0, -z) * 14;
    const w = rng() * 6;
    const at = (d: number, y: number) => v(x * d + Math.sin(w + y * 0.11) * (1 + -y * 0.035), y, -0.8 + z * d * 1.05 + Math.cos(w + y * 0.09) * (0.8 + -y * 0.02));
    hair[z < -0.45 ? 2 : x < 0 ? 0 : 1].push(bone([v(x * 1.6, 5.7, -0.8 + z * 1.8), v(x * 4.4, 3.4, -0.8 + z * 5), at(5.4, -8), at(6.4, -len * 0.45), at(7, -len * 0.75), at(6.2, -len)], (u) => 1.15 * (1 - u * u * 0.92) * (0.6 + 0.4 * Math.min(1, u * 9)), 16, 5, 0.75 + rng() * 0.3, 0.45));
  }

  // ---- kuyruk
  const t1: THREE.BufferGeometry[] = [];
  const t2: THREE.BufferGeometry[] = [];
  vertebrae(TAIL, 15, (u) => lerp(5, 3.2, u), (u) => lerp(11, 6, u), 5, t1);
  vertebrae(TAIL2, 20, (u) => lerp(3.2, 0.9, u), (u) => lerp(6, 1.5, u), 2.5, t2);
  const tIce: THREE.BufferGeometry[] = [];
  const end = TAIL2[TAIL2.length - 1];
  for (let i = 0; i < 9; i++) tIce.push(shard(end.x, end.y, end.z + 2, 9 + rng() * 9, 1.1, v((rng() - 0.5) * 1.5, (rng() - 0.3) * 1.4, -1)));

  // ---- kollar
  const limbs: THREE.BufferGeometry[] = [];
  const limbHit: THREE.BufferGeometry[] = [];
  for (const L of LIMBS) {
    const up = L.e.clone().sub(L.s);
    const lo = L.f.clone().sub(L.e);
    limbs.push(merge([bone([v(0, 0, 0), up.clone().multiplyScalar(0.5).add(v(3, 5, 0)), up], knob(5, 0.6, 0.55), 20, 11), ball(up.x, up.y, up.z, 7.6, 7, 7.6, 0.96)]));
    const palm = v(lo.x, lo.y + 5, lo.z);
    const low = [bone([v(0, 0, 0), lo.clone().multiplyScalar(0.5).add(v(4, 0, -2)), palm], knob(4, 0.5, 0.5), 20, 10), bone([v(3, -3, 3), lo.clone().multiplyScalar(0.5).add(v(-3, 0, 5)), palm.clone().add(v(-3, 1, 1))], knob(2.4, 0.5, 0.5), 18, 8, 0.93)];
    for (let k = 0; k < 6; k++) low.push(ball(lo.x + (k % 3) * 4 - 4, lo.y + 3.6, lo.z + (k < 3 ? 1 : 6), 3, 2.6, 3, 0.92, 9, 7));
    // Yere yayılan uzun parmaklar: üç boğum, ucunda sivri tırnak kemiği.
    for (let f = 0; f < 5; f++) {
      const a = (f - 2) * 0.36 + 0.12;
      const l = f === 0 ? 20 : 27 - Math.abs(f - 2.5) * 2;
      const d = v(Math.sin(a), 0, Math.cos(a));
      const p = (q: number, y: number) => v(lo.x + d.x * (5 + l * q), lo.y + y, lo.z + 5 + d.z * l * q);
      low.push(bone([p(0, 3.6), p(0.22, 6.2), p(0.42, 4.6)], knob(1.5, 0.4, 0.4), 7, 7), bone([p(0.42, 4.6), p(0.58, 5), p(0.74, 2.4)], knob(1.2, 0.4, 0.4), 6, 7, 0.97), bone([p(0.74, 2.4), p(0.88, 2), p(1.02, 0.1)], taper(1.1, 0.15), 6, 6, 0.9));
    }
    limbs.push(merge(low));
    limbHit.push(bone([v(0, 0, 0), up], () => 6, 1, 6), bone([v(0, 0, 0), lo], () => 5.4, 1, 6));
  }

  const frameHit = [bone(ridge, () => 7.5, 16, 6), ...ribHit.map(merge), ...pillars.map((p) => bone(p, () => 2.2, 6, 5))];
  const slab = new THREE.BoxGeometry(D.w * 2, 3.4, D.z * 2).translate(0, D.y - 1.7, 0);
  frameHit.push(slab);
  cache = {
    frame: [merge(spine), merge(ribs), merge(deck)],
    frameIce: merge(ice),
    frameHit,
    neck: merge(neck),
    neckHit: bone(NECK, () => 4.4, 8, 6),
    skull: merge(skull),
    sockets: merge(sockets),
    jaw: merge(jaw),
    crown: merge(crown),
    hair: hair.map(merge),
    tail: [merge(t1), merge(t2)],
    tailIce: merge(tIce),
    tailHit: [bone(TAIL, () => 4.6, 6, 6), bone(TAIL2, () => 2.8, 7, 5)],
    limbs,
    limbHit,
  };
  return cache;
}

const tmp = new THREE.Vector3();

export interface LongPose {
  /** Yürüyüş evresi (radyan) ve yürüyor mu. */
  phase: number;
  walk: boolean;
  /** Yere çökmüş (bacakları kesik) mi. */
  down: boolean;
  /** Avının yönü: gövdeye göre açı. */
  look: number;
  mad: boolean;
}

/** Koruyucu Dev'in sahnedeki gövdesi ve duruşu. */
export class LongBones {
  /** Ölçüsü metre olan grup; `drop` kadar alçalır (çökünce, ölünce). */
  readonly rig = new THREE.Group();
  readonly heart: THREE.Group;
  /** Gövdenin alçalması (m, LONG.h ölçeğinde). */
  drop = 0;
  private readonly root: THREE.Group;
  private readonly neck = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly jaw = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly tail2 = new THREE.Group();
  private readonly hair: THREE.Group[] = [];
  private readonly limbs: { up: THREE.Group; low: THREE.Group; ph: number }[] = [];
  private readonly own: THREE.Material[] = [];
  private t = Math.random() * 10;
  private walkW = 0;
  private downW = 0;
  private hurtT = 0;

  constructor(body: Humanoid, bones: THREE.Material, strands: THREE.Material, nape: THREE.Material) {
    const P = parts();
    const G = this.rig;
    this.root = body.root;
    G.scale.setScalar(1 / LONG.h);
    body.root.add(G);
    const ice = new THREE.MeshStandardMaterial({ color: ICE, emissive: 0x2c88b4, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0, flatShading: true });
    const glow = new THREE.MeshBasicMaterial({ color: 0xbff2ff });
    const halo = new THREE.MeshBasicMaterial({ color: 0x4fc8ff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
    this.own.push(ice, glow, halo);
    const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.raycast = () => {}; // kanca sade vuruş yüzeylerine tutunur
      parent.add(m);
      return m;
    };
    const hit = (parent: THREE.Object3D, geo: THREE.BufferGeometry) => {
      const m = new THREE.Mesh(geo, glow);
      m.visible = false;
      parent.add(m);
    };
    for (const g of P.frame) mesh(G, g, bones);
    mesh(G, P.frameIce, ice, false);
    for (const g of P.frameHit) hit(G, g);

    this.neck.position.copy(NECK_AT);
    G.add(this.neck);
    mesh(this.neck, P.neck, bones);
    hit(this.neck, P.neckHit);
    this.head.position.copy(NECK[NECK.length - 1]).add(tmp.set(0, -1.5, 4));
    this.neck.add(this.head);
    mesh(this.head, P.skull, bones);
    mesh(this.head, P.sockets, bones, false);
    mesh(this.head, P.crown, ice, false);
    hit(this.head, new THREE.SphereGeometry(5, 8, 6));
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(EYE, glow);
      e.position.set(s * 1.5, 0.55, 4.5);
      e.raycast = () => {};
      this.head.add(e);
    }
    this.jaw.position.set(0, -2.4, 0.4);
    this.head.add(this.jaw);
    mesh(this.jaw, P.jaw, bones);
    P.hair.forEach((g) => {
      const h = new THREE.Group();
      this.head.add(h);
      mesh(h, g, strands);
      this.hair.push(h);
    });
    // Ense: minik kafanın hemen arkasında, boynun üstünde kızıl bir leke.
    const patch = mesh(this.neck, NAPE, nape, false);
    patch.position.set(0, -6.4, 64.5);
    patch.rotation.x = 0.65;

    this.tail.position.copy(TAIL_AT);
    G.add(this.tail);
    mesh(this.tail, P.tail[0], bones);
    hit(this.tail, P.tailHit[0]);
    this.tail2.position.copy(TAIL[TAIL.length - 1]);
    this.tail.add(this.tail2);
    mesh(this.tail2, P.tail[1], bones);
    mesh(this.tail2, P.tailIce, ice, false);
    hit(this.tail2, P.tailHit[1]);

    const feet: THREE.Object3D[] = [];
    LIMBS.forEach((L, i) => {
      for (const s of [-1, 1]) {
        const side = new THREE.Group();
        side.scale.x = s;
        side.position.set(s * L.s.x, L.s.y, L.s.z);
        G.add(side);
        const up = new THREE.Group();
        side.add(up);
        mesh(up, P.limbs[i * 2], bones);
        hit(up, P.limbHit[i * 2]);
        const low = new THREE.Group();
        low.position.copy(L.e).sub(L.s);
        up.add(low);
        mesh(low, P.limbs[i * 2 + 1], bones);
        hit(low, P.limbHit[i * 2 + 1]);
        const foot = new THREE.Object3D();
        foot.position.copy(L.f).sub(L.e);
        low.add(foot);
        feet.push(foot);
        // Çapraz yürüyüş: sol ön ile sağ arka birlikte basar.
        this.limbs.push({ up, low, ph: (i === 0) === (s < 0) ? 0 : Math.PI });
      }
    });

    const H = LONG.heart;
    this.heart = new THREE.Group();
    this.heart.position.set(0, H.y, H.z);
    mesh(this.heart, HEART, ice, false);
    mesh(this.heart, HEART_IN, glow, false);
    mesh(this.heart, HALO, halo, false);
    hit(this.heart, HEART);
    G.add(this.heart);

    // Oyunun geri kalanının aradığı eklemler bu gövdedeki yerlerine taşınır.
    this.head.add(body.head, body.eyes, body.eyeWound);
    body.eyes.position.set(0, 0.6, 4.6);
    body.eyeWound.position.copy(body.eyes.position);
    body.nape = patch;
    body.footL = feet[0];
    body.footR = feet[1];
    body.handL = feet[0];
    body.handR = feet[1];
  }

  /** Kalbe kılıç değdi: bir an parlar. */
  hurt() {
    this.hurtT = 0.5;
  }

  pose(dt: number, o: LongPose) {
    this.t += dt;
    const k = 1 - Math.exp(-dt * 3);
    this.walkW = lerp(this.walkW, o.walk ? 1 : 0, k);
    this.downW = lerp(this.downW, o.down ? 1 : 0, 1 - Math.exp(-dt * 2.4));
    this.hurtT = Math.max(0, this.hurtT - dt);
    const d = this.downW;
    this.rig.position.y = (this.drop - 20 * d) / LONG.h;
    for (const l of this.limbs) {
      const p = o.phase + l.ph;
      l.up.rotation.x = -Math.sin(p) * 0.23 * this.walkW;
      l.up.rotation.z = 0.36 * d;
      l.low.rotation.x = Math.max(0, Math.cos(p)) * 0.26 * this.walkW;
    }
    const t = this.t;
    this.neck.rotation.y = lerp(this.neck.rotation.y, Math.max(-0.45, Math.min(0.45, o.look * 0.5)), k * 0.5);
    this.neck.rotation.x = Math.sin(t * 0.5) * 0.035 + 0.42 * d;
    this.head.rotation.y = lerp(this.head.rotation.y, Math.max(-0.5, Math.min(0.5, o.look * 0.5)), k);
    this.head.rotation.x = 0.35 + Math.sin(t * 0.8) * 0.05 - 0.2 * d;
    this.jaw.rotation.x = lerp(this.jaw.rotation.x, o.mad ? 0.55 : 0.08 + 0.05 * Math.sin(t * 1.1), k * 2);
    this.hair.forEach((h, i) => {
      // Saç boynun hareketini geriden izler: hep yere doğru sarkar.
      h.rotation.x = -(this.head.rotation.x + this.neck.rotation.x) + Math.sin(t * 0.75 + i * 1.9) * 0.06 + 0.05 * this.walkW;
      h.rotation.z = Math.sin(t * 0.55 + i * 2.3) * 0.05;
    });
    this.tail.rotation.y = Math.sin(t * 0.38) * 0.09;
    this.tail2.rotation.y = Math.sin(t * 0.38 - 1.1) * 0.2;
    this.tail2.rotation.x = Math.sin(t * 0.3) * 0.05;
    // Buz Yürek: iki vuruşlu nabız; yaralanınca hızla parlayıp büyür.
    const beat = (t * 0.9) % 1;
    const pulse = Math.exp(-(((beat - 0.12) / 0.07) ** 2)) + 0.6 * Math.exp(-(((beat - 0.34) / 0.08) ** 2));
    this.heart.scale.setScalar(1 + 0.09 * pulse + this.hurtT * 0.5);
    this.heart.rotation.y = t * 0.25;
  }

  /** Dünyadaki noktayı gövdenin metre ölçülü yerel eksenine çevirir. */
  toLocal(at: THREE.Vector3, out: THREE.Vector3) {
    const r = this.root;
    const s = LONG.h / r.scale.x;
    const dx = at.x - r.position.x;
    const dz = at.z - r.position.z;
    const c = Math.cos(r.rotation.y);
    const n = Math.sin(r.rotation.y);
    return out.set((dx * c - dz * n) * s, (at.y - r.position.y) * s - this.rig.position.y * LONG.h, (dx * n + dz * c) * s);
  }

  /** Güvertenin dünyadaki yüksekliği. */
  floorY() {
    return this.root.position.y + (LONG.deck.y / LONG.h + this.rig.position.y) * this.root.scale.x;
  }

  /** (x, z) güvertenin üstündeyse yüksekliği, değilse null. */
  floorAt(x: number, z: number) {
    this.toLocal(tmp.set(x, 0, z), tmp);
    return onDeck(tmp.x, tmp.z) ? this.floorY() : null;
  }

  /** Güvertedekini kenardan aşağı taşırmaz (`m`: kenar payı, m). */
  hold(at: THREE.Vector3, m: number) {
    this.toLocal(at, tmp);
    const w = LONG.deck.w - m;
    const l = LONG.deck.z - m;
    const x = Math.max(-w, Math.min(w, tmp.x));
    const z = Math.max(-l, Math.min(l, tmp.z));
    if (x === tmp.x && z === tmp.z) return;
    this.toWorld(tmp.set(x, 0, z), tmp);
    at.x = tmp.x;
    at.z = tmp.z;
  }

  /** Yerel nokta (m) → dünya. */
  toWorld(l: THREE.Vector3, out: THREE.Vector3) {
    const r = this.root;
    const s = r.scale.x / LONG.h;
    const c = Math.cos(r.rotation.y);
    const n = Math.sin(r.rotation.y);
    const { x, y, z } = l;
    return out.set(r.position.x + (x * c + z * n) * s, r.position.y + y * s + this.rig.position.y * r.scale.x, r.position.z + (z * c - x * n) * s);
  }

  /** Nokta gövdenin içinde ya da kemiklerinin hizasında mı. */
  contains(at: THREE.Vector3) {
    this.toLocal(at, tmp);
    return insideBones(tmp.x, tmp.y, tmp.z);
  }

  dispose() {
    for (const m of this.own) m.dispose();
  }
}

const EYE = new THREE.SphereGeometry(0.42, 10, 8);
const NAPE = tint(new THREE.SphereGeometry(1, 16, 10).scale(3.2, 1.3, 4.2), 1, 0);
const HEART = new THREE.IcosahedronGeometry(LONG.heart.r, 1);
const HEART_IN = new THREE.IcosahedronGeometry(LONG.heart.r * 0.62, 2);
const HALO = new THREE.SphereGeometry(LONG.heart.r * 2, 20, 14);

/**
 * Koruyucu Dev'i kurar. Kol, bacak ve gövde eklemleri boş gruplardır: oyunun geri kalanı onları insansı bir dev gibi kullanır,
 * görünen kemikleri `LongBones` oynatır.
 */
export function buildLongBones(height: number): { body: Humanoid; long: LongBones } {
  const rig = new Rig(64); // dokunun sıklığı: uzaktan desen gibi tekrarlamasın, yakından da bulanık durmasın
  const bones = rig.surf(BONE, 0.62, { bump: 0.0035 });
  const strands = rig.surf(0xdfe8ee, 0.55, { bump: 0.002 });
  const nape = rig.surf(0xc2372f, 0.35);
  const g = () => new THREE.Group();
  const root = g();
  root.scale.setScalar(height);
  const body: Humanoid = {
    root, tilt: g(), chest: g(), torso: g(), head: g(), jaw: g(), jawRest: 0,
    armL: g(), armR: g(), foreL: g(), foreR: g(), legL: g(), legR: g(), shinL: g(), shinR: g(), ankleL: g(), ankleR: g(),
    nape: g(), eyes: g(), eyeWound: g(), footL: g(), footR: g(), handL: g(), handR: g(),
    brows: [], mood: 0, wings: [], hairTail: null, hair: g(), mats: rig.mats, skeletons: [], skinMat: bones, armMat: nape, height,
  };
  body.eyeWound.visible = false;
  return { body, long: new LongBones(body, bones, strands, nape) };
}
