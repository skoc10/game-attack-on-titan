import { CFG } from '../data/config';

/**
 * Oyuncunun çantası. Kayda yazılır.
 * - `hood`: Orman Kapşonu bulundu mu; `wear`: şu an giyiliyor mu.
 * - `sargi`: taşınan sargı sayısı (H ile kullanılır).
 * - `knives`: fırlatma bıçakları; `maps`: henüz açılmamış hazine haritaları.
 */
export interface InvState {
  hood: boolean;
  wear: boolean;
  sargi: number;
  knives: number;
  maps: number;
  /** Gözcü Gözlüğü: gizli dönüşümcü köylülerin gözlerini gösterir. Var mı, takılı mı. */
  glasses: boolean;
  wearGlasses: boolean;
  /** Kızıl Atkı: devin elinden daha çabuk kurtulursun. Var mı, takılı mı. */
  scarf: boolean;
  wearScarf: boolean;
}

export function newInv(): InvState {
  return { hood: false, wear: false, sargi: 0, knives: 3, maps: 1, glasses: false, wearGlasses: false, scarf: false, wearScarf: false };
}

/** Takılabilir eşyayı takar ya da çıkarır; eşya yoksa false döner. */
export function toggleGear(inv: InvState, item: 'glasses' | 'scarf') {
  if (item === 'glasses') {
    if (!inv.glasses) return false;
    inv.wearGlasses = !inv.wearGlasses;
  } else {
    if (!inv.scarf) return false;
    inv.wearScarf = !inv.wearScarf;
  }
  return true;
}

/**
 * Teçhizat sandığı: sende olmayan gözlüğü ya da atkıyı verir (ikisi de yoksa `roll` < 0.5 gözlük) ve hemen takılır.
 * İkisi de zaten varsa null döner (yedek, av puanına çevrilir).
 */
export function gainGear(inv: InvState, roll: number): 'glasses' | 'scarf' | null {
  const item = !inv.glasses && (inv.scarf || roll < 0.5) ? 'glasses' : !inv.scarf ? 'scarf' : null;
  if (item === 'glasses') {
    inv.glasses = true;
    inv.wearGlasses = true;
  } else if (item === 'scarf') {
    inv.scarf = true;
    inv.wearScarf = true;
  }
  return item;
}

/** Sargı ekler; çanta doluysa sığmayanı geri verir. Eklenen sayıyı döner. */
export function addSargi(inv: InvState, n = 1, max: number = CFG.inv.sargiMax) {
  const room = Math.max(0, max - inv.sargi);
  const got = Math.min(room, Math.max(0, Math.floor(n)));
  inv.sargi += got;
  return got;
}

/** Bıçak ya da harita ekler; sığmayan alınmaz. Eklenen sayıyı döner. */
export function addItem(inv: InvState, item: 'knives' | 'maps', n = 1) {
  const max = item === 'knives' ? CFG.inv.knifeMax : CFG.inv.mapMax;
  const got = Math.max(0, Math.min(max - inv[item], Math.floor(n)));
  inv[item] += got;
  return got;
}

/** Bir sargı harcar; yoksa false döner. */
export function takeSargi(inv: InvState) {
  if (inv.sargi <= 0) return false;
  inv.sargi -= 1;
  return true;
}

/**
 * Sandıktan kapşon çıktı. İlkiyse çantaya girer ve hemen giyilir ('new');
 * zaten varsa yedektir ('spare') ve av puanına çevrilir.
 */
export function gainHood(inv: InvState): 'new' | 'spare' {
  if (inv.hood) return 'spare';
  inv.hood = true;
  inv.wear = true;
  return 'new';
}

/** Kapşonu giyer ya da çıkarır; kapşon yoksa false döner. */
export function toggleHood(inv: InvState) {
  if (!inv.hood) return false;
  inv.wear = !inv.wear;
  return true;
}

/**
 * Devlerin oyuncuyu fark etme mesafesinin çarpanı. Kapşon yalnızca insan formunda işe yarar;
 * saldırdıktan sonra kısa bir süre (açığa çıkma) etkisini yitirir.
 */
export function sightMult(o: { wearing: boolean; titan: boolean; revealed: boolean }, mult: number = CFG.hood.sight) {
  return o.wearing && !o.titan && !o.revealed ? mult : 1;
}

export function sanitizeInv(raw: unknown): InvState {
  const d = newInv();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  d.hood = r.hood === true;
  d.wear = d.hood && r.wear === true;
  d.glasses = r.glasses === true;
  d.wearGlasses = d.glasses && r.wearGlasses === true;
  d.scarf = r.scarf === true;
  d.wearScarf = d.scarf && r.wearScarf === true;
  // Eski kayıtlarda bıçak ve harita yoktur: başlangıçtakiler verilir.
  const count = (v: unknown, start: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : start);
  d.knives = count(r.knives, d.knives, CFG.inv.knifeMax);
  d.maps = count(r.maps, d.maps, CFG.inv.mapMax);
  d.sargi = typeof r.sargi === 'number' && Number.isFinite(r.sargi) ? Math.max(0, Math.min(CFG.inv.sargiMax, Math.floor(r.sargi))) : 0;
  return d;
}
