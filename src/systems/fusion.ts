import { FORM_TRAITS } from '../data/formTraits';
import { FORM_IDS, FORMS, type Ability, type FormId, type TitanDef } from '../data/titans';

/**
 * Güç aktarımı: dev çarkında bir devi sürükleyip öbürünün üstüne bırakınca, bırakılan devin güçleri altındakine geçer.
 * Alan dev kendi güçlerini yitirmez; dönüştüğünde Tab ile güç takımları arasında geçer (Q, E ve açıksa X seçili takımın güçleridir).
 * Taşıdığı her güç, alan devin darbelerini biraz sertleştirir; veren daha dayanıklıysa derisini de kalınlaştırır.
 */
export const FUSE = {
  /** Bir devin taşıyabileceği yabancı güç takımı sayısı. */
  max: 3,
  /** Taşınan her takımın yumruk ve tepinmeye katkısı. */
  dmg: 0.08,
  /** Verenin zırhının ne kadarı geçer (0..1). */
  armor: 0.5,
};

/** Güçleri alan form → güçlerini aldığı formlar (eskiden yeniye). */
export type FuseSave = Partial<Record<FormId, FormId[]>>;

/** Formun taşıdığı yabancı güç takımları. */
export const carriedOf = (s: FuseSave, id: FormId): FormId[] => s[id] ?? [];

export interface FuseResult {
  ok: boolean;
  /** Zaten bu gücü taşıyordu. */
  had: boolean;
  /** Yer açmak için bırakılan en eski güç (yoksa null). */
  dropped: FormId | null;
}

/** `from` devinin güçlerini `to` devine aktarır. Yer kalmadıysa en eski aktarılmış güç bırakılır. */
export function fuse(s: FuseSave, from: FormId, to: FormId): FuseResult {
  if (from === to) return { ok: false, had: false, dropped: null };
  const list = carriedOf(s, to);
  if (list.includes(from)) return { ok: false, had: true, dropped: null };
  const next = [...list, from];
  const dropped = next.length > FUSE.max ? next.shift()! : null;
  s[to] = next;
  return { ok: true, had: false, dropped };
}

/** Devin taşıdığı yabancı güçleri siler; kaç takım silindiğini döner. */
export function unfuse(s: FuseSave, id: FormId) {
  const n = carriedOf(s, id).length;
  delete s[id];
  return n;
}

/** Dönüşünce arasında geçilecek güç takımları: önce kendi gücü, sonra taşıdıkları. */
export const powerSets = (s: FuseSave, id: FormId): FormId[] => [id, ...carriedOf(s, id)];

/** Sıradaki güç takımı. */
export function nextSet(s: FuseSave, id: FormId, cur: FormId): FormId {
  const sets = powerSets(s, id);
  return sets[(sets.indexOf(cur) + 1) % sets.length];
}

/** Başka gövdede çalışmayan güçlerin karşılığı: Taşıyıcı Dev'in tüfeği ve fıçısı aktarılamaz, yükünü savurur ve kütük atar. */
const LENT: Partial<Record<FormId, { q: Ability; e: Ability }>> = {
  tasiyici: {
    q: FORM_TRAITS.tasiyici.special,
    e: { kind: 'throw', name: 'Kütük Atışı', cost: 10, cd: 3.5, dmg: 220, radius: 11, speed: 100, log: true },
  },
};

/** Devin başka bir gövdeye geçince verdiği Q ve E güçleri. */
export function lentPowers(id: FormId): { q: Ability; e: Ability } {
  return LENT[id] ?? { q: FORMS[id].q, e: FORMS[id].e };
}

/**
 * Q ve E dışındaki huylar: verenin hücum ruhu, ağzıyla taşıması, ense atlayışı ve uçuşu da seçiliyken geçer.
 * Zıplayamayan ve dev yıkıcı gövdeler uçamaz ve enseye atlayamaz: ağırlıkları yerden kalkmaz.
 */
export function lentTraits(body: TitanDef, from: FormId): Pick<TitanDef, 'onslaught' | 'carry' | 'napeLeap' | 'flight'> {
  const f = FORMS[from];
  const light = body.jump > 0 && !body.colossal && !body.hauler;
  return {
    onslaught: body.onslaught ?? f.onslaught,
    carry: body.carry ?? (body.hauler ? undefined : f.carry),
    napeLeap: body.napeLeap ?? (light ? f.napeLeap : undefined),
    flight: body.flight ?? (light ? f.flight : undefined),
  };
}

/** Taşınan güçlerle darbe çarpanı. */
export const fuseHit = (s: FuseSave, id: FormId) => 1 + FUSE.dmg * carriedOf(s, id).length;

/** Taşınan güçlerle gelen hasar payı (küçük olan dayanıklıdır): verenlerin en dayanıklısına doğru yaklaşır. */
export function fuseArmor(s: FuseSave, id: FormId) {
  const own = FORMS[id].armor;
  const best = Math.min(own, ...carriedOf(s, id).map((f) => FORMS[f].armor));
  return own - (own - best) * FUSE.armor;
}

/** Kayıttaki aktarımları temizler: bilinmeyen, kendine ait ya da yinelenen güçler atılır. */
export function sanitizeFuse(raw: unknown): FuseSave {
  const out: FuseSave = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of FORM_IDS) {
    const list = (raw as Record<string, unknown>)[id];
    if (!Array.isArray(list)) continue;
    const ok = FORM_IDS.filter((f) => f !== id && list.includes(f)).sort((a, b) => list.indexOf(a) - list.indexOf(b));
    if (ok.length > 0) out[id] = ok.slice(-FUSE.max);
  }
  return out;
}
