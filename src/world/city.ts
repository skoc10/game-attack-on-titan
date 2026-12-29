import { CFG } from '../data/config';
import type { Rng } from '../core/rng';
import { DISTRICTS, HALF_T, type Lot } from './layout';

/**
 * Taç Suru'nun içindeki büyük şehrin planı (saf hesap, Three.js yok): ortada şato ve meydanı, dört ana cadde,
 * cadde boylarında ve sokak ızgarasında evler, her çeyrekte büyük bir kamu yapısı ve ara sıra demirciler.
 * Kapı kasabalarında şato yoktur; ortalarındaki meydanda yalnızca demirci bulunur.
 */

const W = CFG.world;

/** Taç Şatosu: dış avlunun yarı genişliği ve çevresindeki meydanın yarıçapı. */
export const CASTLE = { x: 0, z: 0, half: 56, plaza: 92, name: 'Taç Şatosu' } as const;
/** Ana caddenin yarı genişliği. */
export const AVENUE = 17;
/** Kasabaların ortasındaki demirci meydanının yarıçapı. */
export const TOWN_SQUARE = 34;

export type CivicKind = 'hall' | 'market' | 'library' | 'barracks' | 'chapel';
/** Büyük kamu yapısı: yeri ve ev konmayan alanı (meydanıyla). */
export interface Civic {
  kind: CivicKind;
  x: number;
  z: number;
  w: number;
  d: number;
  name: string;
}
export const CIVICS: Civic[] = [
  { kind: 'hall', x: 188, z: 188, w: 112, d: 104, name: 'Belediye Sarayı' },
  { kind: 'market', x: -188, z: 188, w: 112, d: 104, name: 'Büyük Çarşı' },
  { kind: 'library', x: 188, z: -188, w: 104, d: 104, name: 'Taç Kütüphanesi' },
  { kind: 'barracks', x: -188, z: -188, w: 112, d: 104, name: 'Muhafız Kışlası' },
  { kind: 'chapel', x: 345, z: 72, w: 52, d: 44, name: 'Gün Şapeli' },
  { kind: 'chapel', x: -345, z: -72, w: 52, d: 44, name: 'Ay Şapeli' },
];

/** Demirci: yeri, açık yüzünün baktığı yön (birim eksen) ve hangi yerleşimde olduğu. */
export interface Smith {
  x: number;
  z: number;
  fx: number;
  fz: number;
  town: string;
}
const smith = (x: number, z: number, fx: number, fz: number, town: string): Smith => ({ x, z, fx, fz, town });
export const SMITHS: Smith[] = [
  // Şehir: cadde kenarında ve mahalle aralarında altı demirci.
  smith(29, 418, -1, 0, 'Taç Şehri'),
  smith(-29, 236, 1, 0, 'Taç Şehri'),
  smith(330, -29, 0, 1, 'Taç Şehri'),
  smith(-330, 29, 0, -1, 'Taç Şehri'),
  smith(29, -330, -1, 0, 'Taç Şehri'),
  smith(-344, 300, 1, 0, 'Taç Şehri'),
  // Her kapı kasabasının tam ortasında, caddenin kenarında bir demirci.
  ...DISTRICTS.map((d) => {
    const tx = Math.round(Math.cos(d.ang));
    const tz = Math.round(-Math.sin(d.ang));
    return smith(d.x + tx * 20, d.z + tz * 20, -tx, -tz, d.name);
  }),
];
/** Demircinin ev konmayan alanının yarı genişliği. */
export const SMITH_HALF = 13;

/** Cadde kenarından dışa doğru `k`. arsanın ortası: her dört arsada bir geniş sokak. */
const STEP = 22;
const lane = (k: number) => AVENUE + STEP / 2 + k * STEP + Math.floor(k / 4) * 9;

/** Şehrin ev arsaları: caddeye hizalı sokak ızgarası; `h` duvar yüksekliği (merkeze yaklaştıkça kat artar). */
export function cityLots(rng: Rng): (Lot & { h: number })[] {
  const R = W.walls[0].r;
  const sp = CFG.player.spawn;
  const out: (Lot & { h: number })[] = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let i = 0; lane(i) < R; i++) {
        for (let j = 0; lane(j) < R; j++) {
          const w = 10.4 + rng() * 3.2;
          const d = 10.4 + rng() * 3.2;
          const x = sx * lane(i) + (rng() - 0.5) * 1.6;
          const z = sz * lane(j) + (rng() - 0.5) * 1.6;
          const roll = rng();
          const tall = rng();
          const r = Math.hypot(x, z);
          const ext = Math.hypot(w, d) * 0.64;
          // Boş arsalar: avlular ve küçük bahçeler.
          if (roll < 0.09) continue;
          // Surun dibindeki çevre yolu ve şatonun meydanı açık kalır.
          if (r + ext > R - HALF_T - 16 || r - ext < CASTLE.plaza) continue;
          const hit = (cx: number, cz: number, hw: number, hd: number) => Math.abs(x - cx) < hw + w * 0.64 + 2 && Math.abs(z - cz) < hd + d * 0.64 + 2;
          if (CIVICS.some((c) => hit(c.x, c.z, c.w / 2, c.d / 2)) || SMITHS.some((s) => hit(s.x, s.z, SMITH_HALF, SMITH_HALF))) continue;
          // Doğuş alanı ve kapının iç meydanı.
          if (Math.abs(x) < 40 && z > sp.z - 22) continue;
          const near = 1 - r / R;
          const floors = 2 + (tall < 0.35 + near * 0.5 ? 1 : 0) + (tall < near * 0.45 ? 1 : 0);
          out.push({ x, z, w, d, h: floors * 3.2 });
        }
      }
    }
  }
  return out;
}

/** Kılıç ikmal noktası: açık ağızlı kılıç kutusu ve yanındaki kutular. `face` kutunun ağzının baktığı yön. */
export interface ArmsSpot {
  x: number;
  z: number;
  face: number;
  name: string;
}
/** Haritadaki sabit ikmal noktaları: şato avlusu, demirciler ve sur kapılarının içi (karakollarınki ayrıca eklenir). */
export function armsSpots(): ArmsSpot[] {
  const out: ArmsSpot[] = [];
  // Şato: güney ve kuzey kapısından girince avluda.
  out.push({ x: 11, z: CASTLE.half - 14, face: Math.PI, name: CASTLE.name });
  out.push({ x: -11, z: -(CASTLE.half - 14), face: 0, name: CASTLE.name });
  for (const s of SMITHS) {
    // Demircinin önünde, tezgâhın yanında.
    out.push({ x: s.x + s.fx * 7.4 - s.fz * 5, z: s.z + s.fz * 7.4 + s.fx * 5, face: Math.atan2(s.fx, s.fz), name: `Demirci — ${s.town}` });
  }
  // Demir ve Kalkan Suru'nun güney ve kuzey kapılarının içinde, yolun kenarında.
  for (const w of [W.walls[1], W.walls[2]]) {
    for (const s of [1, -1]) out.push({ x: 13, z: s * (w.r - 60), face: -Math.PI / 2, name: `${w.name} kapısı` });
  }
  return out;
}
