import { sanitizeFuse, type FuseSave } from './fusion';
import { RAIDS, RAID_TIERS, type RaidId, type RaidTier } from '../data/raids';
import { sanitizeCamps } from './camps';
import { SKILL_IDS, SKILLS, type SkillId } from '../data/skills';
import { CHARACTERS, CHAR_IDS, type CharId } from '../data/characters';
import { CHAPTERS } from '../data/story';
import { NPC_IDS, NPCS, type NpcId } from '../data/npcs';
import { newContractState, type ContractState } from './contracts';
import { newInv, sanitizeInv, type InvState } from './inventory';
import { clampProgress, type StoryProgress } from './storyRules';
import { SKIN_IDS, TECH_IDS, type SkinId, type TechId } from '../data/techniques';
import { newTrialSave, sanitizeTrials, type TrialSave } from './trialRules';
import { TITAN_SKINS } from '../data/titanSkins';
import { FORM_IDS, type FormId } from '../data/titans';
import { RARE_BY_ID, RARE_SKINS } from '../data/rareSkins';
import { sanitizeMastery, type PowerNode } from './mastery';
import { newTreasure, sanitizeTreasure, type TreasureSave } from './treasure';

/** Dünyanın yerleşimi değişince artırılır: yapı sırasına bağlı kayıtlar (doğuş noktaları) o zaman sıfırlanır. */
export const WORLD_VERSION = 2;

export type GameMode = 'story' | 'free';
export type ClassId = 'nefer' | 'as' | 'muhafiz' | 'taktisyen';
export type UpgradeId = 'gas' | 'blade' | 'meter' | 'titan';

export interface SaveData {
  xp: number;
  level: number;
  points: number;
  upgrades: Record<UpgradeId, number>;
  cls: ClassId;
  quest: number;
  bossDefeated: boolean;
  kills: number;
  /** Seçili oyun modu. */
  mode: GameMode;
  /** Hikâyede sıradaki görev. */
  story: StoryProgress;
  /** Ulaşılan en ileri sezon; önceki sezonlar yeniden oynanabilir. */
  storyMax: number;
  /** Av puanı: dev öldürerek ve görev bitirerek kazanılır, karakter almaya yarar. */
  coins: number;
  /** Sahip olunan karakterler ve seçili olan. */
  chars: CharId[];
  char: CharId;
  /** Sur içindeki görev verenlerle sözleşme durumu. */
  contracts: Record<NpcId, ContractState>;
  /** Çanta: kapşon ve sargılar. */
  inv: InvState;
  /** Püskürtülen baskınlar. */
  raids: RaidId[];
  /** Baskınlar için seçili zorluk ve her baskında püskürtülen en zor zorluk. */
  raidTier: RaidTier;
  raidBest: Partial<Record<RaidId, RaidTier>>;
  /** Uğranan yapılar (doğuş noktaları, yapı sırasıyla) ve şu an seçili olanı (-1: şehir). */
  camps: number[];
  camp: number;
  /** Doğuş noktalarının ait olduğu dünya sürümü. */
  world: number;
  /** Süren hazine avı ve bulunan hazineler. */
  treasure: TreasureSave;
  /** Beceri ağacı: alınan beceriler ve harcanmamış beceri puanı (dev öldürerek kazanılır). */
  skills: SkillId[];
  skillPts: number;
  /** Büyük Baskınlar: en iyi sonuçlar ve açılmamış sandıklar. */
  trials: TrialSave;
  /** Özellikler sayfası: alınan teknikler ve seçili olan, soğukkanlılık, kostümler. */
  techs: TechId[];
  tech: TechId | null;
  calm: boolean;
  skins: SkinId[];
  skin: SkinId;
  /** Dev kostümleri: paket açık mı, alınan kostümler ve her formun giydiği kostüm. */
  titanPack: boolean;
  titanSkins: string[];
  titanSkin: Partial<Record<FormId, string>>;
  /** Şansla çıkan özel görünüşler: görülenler, L ile alınanlar ve her formun giyili olanı. */
  rareSeen: string[];
  rareOwned: string[];
  rareOn: Partial<Record<FormId, string>>;
  /** Dev ustalığı: her formun ustalık puanı ve Dev Güçleri sayfasında açılan güçleri. */
  mastery: Partial<Record<FormId, number>>;
  powers: Partial<Record<FormId, PowerNode[]>>;
  /** Yiyerek kazanılan formlar: iğnesiz, dolu barla dönüşülür. */
  learned: FormId[];
  /** Dev çarkında aktarılan güçler: alan form → güçlerini aldığı formlar. */
  fused: FuseSave;
}

/** Serbest av ve baskınlar, hikâyenin ilk görevi (talim) bitince açılır. */
export function freeUnlocked(s: Pick<SaveData, 'story' | 'storyMax'>) {
  return s.storyMax > 0 || s.story.chapter > 0 || s.story.mission > 0;
}

export const MAX_UPGRADE = 5;

export const UPGRADES: Record<UpgradeId, { name: string; desc: string }> = {
  gas: { name: 'Gaz Tüpü', desc: 'Gaz kapasitesi +%15' },
  blade: { name: 'Çelik Kalitesi', desc: 'Kılıç dayanımı +%20' },
  meter: { name: 'Öfke', desc: 'Dev barı dolum hızı +%15' },
  titan: { name: 'İrade', desc: 'Dev formunda bar %10 yavaş tükenir' },
};

export const CLASS_UNLOCK: Record<ClassId, number> = { nefer: 1, as: 2, muhafiz: 4, taktisyen: 6 };

export function newSave(): SaveData {
  return {
    xp: 0,
    level: 1,
    points: 0,
    upgrades: { gas: 0, blade: 0, meter: 0, titan: 0 },
    cls: 'nefer',
    quest: 0,
    bossDefeated: false,
    kills: 0,
    mode: 'story',
    story: { chapter: 0, mission: 0 },
    storyMax: 0,
    coins: 0,
    chars: ['aras'],
    char: 'aras',
    contracts: { nuran: newContractState(), kagan: newContractState(), behram: newContractState() },
    inv: newInv(),
    raids: [],
    raidTier: 'B',
    raidBest: {},
    camps: [],
    camp: -1,
    world: WORLD_VERSION,
    treasure: newTreasure(),
    skills: [],
    skillPts: 0,
    trials: newTrialSave(),
    techs: [],
    tech: null,
    calm: false,
    skins: ['ozgun'],
    skin: 'ozgun',
    titanPack: false,
    titanSkins: [],
    titanSkin: {},
    rareSeen: [],
    rareOwned: [],
    rareOn: {},
    mastery: {},
    powers: {},
    fused: {},
    learned: [],
  };
}

export function xpToNext(level: number) {
  return 80 + 70 * level;
}

/** XP ekler; atlanan seviye sayısını döner. Her seviye 1 yükseltme puanı verir. */
export function addXp(s: SaveData, amount: number) {
  let gained = 0;
  s.xp += Math.max(0, Math.round(amount));
  while (s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level);
    s.level += 1;
    s.points += 1;
    gained += 1;
  }
  return gained;
}

export function buyUpgrade(s: SaveData, id: UpgradeId) {
  if (s.points <= 0 || s.upgrades[id] >= MAX_UPGRADE) return false;
  s.points -= 1;
  s.upgrades[id] += 1;
  return true;
}

/** Kazanılan XP'nin yarısı kadar av puanı verilir. */
export function coinsFor(xp: number) {
  return Math.max(0, Math.round(xp / 2));
}

/** Öldürme serisinin av puanı çarpanı: seri uzadıkça artar, üst sınırda durur. */
export function streakMult(streak: number, step = 0.25, max = 3) {
  return Math.min(max, 1 + Math.max(0, streak - 1) * step);
}

export function ownsChar(s: SaveData, id: CharId) {
  return s.chars.includes(id);
}

/** Karakteri av puanıyla alır ve seçer; puan yetmiyorsa ya da zaten varsa false döner. */
/** Karakteri almak için yeterli av puanı ve seviye var mı. */
export function canBuyChar(s: SaveData, id: CharId) {
  const c = CHARACTERS[id];
  return !ownsChar(s, id) && s.coins >= c.price && s.level >= c.level;
}

/** Karakteri av puanı harcayarak alır; seviyesi yetmiyorsa alınamaz. */
export function buyChar(s: SaveData, id: CharId) {
  const price = CHARACTERS[id].price;
  if (!canBuyChar(s, id)) return false;
  s.coins -= price;
  s.chars.push(id);
  s.char = id;
  return true;
}

export function selectChar(s: SaveData, id: CharId) {
  if (!ownsChar(s, id)) return false;
  s.char = id;
  return true;
}

export function classUnlocked(s: SaveData, cls: ClassId) {
  return s.level >= CLASS_UNLOCK[cls];
}

const num = (v: unknown, def: number, min = 0, max = 1e9) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : def;

/** Bozuk/eski kayıtları güvenli bir SaveData'ya çevirir. */
export function sanitizeSave(raw: unknown): SaveData {
  const d = newSave();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  d.level = num(r.level, 1, 1, 999);
  d.xp = num(r.xp, 0);
  d.points = num(r.points, 0, 0, 999);
  d.quest = num(r.quest, 0, 0, 99);
  d.kills = num(r.kills, 0);
  d.bossDefeated = r.bossDefeated === true;
  const up = (r.upgrades ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(d.upgrades) as UpgradeId[]) d.upgrades[k] = num(up[k], 0, 0, MAX_UPGRADE);
  d.mode = r.mode === 'free' ? 'free' : 'story';
  const st = (r.story ?? {}) as Record<string, unknown>;
  d.story = clampProgress(num(st.chapter, 0), num(st.mission, 0));
  d.storyMax = Math.max(d.story.chapter, num(r.storyMax, 0, 0, CHAPTERS.length));
  d.coins = num(r.coins, 0);
  const owned = Array.isArray(r.chars) ? r.chars : [];
  d.chars = CHAR_IDS.filter((id) => id === 'aras' || owned.includes(id));
  if (typeof r.char === 'string' && d.chars.includes(r.char as CharId)) d.char = r.char as CharId;
  const cs = (r.contracts ?? {}) as Record<string, Record<string, unknown> | undefined>;
  for (const id of NPC_IDS) {
    const c = cs[id];
    if (!c || typeof c !== 'object') continue;
    const index = num(c.index, 0, 0, 9999);
    const list = NPCS[id].contracts;
    const active = c.active === true && list.length > 0;
    const goal = list.length > 0 ? list[index % list.length].goal : 0;
    d.contracts[id] = { index, active, progress: active ? num(c.progress, 0, 0, Math.max(0, goal - 1)) : 0 };
  }
  d.inv = sanitizeInv(r.inv);
  const won = Array.isArray(r.raids) ? r.raids : [];
  d.raids = RAIDS.map((x) => x.id).filter((id) => won.includes(id));
  if (typeof r.raidTier === 'string' && (RAID_TIERS as string[]).includes(r.raidTier)) d.raidTier = r.raidTier as RaidTier;
  const best = (r.raidBest ?? {}) as Record<string, unknown>;
  for (const id of d.raids) {
    const t = best[id];
    // Eski kayıtlarda püskürtülen baskın olağan (B) zorlukta sayılır.
    d.raidBest[id] = typeof t === 'string' && (RAID_TIERS as string[]).includes(t) ? (t as RaidTier) : 'B';
  }
  // Yapı sayısı burada bilinmez; oyun açılınca yeniden sınırlanır.
  // Beceriler: bilinmeyenler atılır, önündeki becerisi olmayan sayılmaz.
  const sk = Array.isArray(r.skills) ? r.skills.filter((x): x is SkillId => (SKILL_IDS as unknown[]).includes(x)) : [];
  for (const id of SKILL_IDS) if (sk.includes(id) && (SKILLS[id].req === null || sk.includes(SKILLS[id].req!))) d.skills.push(id);
  d.skillPts = num(r.skillPts, 0, 0, 9999);
  d.trials = sanitizeTrials(r.trials);
  const tk = Array.isArray(r.techs) ? r.techs : [];
  d.techs = TECH_IDS.filter((id) => tk.includes(id));
  d.tech = typeof r.tech === 'string' && d.techs.includes(r.tech as TechId) ? (r.tech as TechId) : (d.techs[0] ?? null);
  d.calm = r.calm === true;
  const sk2 = Array.isArray(r.skins) ? r.skins : [];
  d.skins = SKIN_IDS.filter((id) => id === 'ozgun' || sk2.includes(id));
  if (typeof r.skin === 'string' && d.skins.includes(r.skin as SkinId)) d.skin = r.skin as SkinId;
  d.titanPack = r.titanPack === true;
  const ts = Array.isArray(r.titanSkins) ? r.titanSkins : [];
  d.titanSkins = d.titanPack ? TITAN_SKINS.filter((x) => ts.includes(x.id)).map((x) => x.id) : [];
  d.titanSkin = {};
  if (r.titanSkin && typeof r.titanSkin === 'object') {
    for (const x of TITAN_SKINS) if ((r.titanSkin as Record<string, unknown>)[x.form] === x.id && d.titanSkins.includes(x.id)) d.titanSkin[x.form] = x.id;
  }
  // Özel görünüşler: alınmamış olan giyilemez, alınan görülmüş sayılır.
  const strs = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  d.rareOwned = RARE_SKINS.filter((x) => strs(r.rareOwned).includes(x.id)).map((x) => x.id);
  d.rareSeen = RARE_SKINS.filter((x) => d.rareOwned.includes(x.id) || strs(r.rareSeen).includes(x.id)).map((x) => x.id);
  if (r.rareOn && typeof r.rareOn === 'object') {
    for (const id of d.rareOwned) if ((r.rareOn as Record<string, unknown>)[RARE_BY_ID[id].form] === id) d.rareOn[RARE_BY_ID[id].form] = id;
  }
  const ms = sanitizeMastery({ mastery: r.mastery, powers: r.powers }, FORM_IDS);
  d.mastery = ms.mastery;
  d.powers = ms.powers;
  d.learned = FORM_IDS.filter((id) => strs(r.learned).includes(id));
  d.fused = sanitizeFuse(r.fused);
  d.treasure = sanitizeTreasure(r.treasure);
  // Eski dünyanın yapı sırası bugünküyle aynı değildir: doğuş noktaları yeniden keşfedilir.
  const same = r.world === WORLD_VERSION;
  const cp = sanitizeCamps(same ? r.camps : [], same ? r.camp : -1, 100000);
  d.camps = cp.camps;
  d.camp = cp.camp;
  if (!freeUnlocked(d)) d.mode = 'story';
  if (typeof r.cls === 'string' && r.cls in CLASS_UNLOCK && classUnlocked(d, r.cls as ClassId)) d.cls = r.cls as ClassId;
  return d;
}
