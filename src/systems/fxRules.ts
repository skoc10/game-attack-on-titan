/** Parçacık türleri (saf kurallar): her tür kendi biçimi, ışığı ve hareketiyle çizilir. */
export const KIND = {
  /** Yumuşak ışıltı (buğu, büyü, köz). */
  glow: 0,
  /** Hızı yönünde uzayan kıvılcım. */
  spark: 1,
  /** Işık alan duman, toz ve buhar öbeği. */
  smoke: 2,
  /** Alev: beyazdan turuncuya, sonra kurum dumanına döner. */
  flame: 3,
  /** Kan damlası: düşer, yerde iz bırakır. */
  blood: 4,
  /** Taş, sıva, tahta parçası: düşer, seker. */
  chunk: 5,
  /** Süzülen yaprak. */
  leaf: 6,
  /** İnce buhar: arkasını gösteren, hızla dağılan seyrek duman. */
  mist: 7,
} as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

/** Öbek olarak çizilen, açılarak yayılan türler. */
export const isPuff = (k: Kind) => k === KIND.smoke || k === KIND.flame || k === KIND.mist;

/**
 * Verilen renge ve hareketine göre parçacığın türü. `rise` dikey ivmedir: eksi değerler ağır, düşen
 * parçacıklardır. `size` verilmemişse (undefined) küçük varsayılan parçacıktır.
 */
export function particleKind(color: number, rise: number, size?: number): Kind {
  const r = ((color >> 16) & 255) / 255;
  const g = ((color >> 8) & 255) / 255;
  const b = (color & 255) / 255;
  const max = Math.max(r, g, b);
  const sat = max - Math.min(r, g, b);
  const plain = size === undefined;
  const red = r > 0.6 && g < 0.42 && b < 0.36 && r - Math.max(g, b) > 0.4;
  // Koyu ya da pembeye çalan kırmızı kandır; turuncuya çalan parlak kırmızı (öfke, fişek) ışık saçar.
  if (red && (rise < 0 || (plain && rise <= 2 && (r < 0.9 || b > 0.25)))) return KIND.blood;
  if (g > r && g > b && max < 0.62) return KIND.leaf;
  // Soluk, ışıksız renkler: ağır olanı moloz, hafifi toz ya da buhar. Yükselen iri beyaz öbek de buhardır.
  const dull = (max < 0.97 && (sat < 0.24 || max < 0.6)) || (sat < 0.06 && rise > 0 && !plain);
  if (dull) return rise < -3 ? KIND.chunk : KIND.smoke;
  const fire = r > 0.95 && g > 0.45 && g < 0.86 && b < 0.45;
  if (fire && rise >= 3 && !plain) return KIND.flame;
  if (!plain && size > 1) return KIND.glow;
  return KIND.spark;
}

/** Türün fiziksel özellikleri: `drag` hava direnci (1/sn), `size` boy çarpanı, `ground` yere değer mi. */
export const KIND_PHYS: Record<Kind, { drag: number; size: number; ground: boolean }> = {
  [KIND.glow]: { drag: 1.8, size: 0.62, ground: false },
  [KIND.spark]: { drag: 1.5, size: 0.055, ground: false },
  [KIND.smoke]: { drag: 1.9, size: 1.25, ground: false },
  [KIND.flame]: { drag: 2.4, size: 1.3, ground: false },
  [KIND.blood]: { drag: 0.7, size: 0.13, ground: true },
  [KIND.chunk]: { drag: 0.5, size: 0.26, ground: true },
  [KIND.leaf]: { drag: 2.2, size: 0.34, ground: true },
  [KIND.mist]: { drag: 0.9, size: 1.25, ground: false },
};

/** Dev kanı yerde kalmaz: iner inmez tütmeye başlar, `min`–`max` saniyede buharlaşıp uçar. `puff`: iki tütüş arası (sn). */
export const BLOOD = { min: 2, max: 3, puff: 0.3 };

/**
 * Yerdeki izin görünürlüğü (1 taze, 0 yok). Kan ömrünün ilk üçte birinde durur, kalanında kuruyup uçar;
 * yanık ve çatlak son 8 saniyede solar.
 */
export function stainFade(blood: boolean, t: number, life: number) {
  return Math.min(1, Math.max(0, (life - t) / (blood ? life * 0.67 : 8)));
}
