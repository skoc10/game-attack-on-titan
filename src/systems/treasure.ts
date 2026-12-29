import type { Rng } from '../core/rng';

/** Hazine haritasının gösterebileceği bir yer. `zone`: 0 Demir Ova, 1 Kalkan Ormanları, 2 Sur Ötesi. */
export interface TreasureSite {
  id: number;
  name: string;
  x: number;
  z: number;
  zone: number;
}

/** Hazinenin adımları: yere git, nöbetçileri temizle, işaret taşlarını yak, gömülü sandığı bul, sandığı aç. */
export type TreasureStep = 'go' | 'guard' | 'stones' | 'dig' | 'chest';
export const TREASURE_STEPS: TreasureStep[] = ['go', 'guard', 'stones', 'dig', 'chest'];

export interface TreasureHunt {
  site: number;
  step: TreasureStep;
  /** Yakılan işaret taşları (0..2). */
  lit: number[];
}
export interface TreasureSave {
  hunt: TreasureHunt | null;
  /** Hazinesi bulunan yerler; hepsi bulununca liste sıfırlanır. */
  done: number[];
  found: number;
}
export const newTreasure = (): TreasureSave => ({ hunt: null, done: [], found: 0 });

export function sanitizeTreasure(raw: unknown): TreasureSave {
  const d = newTreasure();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : -1);
  d.found = Math.max(0, int(r.found));
  if (Array.isArray(r.done)) d.done = [...new Set(r.done.map(int).filter((v) => v >= 0))];
  const h = r.hunt as Record<string, unknown> | null | undefined;
  if (h && typeof h === 'object' && int(h.site) >= 0) {
    const step = TREASURE_STEPS.includes(h.step as TreasureStep) ? (h.step as TreasureStep) : 'go';
    const lit = Array.isArray(h.lit) ? [...new Set(h.lit.map(int).filter((v) => v >= 0 && v < 3))] : [];
    // Nöbetçiler kayda yazılmaz: yarım kalan av nöbetçilerden yeniden başlar.
    d.hunt = { site: int(h.site), step: step === 'guard' ? 'go' : step, lit };
  }
  return d;
}

/** Bir sonraki hazine yeri: hazinesi bulunmamış, çok yakın olmayan en yakın birkaç yerden biri (yoksa en yakını). */
export function pickSite(sites: TreasureSite[], px: number, pz: number, done: number[], roll: number) {
  const open = sites.filter((s) => !done.includes(s.id));
  const pool = open.length > 0 ? open : sites;
  const dist = (s: TreasureSite) => Math.hypot(s.x - px, s.z - pz);
  const near = pool
    .filter((s) => dist(s) > 260 && dist(s) < 1700)
    .sort((a, b) => dist(a) - dist(b))
    .slice(0, 5);
  if (near.length > 0) return near[Math.min(near.length - 1, Math.floor(roll * near.length))];
  return pool.reduce<TreasureSite | null>((a, b) => (!a || dist(b) < dist(a) ? b : a), null);
}

/** Yerin çevresindeki üç işaret taşı ve gömülü sandığın yeri; aynı yer için hep aynıdır. */
export function huntSpots(site: TreasureSite, rng: Rng) {
  const a0 = rng() * Math.PI * 2;
  const stones = [0, 1, 2].map((i) => {
    const a = a0 + (i * Math.PI * 2) / 3 + (rng() - 0.5) * 0.7;
    const r = 26 + rng() * 14;
    return { x: site.x + Math.sin(a) * r, z: site.z + Math.cos(a) * r };
  });
  const b = rng() * Math.PI * 2;
  const rr = 6 + rng() * 10;
  return { stones, chest: { x: site.x + Math.sin(b) * rr, z: site.z + Math.cos(b) * rr } };
}

/** Kazılacak yere uzaklığın sıcak–soğuk ipucu. */
export function heat(d: number) {
  return d < 5 ? 'Çok sıcak — burayı kaz!' : d < 11 ? 'Sıcak' : d < 22 ? 'Ilık' : d < 40 ? 'Soğuk' : 'Buz gibi — uzaklaştın';
}

export type LootId = 'coins' | 'xp' | 'needle' | 'knives' | 'medic' | 'spears' | 'flares' | 'gear' | 'map' | 'power';
export interface Loot {
  id: LootId;
  n: number;
}
const LOOT: { id: LootId; w: number; n: [number, number] }[] = [
  { id: 'coins', w: 3, n: [160, 320] },
  { id: 'xp', w: 2, n: [90, 180] },
  { id: 'needle', w: 2.5, n: [1, 1] },
  { id: 'knives', w: 2, n: [4, 6] },
  { id: 'medic', w: 1.5, n: [2, 3] },
  { id: 'spears', w: 2, n: [3, 4] },
  { id: 'flares', w: 1, n: [2, 3] },
  { id: 'gear', w: 1, n: [1, 1] },
  { id: 'map', w: 1.2, n: [1, 1] },
  { id: 'power', w: 1.4, n: [25, 40] },
];
export const LOOT_IDS = LOOT.map((l) => l.id);

/** Sandıktan her zaman birbirinden farklı üç şey çıkar; uzak bölgelerin ganimeti daha boldur. */
export function rollLoot(rng: Rng, zone: number): Loot[] {
  const pool = [...LOOT];
  const out: Loot[] = [];
  const mult = 1 + zone * 0.35;
  while (out.length < 3) {
    let r = rng() * pool.reduce((s, l) => s + l.w, 0);
    let i = 0;
    while (i < pool.length - 1 && r >= pool[i].w) r -= pool[i++].w;
    const l = pool.splice(i, 1)[0];
    const n = l.n[0] + rng() * (l.n[1] - l.n[0]);
    out.push({ id: l.id, n: l.id === 'coins' || l.id === 'xp' || l.id === 'power' ? Math.round((n * mult) / 5) * 5 : Math.round(n) });
  }
  return out;
}
