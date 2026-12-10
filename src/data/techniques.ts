/**
 * Özellikler sayfası (U): av puanıyla açılan teçhizat teknikleri, soğukkanlılık ve kostümler.
 * Teknikler alttaki barda görünür; E ile seçilir, Y ile kullanılır. Kimisi çok gaz yakar, kimisi neredeyse hiç;
 * kimisi kılıç köreltir, kimisi köreltmez.
 */
export type TechId = 'kesis' | 'sirt' | 'cifte' | 'firlat' | 'sessiz' | 'bicak' | 'kasirga' | 'tup';
export const TECH_IDS: TechId[] = ['kesis', 'sirt', 'cifte', 'firlat', 'sessiz', 'bicak', 'kasirga', 'tup'];

export interface TechDef {
  id: TechId;
  name: string;
  desc: string;
  /** Av puanı bedeli. */
  price: number;
  /** Her kullanımda yanan gaz ve körelen kılıç. */
  gas: number;
  blade: number;
  /** Yeniden kullanım için bekleme (sn). */
  cd: number;
}

export const TECHS: Record<TechId, TechDef> = {
  kesis: { id: 'kesis', name: 'İleri Kesiş', desc: 'Baktığın yöne ok gibi atılır, yolundaki her devi kesersin', price: 300, gas: 14, blade: 2, cd: 4 },
  sirt: { id: 'sirt', name: 'Sırt Kancası', desc: 'Kanca devin sırtına saplanır ve orada kalır; tuşu bırakınca da seni çeker (Space: bırak)', price: 250, gas: 1, blade: 0, cd: 2 },
  cifte: { id: 'cifte', name: 'Çifte Kesik', desc: 'Yakındaki devin ensesine zırh delen çift kesik indirir', price: 400, gas: 0, blade: 3, cd: 6 },
  firlat: { id: 'firlat', name: 'Gaz Fırlatması', desc: 'Tüm gücüyle gaz basar: göğe doğru fırlarsın', price: 200, gas: 16, blade: 0, cd: 5 },
  sessiz: { id: 'sessiz', name: 'Sessiz Süzülüş', desc: '8 sn boyunca devler seni ancak dibindeyken fark eder', price: 350, gas: 2, blade: 0, cd: 20 },
  bicak: { id: 'bicak', name: 'Bıçak Fırlatma', desc: 'Nişandaki devin gözlerine iki kılıç fırlatır: kör eder', price: 300, gas: 0, blade: 4, cd: 8 },
  kasirga: { id: 'kasirga', name: 'Kasırga', desc: 'Dönerek çevrendeki her devin bacağını keser, yere serer', price: 600, gas: 10, blade: 3, cd: 10 },
  tup: { id: 'tup', name: 'Yedek Tüp', desc: 'Yedek tüpü açar: gazın üçte biri dolar', price: 250, gas: 0, blade: 0, cd: 60 },
};

/** Teknik sayıları: atılımın hızı ve süresi, kancanın ve bıçağın menzili, fırlatma hızı, gizlilik. */
export const TECH_CFG = {
  lunge: { speed: 58, time: 0.42, reach: 3.4 },
  hookRange: 110,
  cifteReach: 6,
  launch: { up: 30, forward: 12 },
  stealth: { dur: 8, sight: 0.25 },
  knifeRange: 70,
  storm: { reach: 9, time: 0.9 },
  refill: 1 / 3,
} as const;

/** Soğukkanlılık: devler yaklaşınca ekranın titremesini durdurur. */
export const CALM_PRICE = 120;
/** Yaya oyuncunun `dist` m yakınındaki `h` m boyundaki dev ekranı ne kadar titretir (0: titretmez). */
export function dreadShake(dist: number, h: number) {
  const reach = 14 + h * 3.5;
  if (dist >= reach) return 0;
  return Math.min(0.5, 0.06 + h / 90) * (1 - dist / reach);
}

export type SkinId = 'ozgun' | 'gece' | 'kar' | 'orman' | 'kizil' | 'altin' | 'mor';
export const SKIN_IDS: SkinId[] = ['ozgun', 'gece', 'kar', 'orman', 'kizil', 'altin', 'mor'];

export interface SkinDef {
  id: SkinId;
  name: string;
  price: number;
  /** Pelerin ve üstlük rengi; `ozgun` karakterin kendi renkleridir. */
  cloak?: number;
  top?: number;
}

export const SKINS: Record<SkinId, SkinDef> = {
  ozgun: { id: 'ozgun', name: 'Özgün', price: 0 },
  gece: { id: 'gece', name: 'Gece Nöbeti', price: 200, cloak: 0x1c2233, top: 0x2a2f3c },
  kar: { id: 'kar', name: 'Kar Öncüsü', price: 250, cloak: 0xe8eef2, top: 0x9fb2c0 },
  orman: { id: 'orman', name: 'Orman İzcisi', price: 250, cloak: 0x3f6b3a, top: 0x6a5a3a },
  kizil: { id: 'kizil', name: 'Kızıl Sancak', price: 400, cloak: 0xb02a2a, top: 0x2a2424 },
  mor: { id: 'mor', name: 'Mor Şafak', price: 500, cloak: 0x5a3a8a, top: 0x3a3450 },
  altin: { id: 'altin', name: 'Altın Kanat', price: 900, cloak: 0xd9a92a, top: 0xf2ead8 },
};

export interface TechSave {
  coins: number;
  techs: TechId[];
  tech: TechId | null;
  calm: boolean;
  skins: SkinId[];
  skin: SkinId;
}

/** Tekniği av puanıyla alır ve seçer. */
export function buyTech(s: TechSave, id: TechId) {
  if (s.techs.includes(id) || s.coins < TECHS[id].price) return false;
  s.coins -= TECHS[id].price;
  s.techs.push(id);
  s.tech = id;
  return true;
}

/** Sıradaki sahip olunan tekniği seçer (sayfadaki sırayla). */
export function nextTech(s: TechSave) {
  const own = TECH_IDS.filter((id) => s.techs.includes(id));
  if (own.length === 0) return null;
  const i = s.tech ? own.indexOf(s.tech) : -1;
  s.tech = own[(i + 1) % own.length];
  return s.tech;
}

export function buyCalm(s: TechSave) {
  if (s.calm || s.coins < CALM_PRICE) return false;
  s.coins -= CALM_PRICE;
  s.calm = true;
  return true;
}

/** Kostümü seçer; sahip değilse av puanıyla alır. İşlem yapıldıysa true döner. */
export function pickSkin(s: TechSave, id: SkinId) {
  if (s.skin === id) return false;
  if (!s.skins.includes(id)) {
    if (s.coins < SKINS[id].price) return false;
    s.coins -= SKINS[id].price;
    s.skins.push(id);
  }
  s.skin = id;
  return true;
}

/** Tekniği kullanmaya gaz, kılıç ve bekleme yetiyor mu; yetmiyorsa neyin eksik olduğu. */
export function techBlock(id: TechId, have: { gas: number; blades: number; cd: number }): 'cd' | 'gas' | 'blade' | null {
  const d = TECHS[id];
  if (have.cd > 0) return 'cd';
  if (have.gas < d.gas) return 'gas';
  if (have.blades < d.blade) return 'blade';
  return null;
}
