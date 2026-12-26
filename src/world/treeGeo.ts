import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/rng';
import { ATLAS } from '../core/foliage';

/**
 * Ağaç geometrileri: yivli gövde, iç gölge kütlesi ve saydam dal/yaprak kartları. Birim ağaçta kurulur
 * (gövde yarıçapı 1, boy 1); örnek ölçeği (r, h, r) olduğundan kartlar metre cinsinden düşünülüp geri ölçeklenir.
 * `far`: uzaktaki bölgeler için az kartlı, aynı biçimde görünen sürüm.
 */
class Soup {
  readonly pos: number[] = [];
  readonly nrm: number[] = [];
  readonly uv: number[] = [];
  readonly col: number[] = [];

  /** Üçgen dizisi: köşeler, normaller, dokular ve renk çarpanı. */
  tri(p: THREE.Vector3[], n: THREE.Vector3[], uv: [number, number][], c: THREE.Color[]) {
    for (let i = 0; i < 3; i++) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.nrm.push(n[i].x, n[i].y, n[i].z);
      this.uv.push(uv[i][0], uv[i][1]);
      this.col.push(c[i].r, c[i].g, c[i].b);
    }
  }

  quad(p: THREE.Vector3[], n: THREE.Vector3[], uv: [number, number][], c: THREE.Color[]) {
    this.tri([p[0], p[1], p[2]], [n[0], n[1], n[2]], [uv[0], uv[1], uv[2]], [c[0], c[1], c[2]]);
    this.tri([p[0], p[2], p[3]], [n[0], n[2], n[3]], [uv[0], uv[2], uv[3]], [c[0], c[2], c[3]]);
  }

  /** Metre uzayından birim ağaca indirger ve geometriyi kurar. */
  build(sx: number, sy: number) {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(this.pos);
    const nrm = new Float32Array(this.nrm);
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.length; i += 3) {
      pos[i] /= sx;
      pos[i + 1] /= sy;
      pos[i + 2] /= sx;
      v.set(nrm[i] * sx, nrm[i + 1] * sy, nrm[i + 2] * sx).normalize();
      nrm.set([v.x, v.y, v.z], i);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Yivli, dibinde köklere açılan gövde. `rAt(v)` yüksekliğe (0..1) göre yarıçap. */
function trunk(s: Soup, height: number, sides: number, rows: number, rAt: (v: number) => number, wobble: number, vTile: number, tint: [THREE.Color, THREE.Color], y0 = 0) {
  const B = ATLAS.bark;
  const ring = (r: number) => {
    const v = r / rows;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= sides; i++) {
      const a = ((i % sides) / sides) * Math.PI * 2;
      const lobes = 1 + wobble * (Math.sin(a * 3 + 0.7) * 0.6 + Math.sin(a * 5 + v * 2.2) * 0.4) * (1 - v * 0.6);
      const rad = rAt(v) * lobes;
      pts.push(V(Math.cos(a) * rad, y0 + v * height, Math.sin(a) * rad));
    }
    return pts;
  };
  const per = Math.max(2, Math.round(sides / 3));
  let lo = ring(0);
  for (let r = 0; r < rows; r++) {
    const hi = ring(r + 1);
    const c0 = tint[0].clone().lerp(tint[1], r / rows);
    const c1 = tint[0].clone().lerp(tint[1], (r + 1) / rows);
    for (let i = 0; i < sides; i++) {
      const n = (k: number) => {
        const a = ((k % sides) / sides) * Math.PI * 2;
        return V(Math.cos(a), 0.05, Math.sin(a));
      };
      const u0 = B.u0 + ((i % per) / per) * (B.u1 - B.u0);
      const u1 = B.u0 + (((i % per) + 1) / per) * (B.u1 - B.u0);
      const v0 = (r / rows) * height * vTile;
      const v1 = ((r + 1) / rows) * height * vTile;
      s.quad([lo[i], hi[i], hi[i + 1], lo[i + 1]], [n(i), n(i), n(i + 1), n(i + 1)], [[u0, v0], [u0, v1], [u1, v1], [u1, v0]], [c0, c1, c1, c0]);
    }
    lo = hi;
  }
}

/** Saydam kart: `o` merkez, `ax`/`ay` yarım kenar vektörleri. */
function card(s: Soup, o: THREE.Vector3, ax: THREE.Vector3, ay: THREE.Vector3, r: { u0: number; u1: number; v0: number; v1: number }, nAt: (p: THREE.Vector3) => THREE.Vector3, cAt: (p: THREE.Vector3) => THREE.Color) {
  const p = [
    o.clone().sub(ax).sub(ay),
    o.clone().sub(ax).add(ay),
    o.clone().add(ax).add(ay),
    o.clone().add(ax).sub(ay),
  ];
  s.quad(p, p.map(nAt), [[r.u0, r.v0], [r.u0, r.v1], [r.u1, r.v1], [r.u1, r.v0]], p.map(cAt));
}

/** Kapalı iç kütle: kartların arasından gökyüzü görünmesin diye koyu bir çekirdek. */
function core(s: Soup, geo: THREE.BufferGeometry, tint: THREE.Color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const u = (ATLAS.bark.u0 + ATLAS.bark.u1) / 2;
  for (let i = 0; i < p.count; i += 3) {
    const pts = [0, 1, 2].map((k) => V(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    const ns = [0, 1, 2].map((k) => V(n.getX(i + k), n.getY(i + k), n.getZ(i + k)));
    s.tri(pts, ns, pts.map((q) => [u + Math.sin(q.x) * 0.06, q.y * 0.2] as [number, number]), [tint, tint, tint]);
  }
}

const BARK_LO = new THREE.Color(0xa8927e);
const BARK_HI = new THREE.Color(0xf2decb);

/** Çam: gövdeye kat kat dizilmiş, uçları sarkan iğne yapraklı dallar. Ölçü 1,55 m gövde × 38 m boy üzerinden. */
export function pineGeo(far: boolean) {
  const s = new Soup();
  const R = 1.55;
  const H = 38;
  const rng = mulberry32(far ? 611 : 610);
  trunk(s, H * 0.94, far ? 5 : 9, far ? 2 : 6, (v) => R * (v < 0.04 ? 1.45 - v * 11 : 1 - v * 0.86), 0.12, 0.16, [BARK_LO, BARK_HI]);
  const cone = new THREE.ConeGeometry(R * (far ? 2.3 : 1.7), H * 0.6, far ? 5 : 8, 1);
  cone.translate(0, H * 0.3 + H * 0.35, 0);
  core(s, cone, new THREE.Color(0x6f8a50));
  const tiers = far ? 7 : 16;
  const crown = V(0, H * 0.5, 0);
  const lit = new THREE.Color(0xb9c79a);
  const dark = new THREE.Color(0x66795a);
  for (let t = 0; t < tiers; t++) {
    const k = t / (tiers - 1);
    const y = H * (0.27 + 0.7 * k);
    const len = R * 5.6 * Math.pow(1 - k, 0.82) + 0.9;
    const n = far ? 4 : Math.round(7 - k * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 1.9 + rng() * 0.5;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const side = V(-Math.sin(a), 0, Math.cos(a));
      const l = len * (0.82 + rng() * 0.34);
      const w = l * (far ? 0.62 : 0.44);
      const r = ATLAS.pine[i % 2];
      // Dal iki parçadır: önce hafif yukarı, sonra kendi ağırlığıyla aşağı.
      const mid = V(0, y + l * 0.05, 0).addScaledVector(out, l * 0.5);
      const end = V(0, y - l * (0.2 - k * 0.12), 0).addScaledVector(out, l);
      const from = V(0, y, 0);
      const pts = [from, mid, end];
      const nAt = (p: THREE.Vector3, up: number) => p.clone().sub(crown).setY((p.y - crown.y) * 0.3).normalize().multiplyScalar(0.9).add(V(0, up, 0)).normalize();
      const cAt = (d: number) => dark.clone().lerp(lit, Math.min(1, d * (0.55 + 0.5 * k) + 0.08));
      const segs = far ? 1 : 2;
      for (let q = 0; q < segs; q++) {
        const p0 = far ? from : pts[q];
        const p1 = far ? end : pts[q + 1];
        const d0 = far ? 0 : q * 0.5;
        const d1 = far ? 1 : (q + 1) * 0.5;
        const c0 = cAt(d0);
        const c1 = cAt(d1);
        const sag = -w * 0.18;
        const A = p0.clone().addScaledVector(side, -w).setY(p0.y + sag);
        const B = p1.clone().addScaledVector(side, -w).setY(p1.y + sag);
        const C = p1.clone().addScaledVector(side, w).setY(p1.y + sag);
        const D = p0.clone().addScaledVector(side, w).setY(p0.y + sag);
        const u0 = r.u0 + (r.u1 - r.u0) * d0;
        const u1 = r.u0 + (r.u1 - r.u0) * d1;
        const vm = (r.v0 + r.v1) / 2;
        // Orta damardan iki yana kırılır: dal düz bir levha gibi durmaz.
        s.quad([A, B, p1, p0], [nAt(A, 0.7), nAt(B, 0.7), nAt(p1, 1), nAt(p0, 1)], [[u0, r.v0], [u1, r.v0], [u1, vm], [u0, vm]], [c0, c1, c1, c0]);
        s.quad([p0, p1, C, D], [nAt(p0, 1), nAt(p1, 1), nAt(C, 0.7), nAt(D, 0.7)], [[u0, vm], [u1, vm], [u1, r.v1], [u0, r.v1]], [c0, c1, c1, c0]);
      }
    }
  }
  // Tepe sürgünü: birbirini kesen iki dik kart.
  for (let i = 0; i < 2; i++) {
    const a = i * 1.57;
    const r = ATLAS.pine[i];
    const side = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(1.15);
    const y0 = H * 0.9;
    const y1 = H * 1.0;
    const p = [V(0, y0, 0).sub(side), V(0, y1, 0).sub(side), V(0, y1, 0).add(side), V(0, y0, 0).add(side)];
    const up = p.map(() => V(0.2, 1, 0.2).normalize());
    s.quad(p, up, [[r.u0, r.v0], [r.u1, r.v0], [r.u1, r.v1], [r.u0, r.v1]], p.map(() => lit));
  }
  return s.build(R, H);
}

/** Yaprak kütlesi: elipsoit çekirdek ve yüzeyine dağılmış yaprak kartları. */
function blob(s: Soup, rng: () => number, c: THREE.Vector3, rx: number, ry: number, n: number, size: number, crown: THREE.Vector3, dark: THREE.Color, lit: THREE.Color, y0: number, y1: number, coreK: number) {
  const ico = new THREE.IcosahedronGeometry(1, coreK > 0.85 ? 1 : 0);
  ico.scale(rx * coreK, ry * coreK, rx * coreK);
  ico.translate(c.x, c.y, c.z);
  core(s, ico, dark.clone().multiplyScalar(0.85));
  const nAt = (p: THREE.Vector3) => {
    const a = V((p.x - c.x) / rx, (p.y - c.y) / ry, (p.z - c.z) / rx).normalize();
    return a.multiplyScalar(0.7).add(p.clone().sub(crown).normalize().multiplyScalar(0.3)).normalize();
  };
  const cAt = (p: THREE.Vector3) => {
    const up = Math.min(1, Math.max(0, (p.y - y0) / (y1 - y0)));
    const inner = Math.min(1, V((p.x - c.x) / rx, (p.y - c.y) / ry, (p.z - c.z) / rx).length());
    return dark.clone().lerp(lit, Math.min(1, up * 0.75 + inner * 0.3 - 0.05));
  };
  for (let i = 0; i < n; i++) {
    // Altın açıyla eşit dağılım.
    const y = 1 - ((i + 0.5) / n) * 1.86;
    const rr = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.39996 + rng() * 0.5;
    const dir = V(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const o = V(c.x + dir.x * rx * 0.8, c.y + dir.y * ry * 0.8, c.z + dir.z * rx * 0.8);
    // Kart, yüzeye kabaca paralel ama gelişigüzel eğik: kenarlar tüylü görünür.
    const face = dir.clone().add(V(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(1.5)).normalize();
    const ax = V(0, 1, 0).cross(face);
    if (ax.lengthSq() < 0.01) ax.set(1, 0, 0);
    ax.normalize().applyAxisAngle(face, rng() * 6.28);
    const ay = face.clone().cross(ax);
    const k = size * (0.8 + rng() * 0.45);
    card(s, o, ax.multiplyScalar(k), ay.multiplyScalar(k), ATLAS.leaf[i % 2], nAt, cAt);
  }
}

/** Geniş yapraklı ağaç. Ölçü 1,55 m gövde × 31 m boy üzerinden. */
export function leafyGeo(far: boolean) {
  const s = new Soup();
  const R = 1.55;
  const H = 31;
  const rng = mulberry32(720);
  trunk(s, H * 0.7, far ? 5 : 9, far ? 2 : 6, (v) => R * (v < 0.05 ? 1.5 - v * 10 : 1 - v * 0.72), 0.14, 0.16, [BARK_LO, BARK_HI]);
  const crown = V(0, H * 0.68, 0);
  const dark = new THREE.Color(0x71824e);
  const lit = new THREE.Color(0xdadfa4);
  // Tacın kütleleri (metre): merkez, yatay ve dikey yarıçap.
  const blobs: [number, number, number, number, number][] = [
    [0, 23.4, 0, 6.6, 6.2],
    [4.3, 19.6, 1.8, 4.9, 4.6],
    [-4.0, 20.4, -2.0, 5.2, 4.9],
    [1.1, 19.2, -4.3, 4.8, 4.4],
    [-1.6, 26.2, 2.3, 4.8, 4.5],
    [-2.6, 18.6, 4.0, 4.4, 4.0],
  ];
  for (const [x, y, z, rx, ry] of blobs) blob(s, rng, V(x, y, z), rx, ry, far ? 6 : 20, far ? rx * 0.72 : rx * 0.46, crown, dark, lit, H * 0.48, H * 0.98, 0.66);
  if (!far) {
    // Taca giren ana dallar.
    for (const [x, y, z] of blobs.slice(1)) limb(s, V(0, H * 0.42, 0), V(x, y - 1, z), 0.55, 0.16);
  }
  return s.build(R, H);
}

/** İki nokta arasında incelen dal. */
function limb(s: Soup, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, sides = 5) {
  const d = b.clone().sub(a);
  const len = d.length();
  d.normalize();
  const x = Math.abs(d.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0).cross(d).normalize();
  const z = d.clone().cross(x);
  const B = ATLAS.bark;
  for (let i = 0; i < sides; i++) {
    const n = (k: number) => {
      const t = (k / sides) * Math.PI * 2;
      return x.clone().multiplyScalar(Math.cos(t)).addScaledVector(z, Math.sin(t));
    };
    const n0 = n(i);
    const n1 = n(i + 1);
    const u0 = B.u0 + (i / sides) * (B.u1 - B.u0);
    const u1 = B.u0 + ((i + 1) / sides) * (B.u1 - B.u0);
    s.quad(
      [a.clone().addScaledVector(n0, ra), b.clone().addScaledVector(n0, rb), b.clone().addScaledVector(n1, rb), a.clone().addScaledVector(n1, ra)],
      [n0, n0, n1, n1],
      [[u0, 0], [u0, len * 0.16], [u1, len * 0.16], [u1, 0]],
      [BARK_LO, BARK_HI, BARK_HI, BARK_LO],
    );
  }
}

export interface GiantShape {
  trunk: number;
  branches: { y: number; a: number; len: number; up: number; blob: number }[];
  crown: [number, number, number, number, number][];
  blobRy: number;
}

/** Dev ağaç: üstünde durulan dal ve yaprak kümeleri `shape` ölçülerine birebir uyar. Ölçü 110 m boy üzerinden. */
export function giantGeo(shape: GiantShape, far: boolean) {
  const s = new Soup();
  const H = 110;
  const T = shape.trunk * H;
  const rng = mulberry32(830);
  trunk(s, H * 0.92, far ? 7 : 15, far ? 3 : 12, (v) => T * (v < 0.06 ? 1.75 - v * 12.5 : 1 - (v - 0.06) * 0.55), 0.16, 0.05, [BARK_LO, BARK_HI]);
  if (!far) {
    // Kök payandaları: gövdeden toprağa yayılan kalın kökler.
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + 0.3;
      const out = V(Math.cos(a), 0, Math.sin(a));
      limb(s, V(0, 7.5, 0).addScaledVector(out, T * 0.75), V(0, -1, 0).addScaledVector(out, T * 2.5), 2.1, 0.7, 6);
    }
  }
  const crown = V(0, H * 0.7, 0);
  const dark = new THREE.Color(0x66794e);
  const lit = new THREE.Color(0xc6d29a);
  for (const b of shape.branches) {
    const dir = V(Math.cos(b.a) * Math.sin(b.up), Math.cos(b.up), -Math.sin(b.a) * Math.sin(b.up));
    const from = V(0, b.y * H, 0);
    const tip = from.clone().addScaledVector(dir, b.len * H);
    limb(s, from, tip, 0.013 * H, 0.005 * H, far ? 4 : 7);
    const c = tip.clone().setY(tip.y + 0.01 * H);
    const rx = b.blob * H;
    const ry = shape.blobRy * H;
    blob(s, rng, c, rx, ry, far ? 6 : 22, far ? rx * 0.62 : rx * 0.36, crown, dark, lit, c.y - ry, c.y + ry, 0.9);
  }
  for (const [x, y, z, rad, ry] of shape.crown) blob(s, rng, V(x * H, y * H, z * H), rad * H, ry * H, far ? 6 : 24, rad * H * (far ? 0.62 : 0.36), crown, dark, lit, (y - ry) * H, (y + ry) * H, 0.9);
  return s.build(H, H);
}

/** Çalı: yere oturan küçük yaprak kütlesi (yarıçap 1). */
export function bushGeo() {
  const s = new Soup();
  const rng = mulberry32(905);
  blob(s, rng, V(0, 0, 0), 0.95, 0.85, 16, 0.55, V(0, -0.6, 0), new THREE.Color(0x4a6432), new THREE.Color(0xc4d486), -0.6, 1, 0.6);
  return s.build(1, 1);
}

/** Kaya: gürültüyle yontulmuş, üstü yosunlu taş (yarıçap 1). */
export function rockGeo() {
  // Köşeler paylaşılır: yüzeyi kırık camdan değil, yıpranmış taştan görünür.
  const raw = new THREE.IcosahedronGeometry(1, 4);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const g = mergeVertices(raw, 1e-4);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const planes = Array.from({ length: 9 }, (_, i) => {
    const y = 1 - ((i + 0.5) / 9) * 2;
    const r = Math.sqrt(1 - y * y);
    return V(Math.cos(i * 2.4) * r, y, Math.sin(i * 2.4) * r);
  });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    // Düzlemlerle kesilmiş gibi kırık yüzler, üstüne ince pürüz.
    let k = 1.05;
    for (const [j, n] of planes.entries()) k = Math.min(k, (0.72 + (j % 3) * 0.09) / Math.max(0.05, v.dot(n)));
    k += Math.sin(v.x * 9 + v.y * 7) * 0.018 + Math.sin(v.z * 13 - v.y * 11) * 0.014;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const col = new Float32Array(p.count * 3);
  const lo = new THREE.Color(0x968f82);
  const hi = new THREE.Color(0xd2cab8);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, p.getY(i) * 0.4 + 0.5 + n.getY(i) * 0.15)));
    const grain = 0.92 + 0.16 * Math.abs(Math.sin(p.getX(i) * 21 + p.getZ(i) * 17 + p.getY(i) * 13));
    col.set([c.r * grain, c.g * grain, c.b * grain], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

