/**
 * Kılıç takımı: elde bir çift, belde yedekler. Eldeki kılıç belli sayıda kesikten sonra kırılır,
 * yedek varsa kınından sıradaki çekilir; yedek kalmayınca elde yalnızca kırık kabza kalır.
 */
export interface SwordSet {
  /** Eldeki kılıcın kalan kesiği (0: kırık). */
  edge: number;
  /** Belde duran, hiç kullanılmamış kılıç sayısı. */
  spare: number;
}

/** `n` kesik harcar. Biten kılıç kırılır, yedek varsa sıradaki ele geçer. Kırılan kılıç sayısını döner. */
export function wearSwords(s: SwordSet, max: number, n = 1) {
  let broke = 0;
  for (let i = 0; i < n && s.edge > 0; i++) {
    s.edge -= 1;
    if (s.edge > 0) continue;
    broke++;
    if (s.spare > 0) {
      s.spare -= 1;
      s.edge = max;
    }
  }
  return broke;
}

/** Bütün kılıçlarda kalan kesik. */
export const swordEdges = (s: SwordSet, max: number) => s.edge + s.spare * max;
/** Kırılmamış kılıç sayısı (eldeki dahil). */
export const swordsLeft = (s: SwordSet) => s.spare + (s.edge > 0 ? 1 : 0);

/** Göstergedeki kılıçlar, eldeki en başta: her birinin doluluğu (0..1). Kırılanlar sonda 0 olarak durur. */
export function swordBars(s: SwordSet, max: number, count: number) {
  const out = [Math.max(0, Math.min(1, s.edge / max))];
  for (let i = 0; i < count - 1; i++) out.push(i < s.spare ? 1 : 0);
  return out;
}
