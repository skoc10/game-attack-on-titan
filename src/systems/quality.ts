/**
 * Görüntü kalitesi (saf kurallar): çizim çözünürlüğü kare süresine göre kendini ayarlar.
 * Oyun akıcıysa çözünürlük ekranın izin verdiği kadar yükselir (daha net görüntü);
 * takılmaya başlarsa düşer ve takıldığı düzeye bir daha çıkmaz.
 */

/** Çözünürlük çarpanının adımı ve alt sınırı. */
export const RATIO_STEP = 0.25;
export const RATIO_MIN = 1;
/** Bu süreden uzun ortalama kare (ms) takılma sayılır; bundan kısa olan akıcı sayılır. */
export const SLOW_MS = 22;
export const FAST_MS = 17.5;

export interface Quality {
  /** Şu anki çözünürlük çarpanı. */
  ratio: number;
  /** Çıkılabilecek en yüksek çarpan: takılma görülünce o düzeyin altına iner. */
  ceiling: number;
}

/** Son ölçüm aralığının ortalama kare süresine göre yeni çözünürlük. */
export function tuneQuality(q: Quality, avgMs: number): Quality {
  if (avgMs > SLOW_MS && q.ratio > RATIO_MIN) {
    const ratio = Math.max(RATIO_MIN, q.ratio - RATIO_STEP);
    return { ratio, ceiling: ratio };
  }
  if (avgMs < FAST_MS && q.ratio < q.ceiling) return { ratio: Math.min(q.ceiling, q.ratio + RATIO_STEP), ceiling: q.ceiling };
  return q;
}
