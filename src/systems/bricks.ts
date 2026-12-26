/**
 * Delinebilen yıkık evler (saf kurallar): ev duvarları küp tuğlalardan örülür;
 * bir darbe yalnızca değdiği yerdeki tuğlaları söker, evin kalanı ayakta kalır.
 */

/** Bir tuğlanın kenarı (m). */
export const BRICK = 1.6;

export interface Brick {
  x: number;
  y: number;
  z: number;
  alive: boolean;
}

/**
 * Merkezi (cx, cz) olan, `w` x `d` metrelik, `rows` sıra yüksekliğinde çatısız bir evin duvar tuğlaları.
 * Üst sıralar yer yer eksiktir (yıkık görünüm): `rng` 0..1 arası sayı verir.
 */
export function houseBricks(cx: number, cz: number, w: number, d: number, rows: number, base: number, rng: () => number): Brick[] {
  const nx = Math.max(3, Math.round(w / BRICK));
  const nz = Math.max(3, Math.round(d / BRICK));
  const out: Brick[] = [];
  const column = (ix: number, iz: number) => {
    // Her sütunun tepesinden 0-2 tuğla eksik.
    const top = rows - Math.floor(rng() * 3);
    for (let r = 0; r < top; r++) {
      out.push({ x: cx + (ix - (nx - 1) / 2) * BRICK, y: base + (r + 0.5) * BRICK, z: cz + (iz - (nz - 1) / 2) * BRICK, alive: true });
    }
  };
  for (let ix = 0; ix < nx; ix++) {
    column(ix, 0);
    column(ix, nz - 1);
  }
  for (let iz = 1; iz < nz - 1; iz++) {
    column(0, iz);
    column(nx - 1, iz);
  }
  return out;
}

/** Darbenin gücüne (vuruş yarıçapı, m) göre açılan deliğin yarıçapı: güçlü darbe daha büyük delik açar. */
export function holeRadius(power: number) {
  return Math.min(7, Math.max(1.4, power * 0.45));
}

/**
 * (x, z) çevresinde `r` yarıçaplı, y0..y1 yükseklik aralığındaki tuğlaları söker.
 * Sökülen tuğlaların sıra numaralarını döner; öbür tuğlalara dokunmaz.
 */
export function breakBricks(list: Brick[], x: number, z: number, r: number, y0: number, y1: number): number[] {
  const hit: number[] = [];
  const rr = (r + BRICK * 0.5) ** 2;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b.alive || b.y < y0 - BRICK * 0.5 || b.y > y1 + BRICK * 0.5) continue;
    const dx = b.x - x;
    const dz = b.z - z;
    if (dx * dx + dz * dz > rr) continue;
    b.alive = false;
    hit.push(i);
  }
  return hit;
}
