import { TRIAL_IDS, type TrialDef, type TrialId } from '../data/trials';
import { TITAN_IDS, type TitanId } from '../data/titans';

export type Grade = 'S' | 'A' | 'B' | 'C';
export const GRADES: Grade[] = ['C', 'B', 'A', 'S'];

export interface TrialBest {
  score: number;
  grade: Grade;
  time: number;
}

/** Kayda yazılan baskın durumu: her baskının en iyi sonucu ve açılmamış sandıklar (tahta, demir, altın). */
export interface TrialSave {
  best: Partial<Record<TrialId, TrialBest>>;
  chests: [number, number, number];
}

export function newTrialSave(): TrialSave {
  return { best: {}, chests: [0, 0, 0] };
}

export interface TrialRun {
  /** Geçen süre (sn). */
  time: number;
  /** Oyuncu kaç kez düştü. */
  deaths: number;
  /** Korunan şeyin (gemi, sur) kalan sağlamlığı, 0–1; korunacak bir şey yoksa 1. */
  integrity: number;
}

/**
 * Baskın puanı: %40 bitirmek, %35 hız (hedef sürede tam; hedefin 2,5 katında sıfır), %25 korunan şeyin sağlamlığı;
 * her düşüş tam puanın %12'sini götürür. En az tam puanın %10'u verilir.
 */
export function trialScore(def: Pick<TrialDef, 'base' | 'par'>, run: TrialRun) {
  const speed = Math.min(1, Math.max(0, 1 - (run.time - def.par) / (def.par * 1.5)));
  const kept = Math.min(1, Math.max(0, run.integrity));
  const ratio = 0.4 + 0.35 * speed + 0.25 * kept - 0.12 * Math.max(0, run.deaths);
  return Math.round(def.base * Math.max(0.1, ratio));
}

/** Puanın tam puana oranına göre derece. */
export function gradeOf(score: number, base: number): Grade {
  const r = score / base;
  return r >= 0.9 ? 'S' : r >= 0.72 ? 'A' : r >= 0.5 ? 'B' : 'C';
}

/** Dereceye göre kazanılan sandık sayısı. */
export function chestCount(grade: Grade) {
  return grade === 'S' ? 3 : grade === 'A' ? 2 : 1;
}

/** Dereceye göre av puanı ve XP: ödülün puan oranı kadarı. */
export function trialReward(def: Pick<TrialDef, 'base' | 'coins' | 'xp'>, score: number) {
  const r = score / def.base;
  return { coins: Math.round((def.coins * r) / 10) * 10, xp: Math.round((def.xp * r) / 10) * 10 };
}

export type Loot =
  | { kind: 'spear'; n: number }
  | { kind: 'sargi'; n: number }
  | { kind: 'flare'; n: number }
  | { kind: 'coin'; n: number }
  | { kind: 'needle'; n: number; form: TitanId };

const AMOUNT = {
  spear: [2, 3, 4],
  sargi: [1, 2, 2],
  flare: [1, 2, 3],
  coin: [150, 400, 900],
} as const;

/**
 * Sandığın içinden çıkanlar. Tahta sandıktan iki, demirden üç, altından dört çeşit eşya çıkar;
 * demir sandıkta dev iğnesi çıkabilir, altın sandıkta mutlaka çıkar. `rng` 0–1 arası sayı üretir.
 */
export function rollChest(tier: 0 | 1 | 2, rng: () => number = Math.random): Loot[] {
  const pool: Loot['kind'][] = ['spear', 'sargi', 'flare', 'coin'];
  if (tier === 1) pool.push('needle');
  const out: Loot[] = [];
  const needle = (): Loot => ({ kind: 'needle', n: 1, form: TITAN_IDS[Math.min(TITAN_IDS.length - 1, Math.floor(rng() * TITAN_IDS.length))] });
  if (tier === 2) out.push(needle());
  const picks = tier === 2 ? 3 : tier + 2;
  for (let i = 0; i < picks && pool.length > 0; i++) {
    const kind = pool.splice(Math.min(pool.length - 1, Math.floor(rng() * pool.length)), 1)[0];
    out.push(kind === 'needle' ? needle() : { kind, n: AMOUNT[kind][tier] });
  }
  return out;
}

/** Yeni sonuç eskisinden iyiyse onu, değilse eskisini döner. */
export function betterBest(old: TrialBest | undefined, now: TrialBest) {
  return !old || now.score > old.score ? now : old;
}

export function sanitizeTrials(raw: unknown): TrialSave {
  const d = newTrialSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const ch = Array.isArray(r.chests) ? r.chests : [];
  for (let i = 0; i < 3; i++) {
    const n = ch[i];
    d.chests[i] = typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(99, Math.floor(n))) : 0;
  }
  const best = (r.best ?? {}) as Record<string, Record<string, unknown> | undefined>;
  for (const id of TRIAL_IDS) {
    const b = best[id];
    if (!b || typeof b !== 'object') continue;
    const score = typeof b.score === 'number' && Number.isFinite(b.score) ? Math.max(0, Math.floor(b.score)) : 0;
    const time = typeof b.time === 'number' && Number.isFinite(b.time) ? Math.max(0, Math.floor(b.time)) : 0;
    const grade = (GRADES as unknown[]).includes(b.grade) ? (b.grade as Grade) : 'C';
    if (score > 0) d.best[id] = { score, grade, time };
  }
  return d;
}
