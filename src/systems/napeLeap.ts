/**
 * Nişanlı ense atlayışı (çene devleri): kırmızı imlecin gösterdiği yere yay çizerek atlar,
 * yayın tepesinde hedefin ensesine yönelir. Tutturma şansı her zaman yarı yarıyadır.
 */
export const NAPE_LEAP = { chance: 0.5, min: 12, max: 95, cost: 7, cd: 2.2, speed: 62 } as const;

/** Ense tuttu mu: `roll` 0..1. */
export const napeHits = (roll: number) => roll < NAPE_LEAP.chance;

/** Bu uzaklığa nişanlı atlanır mı (çok yakın ve çok uzakta sıradan zıplayış). */
export const canLeapTo = (dist: number) => dist >= NAPE_LEAP.min && dist <= NAPE_LEAP.max;

/** Uçuş süresi ve yayın hedefin üstüne çıktığı yükseklik. */
export function leapPlan(dist: number, bodyH: number) {
  return { time: Math.max(0.55, Math.min(1.7, dist / NAPE_LEAP.speed)), rise: bodyH * 0.8 + dist * 0.22 };
}

/**
 * Yayın `u` (0..1) anındaki yüksekliği: `from`dan kalkar, tepeden geçip `to`ya iner.
 * Tepe yolun ikinci yarısındadır: önce hedefin üstüne çıkılır, sonra dik inilir.
 */
export function leapHeight(from: number, to: number, rise: number, u: number) {
  const k = Math.max(0, Math.min(1, u));
  const w = Math.pow(k, 1.35);
  return from + (to - from) * k + rise * 4 * w * (1 - w);
}
