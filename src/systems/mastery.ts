import type { Ability, FormId } from '../data/titans';

/**
 * Dev ustalığı: bir formla ne kadar çok ısırır ve güç kullanırsan o formun ustalık puanı o kadar artar.
 * Her ustalık seviyesi o formun bütün darbelerini sertleştirir ve bir güç puanı verir;
 * güç puanları Dev Güçleri sayfasında (L) o formun güçlerini açar.
 */
export type PowerNode = 'ozel' | 'q' | 'e' | 'vur' | 'deri' | 'soluk';
export const POWER_NODES: PowerNode[] = ['ozel', 'vur', 'q', 'e', 'deri', 'soluk'];

export interface PowerDef {
  id: PowerNode;
  name: string;
  desc: string;
  cost: number;
  /** Önce açılması gereken güç. */
  req: PowerNode | null;
}

/** Güçlendirilmiş Q/E: bekleme süresi ve etki çarpanı. */
export const UPGRADED = { cd: 0.7, power: 1.35 };
export const NODE_EFFECT = { vur: 1.15, deri: 0.8, soluk: 0.78 };

export const POWERS: Record<PowerNode, PowerDef> = {
  ozel: { id: 'ozel', name: 'Özel Güç', desc: 'Formun kendine özgü üçüncü gücü (X)', cost: 2, req: null },
  vur: { id: 'vur', name: 'Sert Darbe', desc: 'Yumruk, tekme, ısırık ve ezme %15 sert vurur', cost: 1, req: null },
  q: { id: 'q', name: 'Q Ustalığı', desc: 'Q gücü %35 kuvvetli, beklemesi %30 kısa', cost: 2, req: 'vur' },
  e: { id: 'e', name: 'E Ustalığı', desc: 'E gücü %35 kuvvetli, beklemesi %30 kısa', cost: 2, req: 'vur' },
  deri: { id: 'deri', name: 'Kalın Deri', desc: 'Gelen darbeler barı %20 az azaltır', cost: 2, req: null },
  soluk: { id: 'soluk', name: 'Uzun Soluk', desc: 'Dev barı %22 yavaş biter', cost: 3, req: 'deri' },
};

export const MAX_MASTERY = 15;
/** Her ustalık seviyesinin hasara katkısı. */
export const MASTERY_STEP = 0.03;

/** Kazanılan ustalık puanları: ısırık en çok, güçler sonra, sıradan yumruk en az. */
export const MASTERY_GAIN = { bite: 10, power: 5, punch: 2, kick: 3, leap: 12, kill: 12, devour: 60 } as const;

export interface MasterySave {
  mastery: Partial<Record<FormId, number>>;
  powers: Partial<Record<FormId, PowerNode[]>>;
}

/** `level` seviyesine ulaşmak için gereken toplam puan. */
export function masteryNeed(level: number) {
  return 15 * level * (level + 1);
}

export function masteryLevel(points: number) {
  let l = 0;
  while (l < MAX_MASTERY && points >= masteryNeed(l + 1)) l++;
  return l;
}

/** Seviyenin hasar çarpanı. */
export function masteryMult(points: number) {
  return 1 + MASTERY_STEP * masteryLevel(points);
}

/** Formun ustalık puanını artırır; atlanan seviye sayısını döner. */
export function addMastery(s: MasterySave, form: FormId, amount: number) {
  const had = s.mastery[form] ?? 0;
  const now = Math.min(masteryNeed(MAX_MASTERY), had + Math.max(0, amount));
  s.mastery[form] = now;
  return masteryLevel(now) - masteryLevel(had);
}

export function hasPower(s: MasterySave, form: FormId, node: PowerNode) {
  return (s.powers[form] ?? []).includes(node);
}

/** Formun harcanmamış güç puanı: ulaşılan seviye eksi açılan güçlerin bedeli. */
export function powerPoints(s: MasterySave, form: FormId) {
  const spent = (s.powers[form] ?? []).reduce((n, id) => n + POWERS[id].cost, 0);
  return masteryLevel(s.mastery[form] ?? 0) - spent;
}

export function canUnlock(s: MasterySave, form: FormId, node: PowerNode) {
  const d = POWERS[node];
  return !hasPower(s, form, node) && (d.req === null || hasPower(s, form, d.req)) && powerPoints(s, form) >= d.cost;
}

export function unlockPower(s: MasterySave, form: FormId, node: PowerNode) {
  if (!canUnlock(s, form, node)) return false;
  s.powers[form] = [...(s.powers[form] ?? []), node];
  return true;
}

/** Ustalaşılmış güç: etkisi artar, beklemesi kısalır. */
export function upgradeAbility(a: Ability): Ability {
  const k = UPGRADED.power;
  const b = { ...a, cd: a.cd * UPGRADED.cd };
  if (b.kind === 'stun') {
    b.radius *= k;
    b.stun *= k;
  } else if (b.kind === 'buff') {
    b.dur *= k;
    b.mult = 1 + (b.mult - 1) * k;
  } else if (b.kind !== 'load') b.dmg *= k;
  return b;
}

/** Kayıttaki ustalık alanlarını temizler: bilinmeyen form ve güç atılır, puanı yetmeyen güç sayılmaz. */
export function sanitizeMastery(raw: { mastery?: unknown; powers?: unknown }, forms: readonly FormId[]): MasterySave {
  const out: MasterySave = { mastery: {}, powers: {} };
  const m = (raw.mastery && typeof raw.mastery === 'object' ? raw.mastery : {}) as Record<string, unknown>;
  const p = (raw.powers && typeof raw.powers === 'object' ? raw.powers : {}) as Record<string, unknown>;
  for (const f of forms) {
    const n = m[f];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) out.mastery[f] = Math.min(masteryNeed(MAX_MASTERY), Math.floor(n));
    const list = p[f];
    if (!Array.isArray(list)) continue;
    // Önündeki güç listede sonra gelse de sayılsın diye birkaç tur dönülür.
    for (let round = 0; round < 2; round++) for (const id of POWER_NODES) if (list.includes(id)) unlockPower(out, f, id);
  }
  return out;
}
