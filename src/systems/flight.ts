/** Kancayla uçuşun görüntü kuralları (saf): kalkış çekimi, zamanın ağırlaşması, hız hissi ve telin dalgası. */
export const FLIGHT = {
  /** Kalkış çekimi (gerçek saniye): toplam süre ve sonunda oyuncu kamerasına dönüş payı. */
  shot: 1.25,
  back: 0.42,
  /** Çekimin başında zamanın akışı ve olağan hıza döndüğü an. */
  slow: 0.55,
  slowUntil: 0.42,
  /** Çekim en az bu aralıklarla gelir: yerden kalkarken ve havada kanca değiştirirken (sn). */
  groundGap: 6,
  airGap: 18,
  /** Bu kadar yakında düşman dev varken ya da tutunma noktası bu kadar yakındayken çekim yapılmaz (m). */
  foe: 32,
  minDist: 18,
  /** Hız hissi bu hızda başlar, şu hızda doruğa çıkar (m/sn). */
  from: 14,
  full: 50,
  /** Yerden kancalanınca ayakların itişi: yukarı hız (m/sn). */
  hop: 5.5,
  /** Kancanın ucu bu hızla gider (m/sn) ve bırakılınca bu sürede geri sarılır (sn). */
  hookSpeed: 380,
  rewind: 0.22,
} as const;

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** Bu kanca atışı kalkış çekimiyle gösterilsin mi. `since`: son çekimden beri geçen süre, `foe`: en yakın düşmanın uzaklığı. */
export function takeoffShot(o: { grounded: boolean; since: number; foe: number; dist: number }) {
  return o.dist >= FLIGHT.minDist && o.foe > FLIGHT.foe && o.since >= (o.grounded ? FLIGHT.groundGap : FLIGHT.airGap);
}

/** Çekimin `t`. saniyesinde zamanın akışı. */
export function shotTime(t: number) {
  if (t < 0 || t >= FLIGHT.shot) return 1;
  return FLIGHT.slow + (1 - FLIGHT.slow) * ease(clamp01((t - FLIGHT.slowUntil) / 0.35));
}

/** Çekim kamerasının ağırlığı: 1 tamamen çekim, 0 oyuncunun kamerası. */
export function shotWeight(t: number) {
  if (t < 0 || t >= FLIGHT.shot) return 0;
  return 1 - ease(clamp01((t - (FLIGHT.shot - FLIGHT.back)) / FLIGHT.back));
}

/** Hız hissi 0..1: kenarlardaki bulanıklık ve rüzgâr titremesi. */
export const rush = (speed: number) => ease(clamp01((speed - FLIGHT.from) / (FLIGHT.full - FLIGHT.from)));

/** Telin `u` (0 bel, 1 uç) noktasının yana kaçması (m): atılınca kırbaç gibi dalgalanır, gerildikçe durulur. */
export function ropeWave(u: number, age: number, len: number) {
  const amp = Math.min(0.85, len * 0.022) * Math.exp(-age * 5.5);
  return Math.sin(Math.PI * u) * Math.sin(u * len * 0.42 - age * 34) * amp;
}
