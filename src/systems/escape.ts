/**
 * Baskın açılışındaki kaçış koşusunun kuralları (oyundan bağımsız): avcı kendiliğinden koşar, tehlike bir yandan
 * ya da yukarıdan gelir; vaktinde doğru tuşa basılırsa sıyrılır. Görüntüsü `world/intro.ts`tedir.
 */
export type Side = 'left' | 'right' | 'top';
export type DodgeKey = 'A' | 'S' | 'D';

/** Tehlikenin geldiği yana göre kurtaran tuş: soldan gelirse sağa (D), sağdan gelirse sola (A) kaçılır, yukarıdan gelirse eğilinir (S). */
export const DODGE: Record<Side, DodgeKey> = { left: 'D', right: 'A', top: 'S' };

export const ESCAPE = {
  /** Koşunun hızı (m/sn). */
  speed: 11.5,
  /** İlk tehlikeye ve son tehlikeden çıkışa kadar geçen süre (sn). */
  first: 2.6,
  tail: 1.7,
  /** Tuşun ekrana gelmesiyle darbenin inmesi arasındaki süre: ilk ve son tehlikede (sn). Arası kısalarak gider. */
  lead: [1.35, 0.9],
  /** İki tehlikenin arası: ilkinde ve sonuncuda (sn). Her zaman `lead`den uzundur ki iki tuş üst üste binmesin. */
  gap: [2.1, 1.5],
  /** Her isabet canın bu payını götürür; can bu payın altına inmez (açılışta ölünmez). */
  hit: 0.17,
  floor: 0.35,
  /** Bu kadar isabet alan yakalanır: kaçış biter, dövüş hemen başlar. */
  caught: 3,
} as const;

export interface Beat {
  /** Darbenin indiği an (sn) ve o anda koşulan yol (m). */
  t: number;
  s: number;
  side: Side;
  lead: number;
}

/** `n` tehlikelik bir koşu kurar: yönler rastgeledir, aynı yön üst üste üç kez gelmez ve ilk üçünde her yön bir kez görülür. */
export function planBeats(n: number, rnd: () => number = Math.random): Beat[] {
  const all: Side[] = ['left', 'right', 'top'];
  const first = [...all];
  for (let i = first.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [first[i], first[j]] = [first[j], first[i]];
  }
  const out: Beat[] = [];
  let t = 0;
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) : 0;
    t += i === 0 ? ESCAPE.first : ESCAPE.gap[0] + (ESCAPE.gap[1] - ESCAPE.gap[0]) * u;
    let side = first[i] ?? all[Math.floor(rnd() * 3)];
    if (i >= 2 && out[i - 1].side === side && out[i - 2].side === side) side = all[(all.indexOf(side) + 1 + Math.floor(rnd() * 2)) % 3];
    out.push({ t, s: t * ESCAPE.speed, side, lead: ESCAPE.lead[0] + (ESCAPE.lead[1] - ESCAPE.lead[0]) * u });
  }
  return out;
}

/** Koşunun toplam süresi (sn) ve yolu (m). */
export const runTime = (beats: Beat[]) => beats[beats.length - 1].t + ESCAPE.tail;
export const runLength = (beats: Beat[]) => runTime(beats) * ESCAPE.speed;

export type EscapeEvent =
  /** Tuş ekrana geldi. */
  | { type: 'warn'; i: number }
  /** Tuşa basıldı: `ok` doğruysa avcı sıyrılmaya başlar. */
  | { type: 'answer'; i: number; ok: boolean }
  /** Darbe indi: `ok` ise boşa gitti. */
  | { type: 'impact'; i: number; ok: boolean }
  | { type: 'caught' }
  | { type: 'done' };

export class EscapeRun {
  t = 0;
  misses = 0;
  over = false;
  /** Sıradaki tehlike. */
  i = 0;
  private warned = false;
  private answer: boolean | null = null;

  constructor(readonly beats: Beat[]) {}

  /** Koşulan yol (m). */
  get s() {
    return this.t * ESCAPE.speed;
  }

  /** Ekranda beklenen tuş: hangi yandan geldiği, kalan sürenin payı (1 yeni geldi, 0 indi) ve verilen cevap; yoksa null. */
  get prompt(): { side: Side; key: DodgeKey; left: number; answer: boolean | null } | null {
    const b = this.beats[this.i];
    if (this.over || !b || !this.warned) return null;
    return { side: b.side, key: DODGE[b.side], left: Math.max(0, Math.min(1, (b.t - this.t) / b.lead)), answer: this.answer };
  }

  /** `key`: bu karede basılan tuş. Tuş ekrana gelmeden basılanlar sayılmaz; her tehlikede ilk basış geçerlidir. */
  tick(dt: number, key: DodgeKey | null): EscapeEvent[] {
    if (this.over) return [];
    const ev: EscapeEvent[] = [];
    const b = this.beats[this.i];
    if (b && this.warned && this.answer === null && key) {
      this.answer = key === DODGE[b.side];
      ev.push({ type: 'answer', i: this.i, ok: this.answer });
    }
    this.t += dt;
    if (b && !this.warned && this.t >= b.t - b.lead) {
      this.warned = true;
      ev.push({ type: 'warn', i: this.i });
    }
    if (b && this.t >= b.t) {
      const ok = this.answer === true;
      ev.push({ type: 'impact', i: this.i, ok });
      this.i += 1;
      this.warned = false;
      this.answer = null;
      if (!ok && ++this.misses >= ESCAPE.caught) {
        this.over = true;
        ev.push({ type: 'caught' });
        return ev;
      }
    }
    if (!this.beats[this.i] && this.t >= runTime(this.beats)) {
      this.over = true;
      ev.push({ type: 'done' });
    }
    return ev;
  }
}

/** İsabetten sonra kalan can: açılışta avcı ölmez. */
export const hurtHp = (hp: number, max: number) => Math.max(Math.min(hp, max * ESCAPE.floor), hp - max * ESCAPE.hit);
