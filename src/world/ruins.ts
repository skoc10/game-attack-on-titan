import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../data/config';
import { mulberry32, type Rng } from '../core/rng';
import { facadeSurface, masonryMaterial, roofSurface } from '../core/masonry';
import { heightAt } from './terrain';
import { DISTRICTS, districtLots, placeVillages, type StoryVillage, type Village } from './layout';
import { cityLots } from './city';

export type { Village };

export interface Building {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  base: number;
  /** Duvarın bittiği, çatının başladığı yükseklik. */
  eave: number;
  /** Beşik çatının yüksekliği; 0 ise çatısız harabe. */
  roofH: number;
  /** Mahya (çatı sırtı) X ekseni boyunca mı? */
  ridgeX: boolean;
  /** En yüksek nokta (mahya). */
  top: number;
  town: boolean;
  /** Havadaki yapılarda (su kemeri köprüsü) alt yüzün yüksekliği: altından geçilir. */
  under?: number;
  /** Yıkılamaz (şato, belediye gibi büyük kamu yapıları). */
  strong?: boolean;
  /** Ev yıkıldı: geriye alçak, kırık duvarlar kalır; içinden geçilir. */
  wrecked?: boolean;
}

/** Bir evin birleşik ağlardaki yeri: duvar ve çatı ağındaki ilk köşe ve köşe sayısı. */
export interface HousePiece {
  walls: THREE.Mesh;
  wallStart: number;
  wallCount: number;
  roof: THREE.Mesh | null;
  roofStart: number;
  roofCount: number;
}

/** Çatının duvardan dışarı taşma payı. */
const OVER = 0.7;

/** (x, z) noktasında çatı yüzeyinin yüksekliği. Çarpışma ve görsel aynı formülü kullanır. */
export function roofY(b: Building, x: number, z: number) {
  if (b.roofH <= 0) return b.eave;
  const half = (b.ridgeX ? b.maxZ - b.minZ : b.maxX - b.minX) / 2 + OVER;
  const d = b.ridgeX ? Math.abs(z - (b.minZ + b.maxZ) / 2) : Math.abs(x - (b.minX + b.maxX) / 2);
  return b.eave + b.roofH * Math.max(0, 1 - d / half);
}

/** Ara sahne köylerinin evleri: köyün ortasına göre yeri, eni, boyu, yüksekliği ve yıkık (1) olup olmadığı. */
const FIXED_HOUSES: Partial<Record<StoryVillage, [number, number, number, number, number, 0 | 1][]>> = {
  inis: [
    [9.9, 22.8, 8, 12.1, 4.2, 1], [-8.2, -0.3, 11.9, 12.1, 3.8, 1], [-11.4, -34.8, 8, 9.4, 6.4, 0], [15.8, -33.5, 11.3, 10.4, 3.2, 0],
    [21.6, 16.6, 11.2, 10, 6.4, 0], [16, 40, 10.3, 10.4, 6.4, 0], [-26.4, 17.1, 11.5, 11.2, 3.2, 0], [-17.1, -15.4, 8.7, 11.8, 6.4, 0],
    [-4.7, 28.8, 9.7, 6.3, 6.4, 0], [22.1, -17, 7.1, 10.2, 3.2, 0], [-1.2, 42, 7.6, 7.9, 6.4, 0],
  ],
  golge: [
    [37.3, 9.2, 8.3, 9.1, 6.4, 0], [24.6, -31.7, 8.9, 7.4, 4.7, 1], [27.9, 27.1, 12, 9.9, 6.4, 0], [-10.7, -36.6, 10.3, 11.3, 5.8, 1],
    [-43.3, -6.5, 12.3, 8.6, 3.2, 0], [20, 22.1, 12, 10, 4, 1], [41, -22, 8.5, 12.8, 4.5, 1], [-1.4, -3.7, 11.9, 7.2, 5.1, 1],
    [-16.9, -5.5, 8.3, 9.8, 5.1, 1], [4.9, -14.9, 12.8, 10.6, 6.4, 0], [-53.4, -29.4, 7.3, 6, 2.7, 1],
  ],
};

/** Evlerin taban ve boy çarpanı. */
export const HOUSE_SCALE = { plan: 1.28, height: 1.55 } as const;

export function generateBuildings(rng: Rng) {
  const list: Building[] = [];
  const villages: Village[] = [];
  const add = (cx: number, cz: number, w: number, d: number, h: number, town: boolean, ruin: boolean) => {
    // Evler biraz daha iri: tabanı ve boyu büyütülür.
    w *= HOUSE_SCALE.plan;
    d *= HOUSE_SCALE.plan;
    h *= HOUSE_SCALE.height;
    const base = heightAt(cx, cz) - 1.5;
    const eave = base + 1.5 + h;
    const ridgeX = w >= d;
    const roofH = ruin ? 0 : (Math.min(w, d) / 2 + OVER) * (0.5 + rng() * 0.25);
    list.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, base, eave, roofH, ridgeX, top: eave + roofH, town });
  };

  // Şehir: Taç Suru'nun içinde sokak ızgarasına dizili evler; şato meydanı, caddeler ve kamu yapıları boş bırakılır.
  for (const lot of cityLots(rng)) add(lot.x, lot.z, lot.w, lot.d, lot.h, true, false);

  // Kapı kasabaları: surlu dairenin içinde sık, iki üç katlı evler.
  for (const d of DISTRICTS) {
    for (const lot of districtLots(d, rng)) add(lot.x, lot.z, lot.w, lot.d, 6.4 + Math.floor(rng() * 2.4) * 3.2, true, false);
  }

  // Köyler: sur ötesindekiler çoğunlukla terk edilmiş, yıkık.
  for (const v of placeVillages(rng)) {
    villages.push(v);
    // Ara sahnenin geçtiği köylerde evlerin yeri sabittir: devlerin nereye çakılacağı ve kameralar buna göredir.
    const fixed = v.id && FIXED_HOUSES[v.id];
    if (fixed) {
      for (const [dx, dz, w, d, h, ruin] of fixed) add(v.x + dx, v.z + dz, w, d, h, false, ruin === 1);
      continue;
    }
    const n = 6 + Math.floor(rng() * 6);
    const ruinChance = v.zone === 3 ? 0.6 : 0.3;
    for (let i = 0; i < n; i++) {
      const x = v.x + (rng() - 0.5) * 90;
      const z = v.z + (rng() - 0.5) * 90;
      const ruin = rng() < ruinChance;
      add(x, z, 7 + rng() * 6, 7 + rng() * 6, ruin ? 2.5 + rng() * 4 : 3.2 + Math.floor(rng() * 2) * 3.2, false, ruin);
    }
  }
  // Ek binalar: köyler daha kalabalık. Ayrı bir zarla eklenir (dünyanın geri kalanı değişmez); var olan binalara değmez.
  const xr = mulberry32(5150);
  const free = (cx: number, cz: number, w: number, d: number) =>
    !list.some((b) => cx + w / 2 + 3 > b.minX && cx - w / 2 - 3 < b.maxX && cz + d / 2 + 3 > b.minZ && cz - d / 2 - 3 < b.maxZ);
  for (const v of villages) {
    if (v.id && FIXED_HOUSES[v.id]) continue;
    for (let i = 0; i < 6; i++) {
      const x = v.x + (xr() - 0.5) * 110;
      const z = v.z + (xr() - 0.5) * 110;
      const w = 6 + xr() * 5;
      const d = 6 + xr() * 5;
      if (!free(x, z, w, d)) continue;
      add(x, z, w, d, v.zone === 3 && xr() < 0.5 ? 2.5 + xr() * 3 : 3.2 + Math.floor(xr() * 2) * 3.2, false, v.zone === 3 && xr() < 0.5);
    }
  }
  return { buildings: list, villages };
}

function tint(geo: THREE.BufferGeometry, r: number, g: number, b: number) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = r;
    col[i * 3 + 1] = g;
    col[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/** Köşe listesinden (üçgenler) düz gölgeli, dokulu geometri kurar. */
function tris(pos: number[], uv: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

/** Şehir evlerinin sıva ve çatı tonları (dokunun rengiyle çarpılır): sokaklar tek örnek görünmesin. */
const PLASTER = [[1, 1, 1], [1, 0.94, 0.8], [0.9, 0.96, 1], [1, 0.9, 0.84], [0.92, 0.98, 0.88]] as const;
const ROOFING = [[1, 1, 1], [0.86, 0.72, 0.68], [1.04, 0.86, 0.68], [0.66, 0.66, 0.74], [0.95, 0.82, 0.8]] as const;

/** Yarı ahşap evler ve kiremit beşik çatılar; iki birleştirilmiş ağ (duvarlar, çatılar). */
export function buildRuins(buildings: Building[], rng: Rng) {
  // Evler bölgelere ayrılır: görüş ve gölge alanı dışındaki bölgeler hiç çizilmez.
  const CHUNK = 420;
  const wallBuckets = new Map<string, THREE.BufferGeometry[]>();
  const roofBuckets = new Map<string, THREE.BufferGeometry[]>();
  const chunkKey = (x: number, z: number) => `${Math.floor(x / CHUNK)}:${Math.floor(z / CHUNK)}`;
  const bucket = (map: Map<string, THREE.BufferGeometry[]>, x: number, z: number) => {
    const k = chunkKey(x, z);
    let list = map.get(k);
    if (!list) map.set(k, (list = []));
    return list;
  };
  /** Bir kovadaki parçaların toplam köşe sayısı (sıradaki parçanın birleşik ağdaki başlangıcı). */
  const used = (list: THREE.BufferGeometry[]) => list.reduce((n, g) => n + g.attributes.position.count, 0);
  const marks = new Map<Building, { key: string; wallStart: number; wallCount: number; roofStart: number; roofCount: number }>();
  const FW = 4; // cephe karosu genişliği (m)
  const FH = 3.2; // kat yüksekliği (m)
  const RT = 3; // çatı karosu (m)

  for (const b of buildings) {
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const h = b.eave - b.base + 0.12;
    const ruin = b.roofH <= 0;
    const wallParts = bucket(wallBuckets, cx, cz);
    const roofParts = bucket(roofBuckets, cx, cz);
    const mark = { key: chunkKey(cx, cz), wallStart: used(wallParts), wallCount: 0, roofStart: used(roofParts), roofCount: 0 };
    marks.set(b, mark);

    // Duvarlar. Cephe karoları yere tam oturur (temel 1,5 m gömülüdür) ve köşede yarım pencere kalmaz.
    const panels = (m: number) => Math.max(1, Math.round(m / (FW / 2))) / 2;
    const shift = Math.abs(Math.round(cx * 3 + cz)) % 2; // komşu evler farklı bölmeyle başlar
    const box = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    const uv = box.attributes.uv as THREE.BufferAttribute;
    // toNonIndexed sonrası yüz başına 6 köşe: +x, -x, +y, -y, +z, -z
    const span = [d, d, w, w, w, w];
    for (let f = 0; f < 6; f++) {
      const flat = f === 2 || f === 3;
      for (let i = f * 6; i < f * 6 + 6; i++) {
        if (flat) uv.setXY(i, 0.02, 0.02);
        else uv.setXY(i, uv.getX(i) * panels(span[f]) + shift, (uv.getY(i) * h - 1.5) / FH);
      }
    }
    box.translate(cx, b.base + h / 2, cz);
    const shade = ruin ? 0.45 + rng() * 0.15 : b.town ? 0.9 + rng() * 0.14 : 0.7 + rng() * 0.16;
    const warm = b.town ? 1 - rng() * 0.08 : 0.92;
    // Ton, evin yerinden türer (zar harcamaz: dünyanın geri kalanı değişmez).
    const pick = Math.abs(Math.round(cx * 7.3 + cz * 3.1));
    const pl = b.town ? PLASTER[pick % PLASTER.length] : PLASTER[0];
    const rf = b.town ? ROOFING[(pick >> 2) % ROOFING.length] : ROOFING[0];
    wallParts.push(tint(box, shade * pl[0], shade * (0.97 + (1 - warm) * 0.3) * pl[1], shade * warm * pl[2]));
    mark.wallCount = box.attributes.position.count;
    if (ruin) continue;

    // Beşik çatı: yerel eksende mahya X boyunca kurulur, gerekirse 90° döndürülür.
    const along = b.ridgeX ? w : d;
    const across = b.ridgeX ? d : w;
    const hx = along / 2 + OVER;
    const hz = across / 2 + OVER;
    const e = b.eave;
    const r = b.eave + b.roofH;
    const slope = Math.hypot(hz, b.roofH);
    const ua = (hx * 2) / RT;
    const va = slope / RT;
    const pos = [
      // +z eğimi
      -hx, e, hz, hx, e, hz, hx, r, 0, -hx, e, hz, hx, r, 0, -hx, r, 0,
      // -z eğimi
      hx, e, -hz, -hx, e, -hz, -hx, r, 0, hx, e, -hz, -hx, r, 0, hx, r, 0,
    ];
    const uvs = [0, 0, ua, 0, ua, va, 0, 0, ua, va, 0, va, 0, 0, ua, 0, ua, va, 0, 0, ua, va, 0, va];
    const roof = tris(pos, uvs);
    // Kalkan duvarları (üçgen alınlık): sıva dokusuyla.
    const ax = along / 2;
    const az = across / 2;
    const yw = e + b.roofH * (OVER / hz);
    const gable = tris(
      [ax, yw, az, ax, yw, -az, ax, r, 0, -ax, yw, -az, -ax, yw, az, -ax, r, 0],
      // v iki kat yukarıdan başlar: dipteki çamur alınlığa bulaşmaz (doku iki katta bir yinelenir).
      [0, 2, across / FW, 2, across / FW / 2, 2 + (r - yw) / FH, 0, 2, across / FW, 2, across / FW / 2, 2 + (r - yw) / FH],
    );
    if (!b.ridgeX) {
      roof.rotateY(Math.PI / 2);
      gable.rotateY(Math.PI / 2);
    }
    roof.translate(cx, 0, cz);
    gable.translate(cx, 0, cz);
    const rs = b.town ? 0.85 + rng() * 0.25 : 0.55 + rng() * 0.2;
    roofParts.push(tint(roof, rs * rf[0], rs * (b.town ? 1 : 0.95) * rf[1], rs * (b.town ? 1 : 0.9) * rf[2]));
    wallParts.push(tint(gable, shade * pl[0], shade * 0.97 * pl[1], shade * warm * pl[2]));
    mark.wallCount += gable.attributes.position.count;
    mark.roofCount = roof.attributes.position.count;
  }

  const group = (buckets: Map<string, THREE.BufferGeometry[]>, mat: THREE.Material) => {
    const g = new THREE.Group();
    const byKey = new Map<string, THREE.Mesh>();
    for (const [k, list] of buckets) {
      if (list.length === 0) continue;
      const m = new THREE.Mesh(mergeGeometries(list, false)!, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      byKey.set(k, m);
    }
    return { g, byKey };
  };
  const walls = group(wallBuckets, masonryMaterial(facadeSurface(), { vertexColors: true, mud: 1.3, tile: FH * 2, streaks: 0.14 }));
  const roofs = group(roofBuckets, masonryMaterial(roofSurface(), { vertexColors: true, side: THREE.DoubleSide }));
  const pieces = new Map<Building, HousePiece>();
  for (const [b, m] of marks) {
    const wm = walls.byKey.get(m.key);
    if (!wm) continue;
    pieces.set(b, { walls: wm, wallStart: m.wallStart, wallCount: m.wallCount, roof: roofs.byKey.get(m.key) ?? null, roofStart: m.roofStart, roofCount: m.roofCount });
  }
  return { walls: walls.g, roofs: roofs.g, pieces };
}

export const TOWN_R = CFG.world.townR;
