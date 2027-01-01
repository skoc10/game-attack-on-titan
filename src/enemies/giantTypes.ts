import { CFG, type MeterKind } from '../data/config';
import type { FormId, TitanDef } from '../data/titans';
import type { HumanoidOpts } from './humanoid';
import type { Pound } from '../systems/rampage';

export type GiantKind = 'normal' | 'runner' | 'leaper' | 'armored' | 'crawler' | 'thrower' | 'screamer' | 'climber' | 'brute' | 'pack' | 'longarm' | 'blind' | 'dummy' | 'hulk' | 'glutton' | 'boss' | 'shifter' | 'abnormal' | 'jaw' | 'snapper' | 'flyer' | 'troll';
/** Kendiliğinden doğan sıradan türler (dönüşümcüler dev formlarından kurulur). */
export type CommonKind = Exclude<GiantKind, 'shifter'>;

/** Devlerin görür görmez saldırdığı tek dev formu. */
export const HATED_FORM = 'haykiran';

/**
 * Dev formundaki oyuncuyu bu dev görmezden gelir mi: yalnızca Hücum Devi'ne kendiliğinden saldırırlar.
 * Öbür formlara dokunmazlar; ama vurulan dev, bölüm sonu devleri, görev devleri ve baskın devleri yine saldırır.
 */
export function ignoresTitan(form: string, gi: { provoked: boolean; boss: boolean; tagged: boolean; raid: boolean }) {
  return form !== HATED_FORM && !gi.provoked && !gi.boss && !gi.tagged && !gi.raid;
}

export interface GiantType {
  kind: GiantKind;
  name: string;
  minH: number;
  maxH: number;
  speed: number;
  turn: number;
  hpBase: number;
  hpPerM: number;
  /** Yere düşürmek için gereken bacak kesiği sayısı. */
  legCuts: number;
  /** Öldürmek için gereken temiz ense kesiği sayısı. */
  napeCuts: number;
  aggro: number;
  dmg: number;
  armored: boolean;
  meter: MeterKind;
  xp: number;
  bulk: [number, number];
  head: [number, number];
  arm: number;
  skins: number[];
  downTime: number;
  /** Dört ayak üstünde sürünür: ensesi alçaktadır ama çok hızlıdır. */
  crawl?: boolean;
  /** Uzaktan kaya fırlatır. */
  thrower?: boolean;
  /** Avını görünce çığlık atıp başka devleri çağırır. */
  screamer?: boolean;
  /** Gözü yoktur: avını göremez, yalnızca dibine gelince sezer. */
  sightless?: boolean;
  /** Sabit yüz tipi (verilmezse zarla seçilir). */
  face?: number;
  /** Koşucu gibi öne eğilip kolları geride koşar; attaki oyuncuya yetişmek için hızlanır (Kız Dev). */
  sprinter?: boolean;
  /** Dev ağaçlara tırmanır: dalda ya da yaprakların üstünde duran avına gövdeden çıkıp atılır. */
  climber?: boolean;
  /** Başını eğip avına doğru hızla toslar (yolundakini savurur). */
  charger?: boolean;
  /** Sürü hâlinde doğar: bir seferde kaç tane. */
  pack?: number;
  /** Kolunun yetiştiği mesafenin çarpanı (uzun kollu devler). */
  reach?: number;
  /** Baştan aşağı metal plaka zırh (Zırhlı Dev). */
  plating?: { color: number; trim: number; glow: number };
  /** Surlara toslayıp gedik açar (Zırhlı Dev). */
  breaker?: boolean;
  /** Canavar Dev: dev kayalar fırlatır, kaya ezip parça saçar, çevresindeki devleri yönetir. */
  shepherd?: boolean;
  /** Kürk ve boynuz (görünüş). */
  fur?: { color: number; tip: number };
  horns?: number;
  /** Ek görünüş (kemik yüz, kaburgalar, kas gövde, iri ayak...). */
  look?: Partial<HumanoidOpts>;
  /** Gövdesi, oyuncunun dönüştüğü bu formun aynısıdır (Muazzam Dev her yerde aynı görünsün diye). */
  asForm?: FormId;
  /** Koruyucu Dev: insansı gövde yerine yarım kilometrelik kemik gövde (`longBones.ts`). */
  long?: boolean;
  /** Saçı belli olan dev: rengi ve biçimi. */
  hair?: { color: number; style: 'short' | 'long' | 'mane' };
  /** Saçlı doğma olasılığı (verilmezse olağan devlerdeki gibi). */
  hairChance?: number;
  /** Anormal: hızlı, sarsak ve düzensiz koşar; ani yön değiştirir, birden atılır. */
  erratic?: boolean;
  /**
   * Dev boyutlu yıkıcı: tekmesi suru yıkar ve çok geniş alana vurur; ayak izi bırakır;
   * çevresine kaynar buhar salar (`aura` m içinde saniyede `dps` can yakar).
   */
  colossal?: { kick: number; aura: number; dps: number };
  /** Sıçrayan devler gibi uzaktaki havadaki avına atılır. */
  leaps?: boolean;
  /** Uçar: `alt` m yükseklikte `air` sn süzülür, avının üstüne dalar, `ground` sn yerde kalıp yeniden havalanır. */
  flies?: { alt: number; air: number; ground: number };
  /** Göğe sıçrayıp avının (ya da evlerin) üstüne çakılır. */
  pounds?: Pound;
  /** Kendisine saplanan kancayı koparır: teçhizat bir süre kanca atamaz (Trol Dev). */
  snapsHook?: boolean;
  /** Ölüsü yenince oyuncunun kazandığı form. */
  grants?: FormId;
  /** Kristal Dev: dönüştüğü yerde koza kalır, ondan `tether` m'den uzağa gidemez; güçleri kristal diken çıkarır. */
  crystal?: { tether: number };
}

/** Muazzam Dev ve öbür dev yıkıcılar (baskındaki yıkıcı da): havadaki avcıya el uzatmazlar. */
export const isColossus = (t: Pick<GiantType, 'colossal' | 'asForm'>) => t.colossal !== undefined || t.asForm === 'muazzam';

/** Bu boydan (m) uzun türler ve bütün dev yıkıcılar kollarını havadaki avcıya kaldırmaz: yalnızca yerdekini ezer ve tekmeler. */
const LOW_ARMS_H = 24;
/** Ayağının dibindeki avın en çok bu kadar (m) yükseğine uzanırlar. */
export const LOW_REACH = 8;
export const lowArms = (t: Pick<GiantType, 'colossal' | 'asForm' | 'maxH'>) => isColossus(t) || t.maxH >= LOW_ARMS_H;

export const GIANT_TYPES: Record<CommonKind, GiantType> = {
  normal: {
    kind: 'normal',
    name: 'Dev',
    minH: 3,
    maxH: 15,
    speed: 4.2,
    turn: 1.8,
    hpBase: 60,
    hpPerM: 4,
    legCuts: 1,
    napeCuts: 1,
    aggro: 130,
    dmg: 14,
    armored: false,
    meter: 'normal',
    xp: 20,
    bulk: [0.85, 1.3],
    head: [0.95, 1.3],
    arm: 1,
    skins: [0xc9a58c, 0xbf9a86, 0xd4b49e, 0xb08f7c],
    downTime: 6,
  },
  runner: {
    kind: 'runner',
    name: 'Koşucu',
    minH: 6,
    maxH: 9,
    speed: 13,
    turn: 3.6,
    hpBase: 95,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 170,
    dmg: 16,
    armored: false,
    meter: 'elite',
    xp: 40,
    bulk: [0.75, 0.9],
    head: [0.9, 1.1],
    arm: 1.3,
    skins: [0xd9cfc4, 0xcfc2b4],
    downTime: 5,
  },
  leaper: {
    kind: 'leaper',
    name: 'Sıçrayan',
    minH: 7,
    maxH: 10,
    speed: 6.5,
    turn: 2.6,
    hpBase: 110,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 160,
    dmg: 20,
    armored: false,
    meter: 'elite',
    xp: 45,
    bulk: [0.95, 1.1],
    head: [0.85, 1],
    arm: 1.15,
    skins: [0x9c8f86, 0x8f8478],
    downTime: 5,
    pounds: { rise: 15, reach: 55, cd: [11, 18] },
  },
  armored: {
    kind: 'armored',
    name: 'Zırhlı',
    minH: 10,
    maxH: 14,
    speed: 4.6,
    turn: 1.6,
    hpBase: 150,
    hpPerM: 0,
    legCuts: 2,
    napeCuts: 1,
    aggro: 140,
    dmg: 24,
    armored: true,
    meter: 'elite',
    xp: 60,
    bulk: [1.2, 1.35],
    head: [1, 1.1],
    arm: 1,
    skins: [0xa98f7e, 0x9d8474],
    downTime: 7,
  },
  crawler: {
    kind: 'crawler',
    name: 'Sürüngen',
    minH: 8,
    maxH: 12,
    speed: 11,
    turn: 3.2,
    hpBase: 100,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 160,
    dmg: 18,
    armored: false,
    meter: 'elite',
    xp: 45,
    bulk: [0.85, 1],
    head: [1.05, 1.25],
    arm: 0.95,
    skins: [0x8d9482, 0x7f8a78],
    downTime: 5,
    crawl: true,
  },
  thrower: {
    kind: 'thrower',
    name: 'Taşçı',
    minH: 12,
    maxH: 16,
    speed: 3.4,
    turn: 1.7,
    hpBase: 140,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 200,
    dmg: 22,
    armored: false,
    meter: 'elite',
    xp: 55,
    bulk: [1.05, 1.2],
    head: [0.85, 0.95],
    arm: 1.35,
    skins: [0xa8876a, 0x9a7a5e],
    downTime: 6,
    thrower: true,
  },
  // Küçük ve çevik: dev ağaçların gövdesine sarılıp tırmanır, daldaki avına atılır.
  climber: {
    kind: 'climber',
    name: 'Tırmanıcı',
    minH: 3.5,
    maxH: 5.5,
    speed: 9,
    turn: 3.6,
    hpBase: 60,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 170,
    dmg: 12,
    armored: false,
    meter: 'elite',
    xp: 35,
    bulk: [0.7, 0.82],
    head: [1.1, 1.3],
    arm: 1.5,
    skins: [0x9aa08a, 0x8c947e, 0xa6a896],
    downTime: 4,
    climber: true,
  },
  // Kalın, kısa boyunlu, iri omuzlu: başını eğip toslar.
  brute: {
    kind: 'brute',
    name: 'Toslayan',
    minH: 11,
    maxH: 16,
    speed: 4.8,
    turn: 1.6,
    hpBase: 170,
    hpPerM: 0,
    legCuts: 2,
    napeCuts: 1,
    aggro: 170,
    dmg: 26,
    armored: false,
    meter: 'elite',
    xp: 60,
    bulk: [1.4, 1.6],
    head: [0.78, 0.88],
    arm: 1,
    skins: [0xb07a62, 0xa46e58],
    downTime: 6,
    charger: true,
  },
  // Küçük, hızlı, sürüyle gezer: tek başına zayıf, üçü beşi bir arada tehlikeli.
  pack: {
    kind: 'pack',
    name: 'Sürü Devi',
    minH: 4,
    maxH: 6,
    speed: 10,
    turn: 3.4,
    hpBase: 55,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 180,
    dmg: 10,
    armored: false,
    meter: 'normal',
    xp: 18,
    bulk: [0.8, 0.95],
    head: [1, 1.2],
    arm: 1.1,
    skins: [0xc8b8a8, 0xbca898, 0xd2c2b0],
    downTime: 4,
    pack: 4,
  },
  // Gözsüz: sırık gibi uzun, göz çukurlarını deri örtmüş. Göremez; ancak dibine gelen avı sezer, sezince de hızlıdır.
  blind: {
    kind: 'blind',
    name: 'Gözsüz',
    minH: 18,
    maxH: 23,
    speed: 5.2,
    turn: 1.3,
    hpBase: 200,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 150,
    dmg: 28,
    armored: false,
    meter: 'elite',
    xp: 70,
    bulk: [0.7, 0.8],
    head: [0.8, 0.9],
    arm: 1.25,
    skins: [0xc9bdb2, 0xbfb2a8],
    downTime: 6,
    sightless: true,
    face: 5,
    hairChance: 0,
  },
  // Talim maketi: tahtadan dev; kıpırdamaz, saldırmaz. Ensesi kesilince devrilir.
  dummy: {
    kind: 'dummy',
    name: 'Talim Maketi',
    minH: 8,
    maxH: 9,
    speed: 0,
    turn: 0,
    hpBase: 60,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 0,
    dmg: 0,
    armored: false,
    meter: 'normal',
    xp: 5,
    bulk: [1, 1],
    head: [1, 1],
    arm: 1,
    skins: [0x9a7448],
    downTime: 6,
    hairChance: 0,
  },
  // Dağ gibi iri ve ağır: yavaş yürür, çok dayanır; yere sermek için bacağına iki kesik gerekir.
  hulk: {
    kind: 'hulk',
    name: 'Dağ Yarması',
    minH: 16,
    maxH: 20,
    speed: 3.2,
    turn: 1.2,
    hpBase: 420,
    hpPerM: 0,
    legCuts: 2,
    napeCuts: 1,
    aggro: 150,
    dmg: 34,
    armored: false,
    meter: 'elite',
    xp: 90,
    bulk: [1.3, 1.5],
    head: [0.85, 1],
    arm: 1.1,
    skins: [0xb8927a, 0xa9826c],
    downTime: 7,
    hairChance: 0.5,
    pounds: { rise: 9, reach: 48, cd: [12, 18] },
  },
  // Şiş göbekli, doymak bilmez: ağır aksak gelir ama eline geçirdiğini hemen ağzına götürür.
  glutton: {
    kind: 'glutton',
    name: 'Obur',
    minH: 9,
    maxH: 12,
    speed: 3.6,
    turn: 1.6,
    hpBase: 260,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 170,
    dmg: 24,
    armored: false,
    meter: 'elite',
    xp: 55,
    bulk: [1.4, 1.6],
    head: [1.1, 1.3],
    arm: 0.95,
    skins: [0xd8b49c, 0xcfa890],
    downTime: 6,
    look: { belly: 1 },
    hairChance: 0.3,
  },
  // Sırık gibi uzun, kolları dizlerini geçer: uzaktan yakalar, kancayla yaklaşanı havada kapar.
  longarm: {
    kind: 'longarm',
    name: 'Uzunkol',
    minH: 13,
    maxH: 18,
    speed: 3.8,
    turn: 1.5,
    hpBase: 130,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 190,
    dmg: 20,
    armored: false,
    meter: 'elite',
    xp: 55,
    bulk: [0.72, 0.82],
    head: [0.78, 0.9],
    arm: 1.75,
    skins: [0xb8a89a, 0xae9c8e],
    downTime: 6,
    reach: 1.55,
  },
  // Anormal Dev: sıradan devlerin arasında çıkan, sarsak ve çok hızlı, ne yapacağı belli olmayan dev.
  abnormal: {
    kind: 'abnormal',
    name: 'Anormal Dev',
    minH: 7,
    maxH: 13,
    speed: 7.4,
    turn: 3.4,
    hpBase: 110,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 260,
    dmg: 22,
    armored: false,
    meter: 'elite',
    xp: 60,
    bulk: [0.75, 0.9],
    head: [1.05, 1.3],
    arm: 1.2,
    skins: [0xcfa892, 0xc29a84, 0xd8b6a2],
    downTime: 4,
    erratic: true,
    pounds: { rise: 21, reach: 70, cd: [7, 12], wild: true },
  },
  // Çeneli Dev: sıradan boyda ama çenesi ve köpek dişleri güçlü, çevik; havadaki avına atlar.
  jaw: {
    kind: 'jaw',
    name: 'Çeneli Dev',
    minH: 5,
    maxH: 9,
    speed: 8.5,
    turn: 3.2,
    hpBase: 95,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 175,
    dmg: 19,
    armored: false,
    meter: 'elite',
    xp: 45,
    bulk: [0.88, 1.02],
    head: [1.0, 1.12],
    arm: 1.12,
    skins: [0xb8967e, 0xa98670, 0xc4a48c],
    downTime: 5,
    leaps: true,
    face: 6,
    look: { maw: 0xefe6d2 },
  },
  // Kapan Anormali: dört ayak üstünde, yerde sarsak ve çok hızlı koşan çene anormali.
  snapper: {
    kind: 'snapper',
    name: 'Kapan Anormali',
    minH: 7,
    maxH: 11,
    speed: 12,
    turn: 3.8,
    hpBase: 115,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 230,
    dmg: 22,
    armored: false,
    meter: 'elite',
    xp: 65,
    bulk: [0.85, 0.98],
    head: [1.08, 1.25],
    arm: 1.08,
    skins: [0x9c7a66, 0x8c6c5a],
    downTime: 4,
    crawl: true,
    erratic: true,
    pounds: { rise: 13, reach: 60, cd: [9, 15] },
    leaps: true,
    face: 7,
    look: { maw: 0xf2ead8, claws: 0x3a3028 },
  },
  // Kanatlı Anormal: yukarıda süzülür, avının üstüne çakılır; değdiği evi, ağacı kırar. Yerdeyken birkaç saniye savunmasızdır.
  // Avı yokken de çevresini kırıp döker.
  flyer: {
    kind: 'flyer',
    name: 'Kanatlı Anormal',
    minH: 7,
    maxH: 10,
    speed: 11,
    turn: 3,
    hpBase: 100,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 280,
    dmg: 20,
    armored: false,
    meter: 'elite',
    xp: 75,
    bulk: [0.72, 0.82],
    head: [1.05, 1.2],
    arm: 1.1,
    skins: [0xa89098, 0x94808c],
    downTime: 5,
    erratic: true,
    flies: { alt: 24, air: 6, ground: 7 },
    pounds: { rise: 32, reach: 95, cd: [5, 9], wild: true },
    face: 6,
    look: { maw: 0xefe4ee, claws: 0x2a2030, wings: { skin: 0x5e3e50, bone: 0x8c7484 } },
    hairChance: 0.4,
  },
  // Trol Dev: yosun tenli, sırıtan, çok hızlı koşan dev. Üstüne saplanan kancayı koparır; yaklaşmak için ağaç ve bina gerekir.
  troll: {
    kind: 'troll',
    name: 'Trol Dev',
    minH: 9,
    maxH: 13,
    speed: 17,
    turn: 4.4,
    hpBase: 150,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 260,
    dmg: 23,
    armored: false,
    meter: 'elite',
    xp: 85,
    bulk: [1.08, 1.22],
    head: [1.08, 1.2],
    arm: 1.32,
    skins: [0x6f8660, 0x647a5a, 0x7c8f68],
    downTime: 4,
    snapsHook: true,
    pounds: { rise: 17, reach: 65, cd: [9, 15] },
    face: 9,
    look: { ears: 0x6f8660, belly: 0.35 },
    hair: { color: 0x2c3a24, style: 'mane' },
  },
  screamer: {
    kind: 'screamer',
    name: 'Çığırtkan',
    minH: 8,
    maxH: 11,
    speed: 5.2,
    turn: 2.4,
    hpBase: 100,
    hpPerM: 0,
    legCuts: 1,
    napeCuts: 1,
    aggro: 190,
    dmg: 16,
    armored: false,
    meter: 'elite',
    xp: 50,
    bulk: [0.8, 0.92],
    head: [1.25, 1.4],
    arm: 1.1,
    skins: [0xe6d6cf, 0xdccac4],
    downTime: 5,
    screamer: true,
  },
  boss: {
    kind: 'boss',
    name: 'Kapı Kıran',
    minH: 30,
    maxH: 30,
    speed: 4.5,
    turn: 1.1,
    hpBase: 900,
    hpPerM: 0,
    legCuts: 4,
    napeCuts: 3,
    aggro: 260,
    dmg: 34,
    armored: true,
    meter: 'boss',
    xp: 500,
    bulk: [1.3, 1.3],
    head: [1, 1],
    arm: 1.05,
    skins: [0x8c6a5c],
    downTime: 9,
  },
};

export type BossId = 'gate' | 'bekci' | 'kadim' | 'yikici' | 'koc' | 'coban' | 'dag' | 'muazzam' | 'ulu' | 'kemik' | 'yuruyen' | 'gokyikan';

/** Bölüm sonu devleri: aynı gövde ve davranış, farklı boy ve dayanıklılık. */
export const BOSSES: Record<BossId, GiantType> = {
  gate: GIANT_TYPES.boss,
  bekci: {
    ...GIANT_TYPES.boss,
    name: 'Sur Bekçisi',
    minH: 36,
    maxH: 36,
    speed: 5,
    hpBase: 1300,
    legCuts: 5,
    dmg: 40,
    xp: 800,
    skins: [0x6f6a66],
  },
  kadim: {
    ...GIANT_TYPES.boss,
    name: 'Kadim Dev',
    minH: 44,
    maxH: 44,
    speed: 5.4,
    hpBase: 1900,
    legCuts: 6,
    napeCuts: 4,
    aggro: 320,
    dmg: 46,
    xp: 1500,
    skins: [0x5a4a52],
  },
  // Canavar Dev: kürklü, kıvrık boynuzlu, sakallı, kolları uzun. Uzaktan dev kayalar atar, kaya ezip parça saçar,
  // kükreyişiyle çevresindeki devleri sürü gibi avına salar.
  coban: {
    ...GIANT_TYPES.boss,
    name: 'Canavar Dev',
    grants: 'coban',
    minH: 22,
    maxH: 27,
    speed: 3.6,
    turn: 1.4,
    hpBase: 3000,
    armored: false,
    legCuts: 4,
    napeCuts: 3,
    aggro: 420,
    dmg: 30,
    xp: 2000,
    bulk: [1.2, 1.2],
    head: [0.95, 0.95],
    arm: 1.55,
    skins: [0x5c483a],
    downTime: 8,
    shepherd: true,
    fur: { color: 0x4a3628, tip: 0x8a6c50 },
    horns: 0xb4a27e,
  },
  // Dağ Devi: derisi yok, baştan aşağı kas; ayakları dev gibi, ayak izi bırakır. Tekmesi suru yıkar, çevresine kaynar buhar salar.
  dag: {
    ...GIANT_TYPES.boss,
    name: 'Dağ Devi',
    grants: 'dag',
    minH: 56,
    maxH: 66,
    speed: 2.6,
    turn: 0.7,
    hpBase: 9000,
    armored: false,
    legCuts: 6,
    napeCuts: 5,
    aggro: 600,
    dmg: 60,
    xp: 4000,
    bulk: [0.95, 0.95],
    head: [0.9, 0.9],
    arm: 1.05,
    skins: [0x9a3a30],
    downTime: 10,
    hairChance: 0.15,
    look: { muscle: true, feet: 2.1 },
    colossal: { kick: 70, aura: 55, dps: 14 },
  },
  // Muazzam Dev: kastan gövde, ciğerlerin üstünde dışarı çıkmış kaburgalar, açıkta kafatası kemiği; buharı yakar.
  muazzam: {
    ...GIANT_TYPES.boss,
    name: 'Muazzam Dev',
    grants: 'muazzam',
    minH: 42,
    maxH: 50,
    speed: 3,
    turn: 0.8,
    hpBase: 7000,
    armored: false,
    legCuts: 5,
    napeCuts: 4,
    aggro: 560,
    dmg: 50,
    xp: 3200,
    bulk: [1.05, 1.05],
    head: [0.95, 0.95],
    arm: 1.1,
    skins: [0xa04236],
    downTime: 9,
    hairChance: 0,
    asForm: 'muazzam',
    colossal: { kick: 55, aura: 45, dps: 11 },
  },
  // Ulu Dev: dev yıkıcıların en büyüğü. Beline inen kır saçlı, uzun sakallı, öfkeli; surdan otuz metre uzundur.
  ulu: {
    ...GIANT_TYPES.boss,
    name: 'Ulu Dev',
    grants: 'ulu',
    minH: 80,
    maxH: 92,
    speed: 2.5,
    turn: 0.6,
    hpBase: 12000,
    armored: false,
    legCuts: 7,
    napeCuts: 6,
    aggro: 640,
    dmg: 64,
    xp: 5500,
    bulk: [1.02, 1.02],
    head: [0.98, 0.98],
    arm: 1.12,
    skins: [0x8a3c30],
    downTime: 10,
    face: 6,
    hair: { color: 0xb8b0a4, style: 'mane' },
    look: { muscle: true, feet: 1.7, cracks: true, ribs: 0xe0d2b8, beard: { color: 0xa8a094, long: true } },
    colossal: { kick: 85, aura: 62, dps: 15 },
  },
  // Koruyucu Dev: Büyük Yürüyüş'ün başındaki dev. Eti yok: minik kafalı, uzun ak saçlı, yarım kilometrelik bir kemik gövde.
  // Dört uzun kol üstünde yürür; göğüs kafesinin içine girilir, ortasında Buz Yürek asılıdır.
  kemik: {
    ...GIANT_TYPES.boss,
    name: 'Koruyucu Dev',
    minH: 150,
    maxH: 150,
    speed: 1.4,
    turn: 0.1,
    hpBase: 11000,
    armored: false,
    legCuts: 6,
    napeCuts: 6,
    aggro: 900,
    dmg: 65,
    xp: 2000,
    skins: [0xe6dcc4],
    downTime: 10,
    hairChance: 0,
    crawl: true,
    long: true,
    colossal: { kick: 90, aura: 70, dps: 15 },
  },
  // Yürüyen Dev: Koruyucu Dev'in iki yanında ve ardında yürüyen Muazzam Dev'ler; daha çabuk düşerler.
  yuruyen: {
    ...GIANT_TYPES.boss,
    name: 'Yürüyen Dev',
    minH: 40,
    maxH: 47,
    speed: 3,
    turn: 0.8,
    hpBase: 2400,
    armored: false,
    legCuts: 3,
    napeCuts: 2,
    aggro: 900,
    dmg: 45,
    xp: 150,
    skins: [0xa04236],
    downTime: 9,
    hairChance: 0,
    asForm: 'muazzam',
    colossal: { kick: 50, aura: 40, dps: 9 },
  },
  // Zırhlı Dev: baştan aşağı metal plakalı, sur ötesinde dolaşan zırhlı dev. Kollarıyla yüzünü kapatıp sura toslar, gedik açar.
  koc: {
    ...GIANT_TYPES.boss,
    name: 'Zırhlı Dev',
    grants: 'koc',
    minH: 18,
    maxH: 21,
    speed: 4.4,
    turn: 1.3,
    hpBase: 2600,
    armored: true,
    legCuts: 4,
    napeCuts: 3,
    aggro: 220,
    dmg: 36,
    xp: 1800,
    bulk: [1.3, 1.3],
    head: [0.9, 0.9],
    arm: 1.1,
    skins: [0x8a7a6c],
    downTime: 8,
    plating: { color: 0x5a636c, trim: 0xa8834a, glow: 0xff9a3a },
    breaker: true,
  },
  // Gök Yıkan: Kanatlı Anormallerin en irisi. Bulut hizasında döner, köylerin üstüne çakılır. Ölüsü yenince Kanat Devi olunur.
  gokyikan: {
    ...GIANT_TYPES.boss,
    name: 'Gök Yıkan',
    grants: 'kanat',
    minH: 21,
    maxH: 21,
    speed: 8.5,
    turn: 2.4,
    hpBase: 1500,
    armored: false,
    legCuts: 3,
    napeCuts: 3,
    aggro: 420,
    dmg: 34,
    xp: 1600,
    bulk: [0.86, 0.86],
    head: [1.1, 1.1],
    arm: 1.15,
    skins: [0x6e5a68],
    downTime: 8,
    face: 7,
    hairChance: 0,
    flies: { alt: 38, air: 7, ground: 9 },
    pounds: { rise: 40, reach: 130, cd: [5, 8], wild: true },
    look: { maw: 0xf6e8ee, claws: 0x1a1420, horns: 0x2a1e28, cracks: true, wings: { skin: 0x7a2432, bone: 0x2e2228 } },
  },
  // Sur baskınının yıkıcısı: surdan uzun bir Muazzam Dev; suru elleri ve ayaklarıyla döver. Ensesi açıktır ama beş temiz kesik ister.
  yikici: {
    ...GIANT_TYPES.boss,
    name: 'Muazzam Dev',
    asForm: 'muazzam',
    minH: 64,
    maxH: 64,
    speed: 2.3,
    turn: 0.7,
    hpBase: 6500,
    armored: false,
    legCuts: 4,
    napeCuts: 5,
    aggro: 90,
    dmg: 60,
    xp: 2500,
    skins: [0xa04236],
    downTime: 8,
  },
};

/** Kemik Nöbetçi: Koruyucu Dev'in göğüs tablasında dolaşan, soluk derili, kemikleri dışarıda ince devler. */
export const MARCH_GUARD: GiantType = {
  ...GIANT_TYPES.normal,
  name: 'Kemik Nöbetçi',
  minH: 6,
  maxH: 8.5,
  speed: 5.6,
  turn: 2.6,
  hpBase: 90,
  aggro: 210,
  dmg: 15,
  xp: 45,
  bulk: [0.7, 0.78],
  head: [0.86, 0.94],
  arm: 1.24,
  skins: [0x8f979c, 0x8a8c90],
  face: 7,
  hairChance: 0,
  look: { muscle: true, belly: 0, beard: undefined, ribs: 0xe8e0cc, skullBone: 0xe8e0cc, boneFace: 0xe8e0cc, claws: 0x3a4a54 },
};

/**
 * Düşman dönüşümcü: oyuncunun girebildiği bir dev formuna dönüşmüş bir düşman.
 * Formun boyu ve rengiyle doğar, o formun Q/E güçlerini oyuncuya karşı kullanır.
 */
export function shifterType(form: TitanDef): GiantType {
  const armored = !!form.opts.armor;
  return {
    kind: 'shifter',
    name: form.name,
    minH: form.height,
    maxH: form.height,
    speed: form.speed * 0.42,
    turn: 2.4,
    hpBase: armored ? CFG.shifter.armoredHp : CFG.shifter.hp,
    hpPerM: 0,
    legCuts: 3,
    napeCuts: 2,
    aggro: 380,
    dmg: 26,
    armored,
    meter: 'boss',
    xp: 350,
    bulk: [form.opts.bulk ?? 1, form.opts.bulk ?? 1],
    head: [form.opts.head ?? 1, form.opts.head ?? 1],
    arm: form.opts.arm ?? 1,
    skins: [form.palette.skin],
    downTime: 6,
    crawl: form.crawl,
    leaps: form.crawl,
    erratic: form.erratic,
    crystal: form.crystal,
  };
}
