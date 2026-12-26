/**
 * Devlerin insansı hareketleri (saf kurallar): yürürken dizin bükülmesi ve tepinme (zıplayıp yere inme) eğrisi.
 */

/** Tepinmede ayakların yerden kesildiği ve yere indiği an (0..1 arası sıçrayış zamanı). */
export const HOP_OFF = 0.28;
export const HOP_LAND = 0.78;

/**
 * Yürüyüş döngüsünde dizlerin bükülmesi [sol, sağ] (radyan). İnsan yürüyüşündeki gibi diz en çok,
 * bacak geriden öne savrulurken bükülür; yere basan bacak neredeyse düzdür.
 */
export function kneeFlex(phase: number): [number, number] {
  const c = Math.cos(phase);
  const f = (x: number) => 0.1 + Math.max(0, x) * 0.95;
  return [f(-c), f(c)];
}

/**
 * Tepinmenin `u` (0..1) anındaki duruşu: `y` yerden yükseklik (0..1, tepe 1), `crouch` çömelme (0..1),
 * `air` ayaklar yerden kesik mi. Önce çömelir, sıçrar, inince dizleriyle karşılar.
 */
export function hopPose(u: number): { y: number; crouch: number; air: boolean } {
  if (u < HOP_OFF) return { y: 0, crouch: Math.sin((u / HOP_OFF) * Math.PI * 0.5), air: false };
  if (u < HOP_LAND) {
    const a = (u - HOP_OFF) / (HOP_LAND - HOP_OFF);
    return { y: 4 * a * (1 - a), crouch: 0.25, air: true };
  }
  const b = Math.min(1, (u - HOP_LAND) / (1 - HOP_LAND));
  return { y: 0, crouch: 1 - b, air: false };
}

/** Yürüyüşten koşuya geçiş (0 yürüyüş, 1 tam koşu): hız `walk`ı aştıkça artar, `sprint`te dolar. */
export function runBlend(speed: number, walk: number, sprint: number): number {
  if (sprint <= walk) return speed > walk ? 1 : 0;
  return Math.max(0, Math.min(1, (speed - walk * 0.85) / (sprint - walk * 0.85)));
}

/** Yere inişte dizlerin darbeyi karşılaması: `u` (0..1) iniş zamanı; hızla çömelir (tepe 1), yavaşça doğrulur. */
export function landCrouch(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return u < 0.25 ? Math.sin((u / 0.25) * Math.PI * 0.5) : 0.5 + 0.5 * Math.cos(((u - 0.25) / 0.75) * Math.PI);
}
