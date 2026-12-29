import * as THREE from 'three';
import { CFG } from '../data/config';
import { AVENUE, CASTLE, CIVICS, SMITHS, type Civic, type CivicKind, type Smith } from './city';
import { BANNER, HOLE, Kit, SLATE, STONE, STONE_DARK, WOOD, WOOD_DARK, prism, tbox, tcyl } from './kit';
import { DISTRICTS } from './layout';
import type { Landmark } from './landmarks';
import type { Building } from './ruins';

/** Büyük şehrin yapıları: `palace` şato, `smith` demirci, gerisi kamu yapıları (şapelin kendi türü var). */
export type CityKind = 'palace' | 'smith' | Exclude<CivicKind, 'chapel'>;

type Solid = (cx: number, cz: number, w: number, d: number, base: number, top: number, roofH?: number, under?: number) => Building;

const ROYAL = 0x566a88;
const GOLD = 0xd8b04a;
const PALE = 0xdcd5c6;
const GLASS = 0x26313d;
const STEEL = 0xc8d0d8;
const IRON = 0x3a3d42;
const HEDGE = 0x4c6b34;
const CROWN = BANNER[0];
/** Kiremit çatı: doku zaten kiremit rengindedir. */
const TILE_ROOF = 0xe8cfc0;

/** Tabanı `r` olan sivri külah ve ucundaki altın topuz. */
function spire(kit: Kit, x: number, y: number, z: number, r: number, h: number, seg = 10, color = ROYAL) {
  kit.put(color === TILE_ROOF ? 'roof' : 'slate', new THREE.ConeGeometry(r, h, seg), x, y + h / 2, z, color, seg === 4 ? Math.PI / 4 : 0);
  kit.put('cloth', new THREE.SphereGeometry(Math.min(0.7, r * 0.12), 6, 5), x, y + h + 0.2, z, GOLD);
}

/** Direk ve ucunda dalgalanan sancak. */
function pennant(kit: Kit, x: number, y: number, z: number, h: number, w: number, color: number = CROWN) {
  kit.put('wood', tbox(0.24, h, 0.24), x, y + h / 2, z, WOOD_DARK);
  kit.put('cloth', tbox(w, w * 0.55, 0.08), x + w / 2, y + h - w * 0.3, z, color);
}

/** Duvar boyunca mazgal dişleri: (x0, z0) → (x1, z1). */
function crenels(kit: Kit, x0: number, z0: number, x1: number, z1: number, y: number, color: number, size = 1.5, gap = 3.2) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.floor(len / gap));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    kit.put('ashlar', tbox(size, size, size), x0 + (x1 - x0) * t, y + size / 2, z0 + (z1 - z0) * t, color);
  }
}

/** Yuvarlak kule: gövde, taç saçağı, mazgal pencereleri ve sivri külah. */
function roundTower(kit: Kit, solid: Solid, x: number, z: number, r: number, h: number, cap: number, color = STONE, base = 0) {
  kit.put('ashlar', tcyl(r, r * 1.08, h - base, 14, 5), x, base + (h - base) / 2, z, color);
  kit.put('ashlar', tcyl(r * 1.16, r * 1.02, 1.8, 14, 5), x, h - 0.4, z, STONE_DARK);
  for (let y = base + 8; y < h - 4; y += 8) {
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2) + Math.PI / 4;
      kit.put('ashlar', tbox(0.8, 2.4, 0.3), x + Math.sin(a) * r * 1.02, y, z + Math.cos(a) * r * 1.02, HOLE, a);
    }
  }
  spire(kit, x, h + 0.4, z, r * 1.28, cap, 14);
  solid(x, z, r * 1.8, r * 1.8, base, h + 0.4, cap * 0.55).strong = true;
}

/** Duvar yüzünde sıra pencere: `n` tane, yatayda `span` boyunca. `ax`: yüz X ekseni boyunca mı. */
function windows(kit: Kit, cx: number, y: number, cz: number, span: number, n: number, w: number, h: number, ax: boolean, frame = PALE) {
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : -span / 2 + (span * i) / (n - 1);
    const x = cx + (ax ? t : 0);
    const z = cz + (ax ? 0 : t);
    kit.put('ashlar', tbox(ax ? w + 0.7 : 0.24, h + 0.7, ax ? 0.24 : w + 0.7), x, y, z, frame);
    kit.put('cloth', tbox(ax ? w : 0.34, h, ax ? 0.34 : w), x, y, z, GLASS);
    kit.put('ashlar', tbox(ax ? 0.14 : 0.42, h, ax ? 0.42 : 0.14), x, y, z, frame);
  }
}

// ---------------------------------------------------------------- şato
function palace(kit: Kit, solid: Solid) {
  const { x: X, z: Z, half: S } = CASTLE;
  const wall = (cx: number, cz: number, w: number, d: number, base: number, top: number, roofH = 0, under?: number) => (solid(X + cx, Z + cz, w, d, base, top, roofH, under).strong = true);
  const T = 5;
  const WH = 15;
  const GH = 8; // avlu kapısının yarı genişliği
  // Dış avlu suru: dört yöndeki caddeye birer kapı, kapının iki yanında dörtgen kule, köşelerde yuvarlak kule.
  for (let side = 0; side < 4; side++) {
    const ax = side < 2;
    const s = side % 2 ? -1 : 1;
    const seg = S - GH;
    for (const q of [-1, 1]) {
      const m = q * (GH + seg / 2);
      const cx = ax ? m : s * S;
      const cz = ax ? s * S : m;
      kit.put('ashlar', tbox(ax ? seg : T, WH, ax ? T : seg, 5), X + cx, WH / 2 - 0.5, Z + cz, STONE);
      kit.put('ashlar', tbox(ax ? seg : T + 1, 0.8, ax ? T + 1 : seg, 5), X + cx, WH - 1.6, Z + cz, STONE_DARK);
      wall(cx, cz, ax ? seg : T, ax ? T : seg, -1, WH - 0.5);
      const e0 = q * (GH + 6);
      const e1 = q * (S - 8);
      const o = s * (S + T / 2 - 0.75);
      crenels(kit, X + (ax ? e0 : o), Z + (ax ? o : e0), X + (ax ? e1 : o), Z + (ax ? o : e1), WH - 0.5, STONE);
      // Kapı kulesi.
      const gx = ax ? q * (GH + 4) : s * S;
      const gz = ax ? s * S : q * (GH + 4);
      kit.put('ashlar', tbox(8, 23, 8, 5), X + gx, 11, Z + gz, PALE);
      kit.put('ashlar', tbox(9, 1.2, 9, 5), X + gx, 22.4, Z + gz, STONE_DARK);
      spire(kit, X + gx, 23, Z + gz, 6.4, 9, 4);
      wall(gx, gz, 8, 8, -1, 22.8, 5);
      kit.put('cloth', tbox(ax ? 2.6 : 0.12, 9, ax ? 0.12 : 2.6), X + gx + (ax ? 0 : s * 4.1), 13, Z + gz + (ax ? s * 4.1 : 0), CROWN);
      kit.put('cloth', tbox(ax ? 1.1 : 0.2, 1.1, ax ? 0.2 : 1.1), X + gx + (ax ? 0 : s * 4.1), 14.5, Z + gz + (ax ? s * 4.1 : 0), GOLD, 0, ax ? 0 : Math.PI / 4, ax ? Math.PI / 4 : 0);
    }
    // Kemer.
    const kx = ax ? 0 : s * S;
    const kz = ax ? s * S : 0;
    kit.put('ashlar', tbox(ax ? GH * 2 : T, 5, ax ? T : GH * 2, 5), X + kx, WH - 2.5, Z + kz, STONE);
    kit.put('ashlar', tbox(ax ? GH * 2 : T + 0.6, 0.8, ax ? T + 0.6 : GH * 2, 5), X + kx, WH - 5.2, Z + kz, STONE_DARK);
    wall(kx, kz, ax ? GH * 2 : T, ax ? T : GH * 2, WH - 5.4, WH, 0, WH - 5.4);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) roundTower(kit, solid, X + sx * S, Z + sz * S, 7.2, 30, 15);

  // Saray gövdesi: iki yana uzanan ana yapı, dik kiremit çatı.
  const BW = 54;
  const BD = 34;
  const BH = 25;
  const bz = -4;
  kit.put('ashlar', tbox(BW + 6, 2, BD + 6, 5), X, 0.6, Z + bz, STONE_DARK);
  wall(0, bz, BW + 6, BD + 6, -1, 1.6);
  kit.put('ashlar', tbox(BW, BH, BD, 5), X, BH / 2 + 1.5, Z + bz, PALE);
  for (const y of [9.6, 18.4]) kit.put('ashlar', tbox(BW + 0.8, 0.7, BD + 0.8, 5), X, y, Z + bz, STONE_DARK);
  kit.put('slate', prism(BW + 2, BD + 3, 17), X, BH + 1.5, Z + bz, ROYAL);
  wall(0, bz, BW, BD, 0, BH + 1.5, 17);
  for (const s of [-1, 1]) {
    windows(kit, X, 6, Z + bz + s * (BD / 2 + 0.05), 44, 9, 1.6, 4, true);
    windows(kit, X, 14, Z + bz + s * (BD / 2 + 0.05), 44, 9, 1.8, 5, true);
    windows(kit, X, 22.4, Z + bz + s * (BD / 2 + 0.05), 44, 9, 1.4, 3, true);
    windows(kit, X + s * (BW / 2 + 0.05), 6, Z + bz, 22, 5, 1.6, 4, false);
    windows(kit, X + s * (BW / 2 + 0.05), 14, Z + bz, 22, 5, 1.8, 5, false);
    // Çatı pencereleri.
    for (const dx of [-18, -9, 9, 18]) {
      kit.put('ashlar', tbox(2.6, 3.4, 5, 5), X + dx, BH + 4.6, Z + bz + s * (BD / 2 - 4), PALE);
      kit.put('cloth', tbox(1.4, 2, 0.2), X + dx, BH + 4.8, Z + bz + s * (BD / 2 - 1.45), GLASS);
      kit.put('slate', prism(5.4, 3.6, 2.2), X + dx, BH + 6.3, Z + bz + s * (BD / 2 - 4), ROYAL, Math.PI / 2);
    }
  }
  // Gövdenin dört köşesinde ince uzun kuleler; arkadakiler daha yüksek.
  roundTower(kit, solid, X - BW / 2, Z + bz + BD / 2, 5, 38, 15, PALE);
  roundTower(kit, solid, X + BW / 2, Z + bz + BD / 2, 5, 38, 15, PALE);
  roundTower(kit, solid, X - BW / 2, Z + bz - BD / 2, 6, 52, 19, PALE);
  roundTower(kit, solid, X + BW / 2, Z + bz - BD / 2, 6, 47, 19, PALE);

  // Ortadaki büyük kule: sur tepelerini aşar, şehrin her yerinden görünür.
  const TH = 66;
  const tz = bz - 3;
  kit.put('ashlar', tbox(18, TH, 18, 5), X, TH / 2, Z + tz, STONE);
  for (const y of [34, 48]) kit.put('ashlar', tbox(19, 0.9, 19, 5), X, y, Z + tz, STONE_DARK);
  kit.put('ashlar', tbox(21, 2.6, 21, 5), X, TH - 0.6, Z + tz, STONE_DARK);
  for (const [a0, b0, a1, b1] of [[-9.7, -9.7, 9.7, -9.7], [-9.7, 9.7, 9.7, 9.7], [-9.7, -9.7, -9.7, 9.7], [9.7, -9.7, 9.7, 9.7]] as const) crenels(kit, X + a0, Z + tz + b0, X + a1, Z + tz + b1, TH + 0.7, STONE, 1.6, 3.2);
  wall(0, tz, 18, 18, 0, TH + 0.7);
  for (const s of [-1, 1]) {
    for (const y of [40, 54]) {
      windows(kit, X, y, Z + tz + s * 9.05, 8, 2, 2, 6, true);
      windows(kit, X + s * 9.05, y, Z + tz, 8, 2, 2, 6, false);
    }
    kit.put('cloth', tbox(4.4, 20, 0.14), X, 45, Z + tz + s * 9.3, CROWN);
    kit.put('cloth', tbox(2, 2, 0.24), X, 49, Z + tz + s * 9.3, GOLD, 0, 0, Math.PI / 4);
    for (const q of [-1, 1]) {
      // Tepenin köşelerinde asma kuleler.
      kit.put('ashlar', tcyl(2.5, 1.1, 5, 10, 4), X + s * 9.6, TH - 4.4, Z + tz + q * 9.6, STONE);
      kit.put('ashlar', tcyl(2.5, 2.5, 7, 10, 4), X + s * 9.6, TH + 1.6, Z + tz + q * 9.6, STONE);
      spire(kit, X + s * 9.6, TH + 5, Z + tz + q * 9.6, 3.2, 8);
    }
  }
  kit.put('ashlar', tcyl(6.4, 6.4, 8, 12, 5), X, TH + 4.6, Z + tz, PALE);
  spire(kit, X, TH + 8.6, Z + tz, 8.2, 27, 12);
  wall(0, tz, 11, 11, TH, TH + 8.6, 16);
  pennant(kit, X, TH + 35, Z + tz, 7, 4.6);

  // Ön yüz: basamaklar, kemerli kapı, balkon ve uzun sancaklar (kuzeyde de aynısı).
  for (const s of [1, -1]) {
    const fz = bz + s * (BD / 2);
    for (let i = 0; i < 4; i++) kit.put('ashlar', tbox(15 - i * 1.2, 0.5, 1.3, 5), X, 0.25 + i * 0.42, Z + fz + s * (7.2 - i * 1.2), PALE);
    kit.put('ashlar', tbox(13, 17, 5, 5), X, 9, Z + fz + s * 1.6, STONE);
    kit.put('slate', prism(5.6, 14.4, 6), X, 17.5, Z + fz + s * 1.6, ROYAL, Math.PI / 2);
    kit.put('ashlar', tbox(7, 10, 0.4, 5), X, 6.4, Z + fz + s * 4.2, STONE_DARK);
    kit.put('wood', tbox(5.4, 8.6, 0.4), X, 5.8, Z + fz + s * 4.35, WOOD_DARK);
    for (const q of [-1.35, 1.35]) kit.put('wood', tbox(2.3, 8, 0.2), X + q, 5.6, Z + fz + s * 4.6, WOOD);
    kit.put('ashlar', new THREE.CylinderGeometry(1.7, 1.7, 0.4, 14).rotateX(Math.PI / 2), X, 14.2, Z + fz + s * 4.2, GLASS);
    wall(0, fz + s * 1.6, 13, 5, 0, 17.5, 6);
    for (const q of [-1, 1]) {
      kit.put('cloth', tbox(3, 15, 0.12), X + q * 13, 15.5, Z + fz + s * 0.5, CROWN);
      kit.put('cloth', tbox(1.4, 1.4, 0.2), X + q * 13, 19, Z + fz + s * 0.5, GOLD, 0, 0, Math.PI / 4);
    }
  }
  // Avlu: iki yanda ahır ve silahlık, kapı yollarında çitler ve bayraklar.
  for (const s of [-1, 1]) {
    const cx = s * 43;
    kit.put('ashlar', tbox(12, 8, 40, 5), X + cx, 4, Z - 4, PALE);
    kit.put('roof', prism(41, 13.4, 5), X + cx, 8, Z - 4, TILE_ROOF, Math.PI / 2);
    windows(kit, X + cx - s * 6.05, 4.6, Z - 4, 30, 5, 1.4, 2.6, false);
    wall(cx, -4, 12, 40, -1, 8, 5);
    for (const q of [-1, 1]) {
      kit.put('cloth', tbox(1.4, 1.3, 16), X + s * 13, 0.65, Z + q * 39, HEDGE);
      pennant(kit, X + s * 15, 0, Z + q * 47, 11, 3.2);
    }
  }
}

// ---------------------------------------------------------------- meydan süsleri
/** Yuvarlak havuz, ortasında kademeli çeşme. */
function fountain(kit: Kit, solid: Solid, x: number, z: number, r: number) {
  kit.put('ashlar', tcyl(r, r + 0.3, 1.1, 20, 3), x, 0.5, z, PALE);
  kit.put('water', tcyl(r - 0.6, r - 0.6, 0.1, 20, 3), x, 1.08, z, 0xffffff);
  kit.put('ashlar', tcyl(0.7, 1.1, 3.2, 10, 3), x, 2.2, z, STONE);
  kit.put('ashlar', tcyl(r * 0.42, 0.7, 0.7, 14, 3), x, 3.8, z, PALE);
  kit.put('water', tcyl(r * 0.36, r * 0.36, 0.1, 14, 3), x, 4.16, z, 0xffffff);
  kit.put('ashlar', tcyl(0.35, 0.5, 1.8, 8, 3), x, 5, z, STONE);
  kit.put('ashlar', new THREE.SphereGeometry(0.55, 8, 6), x, 6.2, z, PALE);
  solid(x, z, r * 1.8, r * 1.8, -1, 1.1);
}

/** Kuyu: taş bilezik, iki direk ve küçük çatı. */
function well(kit: Kit, solid: Solid, x: number, z: number) {
  kit.put('ashlar', tcyl(1.5, 1.6, 1.2, 12, 3), x, 0.5, z, STONE);
  kit.put('water', tcyl(1.15, 1.15, 0.1, 12, 3), x, 0.95, z, 0xffffff);
  for (const s of [-1, 1]) kit.put('wood', tbox(0.22, 3.2, 0.22), x + s * 1.4, 1.6, z, WOOD_DARK);
  kit.put('wood', tcyl(0.16, 0.16, 2.8, 6).rotateZ(Math.PI / 2), x, 2.5, z, WOOD);
  kit.put('roof', prism(3.8, 2.8, 1.3), x, 3.2, z, TILE_ROOF);
  solid(x, z, 2.6, 2.6, -1, 1.1);
}

function lamp(kit: Kit, x: number, z: number) {
  kit.put('wood', tbox(0.22, 4.6, 0.22), x, 2.3, z, 0x2e2a28);
  kit.put('cloth', tbox(0.6, 0.8, 0.6), x, 4.9, z, 0xffd98a);
  kit.put('slate', new THREE.ConeGeometry(0.62, 0.5, 4), x, 5.55, z, 0x2e2a28, Math.PI / 4);
}

const AWNING = [0xb0453a, 0x3f6f9a, 0xd0a040, 0x5a8a4a, 0x8a5a9a];
/** Pazar tezgâhı: renkli tente, tahta masa ve üstünde mal sepetleri. */
function stall(kit: Kit, x: number, z: number, ax: boolean, k: number) {
  const w = 4.2;
  kit.put('wood', tbox(ax ? w : 1.6, 1, ax ? 1.6 : w), x, 0.5, z, WOOD);
  for (const s of [-1, 1]) for (const q of [-1, 1]) kit.put('wood', tbox(0.16, 2.9, 0.16), x + (ax ? s * w * 0.48 : q * 1.1), 1.45, z + (ax ? q * 1.1 : s * w * 0.48), WOOD_DARK);
  kit.put('cloth', prism(w + 0.8, 3.4, 0.9), x, 2.8, z, AWNING[k % AWNING.length], ax ? 0 : Math.PI / 2);
  for (let i = -1; i <= 1; i++) kit.put('cloth', new THREE.SphereGeometry(0.34, 6, 5), x + (ax ? i * 1.2 : 0), 1.15, z + (ax ? 0 : i * 1.2), [0xc2502c, 0xd8b23a, 0x6a9a3a][(i + 1 + k) % 3]);
}

// ---------------------------------------------------------------- kamu yapıları
/** Sütunlu, üçgen alınlıklı giriş: `f` ön yüzün Z yönü. */
function portico(kit: Kit, x: number, z: number, f: number, w: number, h: number, cols: number) {
  for (let i = 0; i < 4; i++) kit.put('ashlar', tbox(w + 3 - i * 0.8, 0.45, 1.2, 4), x, 0.2 + i * 0.42, z + f * (7.6 - i * 1.1), PALE);
  kit.put('ashlar', tbox(w + 0.6, 1.8, 6, 4), x, 0.8, z + f * 1.8, PALE);
  for (let i = 0; i < cols; i++) {
    const cx = x - w / 2 + 1 + ((w - 2) * i) / (cols - 1);
    kit.put('ashlar', tcyl(0.7, 0.8, h, 12, 4), cx, 1.6 + h / 2, z + f * 3.6, PALE);
    kit.put('ashlar', tbox(2, 0.6, 2), cx, 1.8 + h, z + f * 3.6, STONE);
  }
  kit.put('ashlar', tbox(w + 1, 1.6, 7, 4), x, 2.8 + h, z + f * 2, STONE);
  kit.put('ashlar', prism(7.2, w + 1.6, 4.4), x, 3.6 + h, z + f * 2, PALE, Math.PI / 2);
}

function townHall(kit: Kit, solid: Solid, c: Civic) {
  const f = -Math.sign(c.z);
  const z = c.z - f * 24;
  const x = c.x;
  kit.put('ashlar', tbox(62, 1.8, 26, 5), x, 0.6, z, STONE_DARK);
  kit.put('ashlar', tbox(58, 17, 22, 5), x, 9.4, z, PALE);
  for (const y of [9.6, 17.6]) kit.put('ashlar', tbox(59, 0.7, 23, 5), x, y, z, STONE);
  kit.put('slate', prism(59.6, 24, 9), x, 17.9, z, 0x6f948a);
  for (const s of [-1, 1]) {
    windows(kit, x, 5.6, z + s * 11.05, 48, 11, 1.7, 3.8, true);
    windows(kit, x, 13.4, z + s * 11.05, 48, 11, 1.7, 4.2, true);
    // Uçlardaki köşk kuleler.
    kit.put('ashlar', tbox(12, 23, 26, 5), x + s * 27, 11.5, z, STONE);
    kit.put('ashlar', tbox(13, 0.9, 27, 5), x + s * 27, 22.8, z, STONE_DARK);
    kit.put('slate', prism(27.4, 13.6, 8), x + s * 27, 23.2, z, 0x6f948a, Math.PI / 2);
    for (const y of [6, 14]) windows(kit, x + s * 27, y, z + f * 13.05, 5, 2, 1.8, 4.4, true);
    solid(x + s * 27, z, 12, 26, -1, 23.2, 8).strong = true;
    pennant(kit, x + s * 27, 30, z, 6, 3);
  }
  solid(x, z, 42, 22, -1, 17.9, 9).strong = true;
  portico(kit, x, z + f * 11, f, 18, 11, 6);
  kit.put('wood', tbox(4.4, 7, 0.4), x, 5.2, z + f * 11.4, WOOD_DARK);
  solid(x, z + f * 13, 19, 7, 12, 16.2, 4.4, 12).strong = true;
  // Saat kulesi.
  const th = 44;
  kit.put('ashlar', tbox(9.4, th, 9.4, 5), x, th / 2, z, STONE);
  kit.put('ashlar', tbox(10.6, 1, 10.6, 5), x, th - 10, z, STONE_DARK);
  kit.put('ashlar', tbox(11, 1.4, 11, 5), x, th - 0.4, z, STONE_DARK);
  for (const [ox, oz, ry] of [[0, 4.8, 0], [0, -4.8, 0], [4.8, 0, Math.PI / 2], [-4.8, 0, Math.PI / 2]] as const) {
    const at = (g: THREE.BufferGeometry, y: number, out: number, color: number, rz = 0) => kit.put('cloth', g, x + Math.sign(ox) * out + (ox ? ox : 0), y, z + Math.sign(oz) * out + (oz ? oz : 0), color, ry, 0, rz);
    at(new THREE.CylinderGeometry(3.2, 3.2, 0.3, 24).rotateX(Math.PI / 2), th - 5.4, 0, 0x2c2a28);
    at(new THREE.CylinderGeometry(2.8, 2.8, 0.4, 24).rotateX(Math.PI / 2), th - 5.4, 0.02, 0xf0e8d4);
    at(tbox(0.3, 2.2, 0.16).translate(0, 0.9, 0), th - 5.4, 0.24, 0x1c1a18, 0.5);
    at(tbox(0.24, 1.6, 0.16).translate(0, 0.6, 0), th - 5.4, 0.24, 0x1c1a18, -1.9);
  }
  spire(kit, x, th + 0.3, z, 7.4, 13, 4);
  pennant(kit, x, th + 13, z, 5, 3);
  solid(x, z, 9.4, 9.4, 0, th + 0.3, 8).strong = true;
  fountain(kit, solid, x, c.z + f * 22, 7);
  for (const s of [-1, 1]) {
    for (const q of [8, 34]) kit.put('cloth', tbox(16, 1.2, 1.6), x + s * 26, 0.6, c.z + f * q, HEDGE);
    lamp(kit, x + s * 14, c.z + f * 12);
    lamp(kit, x + s * 14, c.z + f * 36);
  }
}

function market(kit: Kit, solid: Solid, c: Civic) {
  const f = -Math.sign(c.z);
  const z = c.z - f * 20;
  const x = c.x;
  const L = 74;
  const D = 38;
  const H = 10;
  // Dört yanı açık, taş ayaklı büyük çarşı çatısı.
  for (let i = 0; i <= 6; i++) {
    for (const oz of [-D / 2 + 1.5, -D / 6, D / 6, D / 2 - 1.5]) {
      const px = x - L / 2 + 1.5 + ((L - 3) * i) / 6;
      kit.put('ashlar', tbox(1.8, H, 1.8, 4), px, H / 2, z + oz, STONE);
      kit.put('ashlar', tbox(2.6, 0.7, 2.6, 4), px, H - 0.3, z + oz, STONE_DARK);
      solid(px, z + oz, 1.8, 1.8, -1, H);
    }
  }
  kit.put('wood', tbox(L + 1, 1, D + 1), x, H + 0.5, z, WOOD);
  kit.put('roof', prism(L + 4, D + 5, 11), x, H + 1, z, TILE_ROOF);
  kit.put('ashlar', tbox(12, 8, 12, 4), x, H + 11, z, PALE);
  windows(kit, x, H + 11.6, z + 6.05, 6, 3, 1.2, 2.6, true);
  windows(kit, x, H + 11.6, z - 6.05, 6, 3, 1.2, 2.6, true);
  spire(kit, x, H + 15, z, 9.4, 8, 4, TILE_ROOF);
  solid(x, z, L + 1, D + 1, H, H + 1, 11, H).strong = true;
  solid(x, z, 12, 12, H + 1, H + 15, 5, H + 1).strong = true;
  let k = 0;
  for (let i = 0; i < 6; i++) {
    for (const oz of [-D / 3, 0, D / 3]) stall(kit, x - L / 2 + 7.5 + i * 11.8, z + oz, true, k++);
  }
  // Açık pazar: çarşının önündeki meydanda tezgâhlar, fıçılar ve sandıklar.
  for (let i = 0; i < 7; i++) stall(kit, x - 36 + i * 12, c.z + f * 18, true, k++);
  for (let i = 0; i < 5; i++) stall(kit, x - 24 + i * 12, c.z + f * 40, true, k++);
  for (let i = 0; i < 16; i++) {
    const px = x - 40 + ((i * 37) % 80);
    const pz = c.z + f * (24 + ((i * 13) % 12));
    if (i % 3 === 0) kit.put('wood', tcyl(0.5, 0.45, 1.2, 9, 2), px, 0.6, pz, 0x8a6238);
    else kit.put('wood', tbox(1, 0.9, 1), px, 0.45, pz, 0x9a7a52, i);
  }
  well(kit, solid, x, c.z + f * 30);
}

function library(kit: Kit, solid: Solid, c: Civic) {
  const f = -Math.sign(c.z);
  const z = c.z - f * 20;
  const x = c.x;
  kit.put('ashlar', tcyl(18, 18.6, 18, 28, 5), x, 9, z, PALE);
  kit.put('ashlar', tcyl(18.8, 18.8, 1.4, 28, 5), x, 17.6, z, STONE_DARK);
  kit.put('ashlar', tcyl(15.4, 15.4, 5, 28, 5), x, 20.6, z, STONE);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    kit.put('cloth', tbox(1.5, 3, 0.4), x + Math.sin(a) * 15.3, 20.6, z + Math.cos(a) * 15.3, GLASS, a);
  }
  // Kubbe: nervürlü, tepesinde fener.
  kit.put('slate', new THREE.SphereGeometry(15.6, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), x, 23, z, 0x5f8a7c);
  kit.put('ashlar', tcyl(2.4, 2.8, 4.4, 10, 4), x, 40, z, PALE);
  spire(kit, x, 42, z, 3.4, 5, 10, 0x5f8a7c);
  solid(x, z, 32, 32, -1, 23).strong = true;
  solid(x, z, 21, 21, 23, 35, 3).strong = true;
  for (const s of [-1, 1]) {
    kit.put('ashlar', tbox(24, 12, 18, 5), x + s * 28, 6, z, PALE);
    kit.put('ashlar', tbox(25, 0.8, 19, 5), x + s * 28, 11.8, z, STONE_DARK);
    kit.put('slate', prism(25.4, 20, 6), x + s * 28, 12, z, 0x5f8a7c);
    for (const q of [-1, 1]) windows(kit, x + s * 29, 6.4, z + q * 9.05, 17, 5, 1.6, 5.4, true);
    solid(x + s * 28, z, 24, 18, -1, 12, 6).strong = true;
    lamp(kit, x + s * 12, c.z + f * 20);
    for (const q of [14, 34]) kit.put('cloth', tbox(14, 1.2, 1.6), x + s * 24, 0.6, c.z + f * q, HEDGE);
  }
  portico(kit, x, z + f * 17, f, 16, 10, 6);
  kit.put('wood', tbox(4, 6.4, 0.5), x, 4.9, z + f * 18.2, WOOD_DARK);
  // Meydanda açık kitap anıtı.
  kit.put('ashlar', tbox(5, 2.4, 5, 3), x, 1.2, c.z + f * 30, STONE);
  for (const s of [-1, 1]) kit.put('ashlar', tbox(2.2, 0.4, 3, 3), x + s * 1.05, 3, c.z + f * 30, PALE, 0, 0, s * 0.35);
  solid(x, c.z + f * 30, 5, 5, -1, 2.4);
}

function barracks(kit: Kit, solid: Solid, c: Civic) {
  const f = -Math.sign(c.z);
  const x = c.x;
  const block = (cx: number, cz: number, w: number, d: number) => {
    const ax = w > d;
    kit.put('ashlar', tbox(w, 10.5, d, 5), cx, 5, cz, STONE);
    kit.put('ashlar', tbox(w + 0.7, 0.6, d + 0.7, 5), cx, 5.4, cz, STONE_DARK);
    kit.put('slate', prism((ax ? w : d) + 1.6, (ax ? d : w) + 2, 5.4), cx, 10.2, cz, SLATE, ax ? 0 : Math.PI / 2);
    for (const y of [3.2, 8]) for (const s of [-1, 1]) windows(kit, cx + (ax ? 0 : (s * w) / 2), y, cz + (ax ? (s * d) / 2 : 0), (ax ? w : d) - 8, Math.round((ax ? w : d) / 7), 1.2, 2, ax);
    solid(cx, cz, w, d, -1, 10.2, 5.4).strong = true;
  };
  block(x, c.z - f * 42, 96, 13);
  block(x - 46, c.z - f * 4, 13, 60);
  block(x + 46, c.z - f * 4, 13, 60);
  // Nöbet kulesi ve talim avlusu.
  kit.put('ashlar', tbox(9, 26, 9, 5), x, 12.5, c.z - f * 42, PALE);
  kit.put('ashlar', tbox(10.4, 1.2, 10.4, 5), x, 25, c.z - f * 42, STONE_DARK);
  spire(kit, x, 25.6, c.z - f * 42, 7.4, 8, 4, SLATE);
  solid(x, c.z - f * 42, 9, 9, 0, 25.6, 5).strong = true;
  for (let i = 0; i < 6; i++) {
    const px = x - 25 + i * 10;
    const pz = c.z - f * 16;
    const h = 5 + (i % 3) * 1.6;
    kit.put('wood', tbox(2.4, h, 0.35), px, h / 2, pz, 0xa07a50);
    kit.put('wood', tbox(1.9, 1.9, 0.35), px, h + 0.95, pz, 0xa07a50);
    kit.put('cloth', tbox(1.2, 0.6, 0.12), px, h + 0.1, pz + f * 0.24, 0xb02a24);
  }
  for (const s of [-1, 1]) {
    pennant(kit, x + s * 30, 0, c.z + f * 32, 12, 3.4, BANNER[1]);
    // Kılıç askılıkları.
    kit.put('wood', tbox(8, 0.2, 0.3), x + s * 18, 1.7, c.z + f * 8, WOOD_DARK);
    for (const q of [-1, 1]) kit.put('wood', tbox(0.25, 1.9, 0.25), x + s * 18 + q * 3.9, 0.95, c.z + f * 8, WOOD_DARK);
    for (let i = 0; i < 8; i++) kit.put('cloth', tbox(0.1, 1.5, 0.05), x + s * 18 - 3.2 + i * 0.92, 1, c.z + f * 8 + 0.2, STEEL, 0, 0.12);
  }
}

// ---------------------------------------------------------------- demirci
/** Demirci dükkânı: arkada taş ev, önde direkli sundurma; ocak, örs, su fıçısı ve kılıç askılığı. */
function smithy(kit: Kit, solid: Solid, s: Smith) {
  const { fx, fz } = s;
  const lx = -fz;
  const lz = fx;
  const X = (l: number, f: number) => s.x + lx * l + fx * f;
  const Z = (l: number, f: number) => s.z + lz * l + fz * f;
  const alongX = fx === 0; // dükkânın eni X ekseni boyunca mı
  const bx = (lat: number, h: number, dep: number, tile = 4) => tbox(alongX ? lat : dep, h, alongX ? dep : lat, tile);
  const put = (mat: 'stone' | 'wood' | 'roof' | 'cloth' | 'water', g: THREE.BufferGeometry, l: number, y: number, f: number, color: number, ry = 0, rx = 0, rz = 0) => kit.put(mat, g, X(l, f), y, Z(l, f), color, ry, rx, rz);
  const block = (l: number, f: number, lat: number, dep: number, base: number, top: number, roofH = 0, under?: number) => solid(X(l, f), Z(l, f), alongX ? lat : dep, alongX ? dep : lat, base, top, roofH, under);
  const roofTurn = alongX ? 0 : Math.PI / 2;
  // Taş ev.
  put('stone', bx(14, 6, 7), 0, 2.8, -5, STONE_DARK);
  put('stone', bx(14.4, 0.5, 7.4), 0, 3.2, -5, WOOD_DARK);
  put('roof', prism(15.4, 9, 3.6), 0, 5.8, -5, TILE_ROOF, roofTurn);
  put('wood', bx(2, 3.6, 0.3), 4.4, 1.8, -1.4, WOOD_DARK);
  put('cloth', bx(1.8, 1.4, 0.3), 1, 3.2, -1.42, GLASS);
  block(0, -5, 14, 7, -1, 5.8, 3.6);
  // Sundurma.
  for (const l of [-6.6, 0, 6.6]) put('wood', tbox(0.4, 4.6, 0.4), l, 2.3, 4.6, WOOD_DARK);
  put('wood', bx(14.4, 0.35, 0.4), 0, 4.5, 4.6, WOOD);
  put('roof', bx(15, 0.3, 7.4, 3), 0, 4.95, 1.9, TILE_ROOF, 0, alongX ? fz * 0.1 : 0, alongX ? 0 : -fx * 0.1);
  block(0, 1.9, 15, 7, 4.5, 5.1, 0, 4.4);
  // Ocak, davlumbaz ve baca.
  put('stone', bx(3.6, 1.2, 2.4, 2), -4, 0.6, 0, STONE);
  put('stone', bx(3.9, 0.3, 2.7, 2), -4, 1.25, 0, STONE_DARK);
  put('cloth', bx(2.4, 0.24, 1.5), -4, 1.42, 0, 0xff7a2a);
  for (const o of [-0.7, 0, 0.7]) put('cloth', new THREE.DodecahedronGeometry(0.28, 0), -4 + o, 1.55, 0.2 * o, o === 0 ? 0xffb24a : 0xd83a12);
  put('stone', new THREE.CylinderGeometry(0.9, 2.3, 1.8, 4), -4, 3.4, -0.3, STONE_DARK, Math.PI / 4);
  put('stone', tbox(1.7, 9, 1.7, 2), -4, 8, -0.9, STONE_DARK);
  put('stone', tbox(2.2, 0.5, 2.2, 2), -4, 12.4, -0.9, STONE);
  block(-4, 0, 3.6, 2.4, -1, 1.3);
  // Örs, çekiç, su fıçısı.
  put('wood', tcyl(0.5, 0.6, 0.8, 9, 2), -0.6, 0.4, 1.8, WOOD);
  put('cloth', bx(1.5, 0.22, 0.5), -0.6, 1.08, 1.8, IRON);
  put('cloth', bx(0.7, 0.3, 0.36), -0.6, 0.86, 1.8, IRON);
  put('cloth', new THREE.ConeGeometry(0.2, 0.7, 6).rotateZ(Math.PI / 2), 0.4, 1.08, 1.8, IRON, alongX ? 0 : Math.PI / 2);
  put('wood', tcyl(0.7, 0.6, 1.2, 10, 2), -6, 0.6, 2.6, 0x8a6238);
  put('water', tcyl(0.6, 0.6, 0.06, 10, 2), -6, 1.18, 2.6, 0xffffff);
  // Tezgâh ve duvarda kılıç askılığı.
  put('wood', bx(3.4, 0.16, 1.2), 3.6, 1, 2.8, WOOD);
  for (const l of [2.2, 5]) put('wood', bx(0.2, 1, 1), l, 0.5, 2.8, WOOD_DARK);
  put('cloth', bx(1.6, 0.05, 0.12), 3.4, 1.12, 2.6, STEEL, 0.25);
  put('cloth', bx(1.3, 0.05, 0.1), 3.8, 1.12, 3, STEEL, -0.2);
  put('wood', bx(4, 0.2, 0.2), 4.2, 2.7, -1.2, WOOD_DARK);
  for (let i = 0; i < 6; i++) put('cloth', bx(0.12, 1.5, 0.05), 2.6 + i * 0.62, 1.95, -1.15, STEEL);
  // Tabela: örs ve çapraz kılıç.
  put('wood', bx(0.2, 0.2, 2), 6.9, 4.9, 5.2, WOOD_DARK);
  put('wood', bx(0.16, 1.5, 1.7), 6.9, 3.9, 5.6, 0x6b4a2b);
  put('cloth', bx(0.22, 1.2, 0.14), 6.9, 3.9, 5.6, STEEL, 0, alongX ? 0.7 : 0, alongX ? 0 : 0.7);
  put('cloth', bx(0.22, 1.2, 0.14), 6.9, 3.9, 5.6, STEEL, 0, alongX ? -0.7 : 0, alongX ? 0 : -0.7);
}

const BUILD: Record<Exclude<CivicKind, 'chapel'>, (kit: Kit, solid: Solid, c: Civic) => void> = { hall: townHall, market, library, barracks };

/** Şehri kurar: yapıların görselleri `kit`e, katı kutuları `solid` ile dünyaya, harita işaretleri `marks`a eklenir. */
export function buildCity(kit: Kit, solid: Solid, marks: Landmark[], chapel: (x: number, z: number, alongX: boolean) => void) {
  kit.strong = true;
  palace(kit, solid);
  marks.push({ kind: 'palace', x: CASTLE.x, z: CASTLE.z, name: CASTLE.name, sx: 0, sz: CASTLE.half + 8, noCamp: true });
  for (const c of CIVICS) {
    if (c.kind === 'chapel') {
      chapel(c.x, c.z, true);
      Object.assign(marks[marks.length - 1], { name: c.name, noCamp: true });
      continue;
    }
    BUILD[c.kind](kit, solid, c);
    marks.push({ kind: c.kind, x: c.x, z: c.z, name: c.name, sx: c.x, sz: c.z, noCamp: true });
  }
  kit.strong = false;
  SMITHS.forEach((s, i) => {
    smithy(kit, solid, s);
    // Taç Suru'nun dışındaki kasabaların demircisi doğuş noktasıdır.
    const ring = i - (SMITHS.length - DISTRICTS.length) < 0 ? 0 : DISTRICTS[i - (SMITHS.length - DISTRICTS.length)].ring;
    marks.push({ kind: 'smith', x: s.x, z: s.z, name: `Demirci — ${s.town}`, sx: s.x + s.fx * 12, sz: s.z + s.fz * 12, noCamp: ring === 0 });
  });
  // Kasaba meydanları: demircinin karşısında kuyu ve iki tezgâh.
  for (const d of DISTRICTS) {
    const tx = Math.round(Math.cos(d.ang));
    const tz = Math.round(-Math.sin(d.ang));
    well(kit, solid, d.x - tx * 18, d.z - tz * 18);
    for (const s of [-1, 1]) stall(kit, d.x - tx * 20 + tz * s * 9, d.z - tz * 20 + tx * s * 9, tz === 0, d.dir + s + 1);
  }
  // Dört caddenin iki yanında sokak lambaları.
  const R = CFG.world.walls[0].r;
  for (let a = CASTLE.half + 14; a < R - 24; a += 34) {
    for (const s of [-1, 1]) {
      for (const q of [-1, 1]) {
        lamp(kit, q * (AVENUE - 3), s * a);
        lamp(kit, s * a, q * (AVENUE - 3));
      }
    }
  }
}
