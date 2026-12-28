/**
 * Yıkıp dökme: devler avına ulaşmak için göğe sıçrayıp üstüne çakılır, ağacı kökünden söküp fırlatır,
 * önündeki evi yumruklayıp molozunu savurur. Buradaki kurallar yalnızca sayılardır.
 */
export interface Pound {
  /** Sıçrayışın tepesi (m, kalktığı yerden). */
  rise: number;
  /** En çok bu kadar uzağa atılır (m). */
  reach: number;
  /** İki sıçrayış arası (sn). */
  cd: [number, number];
  /** Avı yokken de çevresindeki evlere ve ağaçlara çakılır. */
  wild?: boolean;
}

export const RAMPAGE = {
  /** Sıçramadan önce çömelme süresi (sn): görüp kaçmak için. */
  crouch: 0.6,
  /** İnişte yerçekimi bu kadar kat artar: dev süzülmez, çakılır. */
  plunge: 1.9,
  /** Bu kadar yakındaki ava sıçramaz (m). */
  near: 14,
  /** Ağaç fırlatma: en küçük dev boyu, menzil, bekleme, söküp kaldırma süresi. */
  hurl: { minH: 9, range: [28, 120] as [number, number], cd: [11, 19] as [number, number], wind: 1.55, lift: 0.55 },
  /** Ev yumruklama: en küçük dev boyu, avın en çok uzaklığı, bekleme. */
  bash: { minH: 7, range: 85, cd: [7, 13] as [number, number] },
  /** Bu boydan iri devler kovalarken önündeki ağaçları devirir. */
  treesH: 13,
  /** Boşta gezen anormal bu kadar yakındaki evlere ve ağaçlara çakılır; oyuncu bundan uzaksa uğraşmaz (m). */
  wild: { look: 62, seen: 330 },
};

/** Çakılmanın kırdığı alanın yarıçapı. */
export const poundRadius = (h: number) => 3.5 + h * 0.75;

/**
 * Sıçrayışın yayı: (dx, dz) uzaktaki, `dy` m yukarıdaki yere `rise` m tepeden geçerek iner.
 * Çıkışta `g`, inişte `g × plunge` çeker. Hız bileşenleri ve toplam süre döner.
 */
export function poundArc(dx: number, dz: number, dy: number, rise: number, g: number) {
  const top = Math.max(rise, dy + 4);
  const vy = Math.sqrt(2 * g * top);
  const up = vy / g;
  const down = Math.sqrt((2 * (top - dy)) / (g * RAMPAGE.plunge));
  const T = up + down;
  return { vx: dx / T, vy, vz: dz / T, T, up };
}

export type Move = 'pound' | 'hurl' | 'bash' | null;

export interface Scene {
  h: number;
  /** Ava uzaklık ve avın yerden yüksekliği (m). */
  dist: number;
  dy: number;
  /** Sıçrayabiliyorsa erimi (yoksa 0) ve sıçramaya hazır mı. */
  pound: number;
  poundReady: boolean;
  throwReady: boolean;
  /** Elinin altında sökülecek ağaç, yıkılacak ev var mı. */
  tree: boolean;
  house: boolean;
}

/** Uzaktaki avına ne yapacağını seçer: önce sıçrar, sonra ağaç söker, en son evi yumruklar. */
export function pickMove(s: Scene): Move {
  if (s.pound > 0 && s.poundReady && s.dist > RAMPAGE.near && s.dist < s.pound && s.dy < s.h * 3) return 'pound';
  const H = RAMPAGE.hurl;
  if (s.tree && s.throwReady && s.h >= H.minH && s.dist > H.range[0] && s.dist < H.range[1]) return 'hurl';
  const B = RAMPAGE.bash;
  if (s.house && s.throwReady && s.h >= B.minH && s.dist > s.h && s.dist < B.range) return 'bash';
  return null;
}

/** Çakılmanın `d` m ötedeki ava vuruşu (0..1): ortada tam, kenarda üçte bir; dışında ya da çok yukarıda sıfır. */
export function poundHit(d: number, dy: number, h: number) {
  const r = poundRadius(h);
  if (d > r || dy > h * 0.55) return 0;
  return 1 - (d / r) * 0.66;
}

/** Devrilen ağacın açısı ve hızı bir adım ilerler (ters sarkaç gibi hızlanır); yere değince `down`. */
export function fallStep(a: number, w: number, dt: number, h: number) {
  const nw = w + ((9 * 1.5) / Math.max(4, h)) * Math.sin(Math.max(0.05, a)) * dt * 2.2;
  const na = a + nw * dt;
  const end = Math.PI / 2 - 0.05;
  return na >= end ? { a: end, w: 0, down: true } : { a: na, w: nw, down: false };
}
