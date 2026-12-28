import type { HumanoidOpts, Palette } from '../enemies/humanoid';

export type TitanId = 'ofke' | 'firtina' | 'kaya' | 'zirve' | 'isin' | 'buz' | 'haykiran';
export const TITAN_IDS: TitanId[] = ['ofke', 'firtina', 'kaya', 'zirve', 'isin', 'buz', 'haykiran'];
/** Karakterlere özgü formlar: iğneyle değil, o karakterin kendi gücüyle (bar dolunca) açılır. */
export type InnateId = 'saf' | 'golge' | 'ors' | 'simsek' | 'mancinik' | 'safak' | 'toslayan' | 'uzunkol' | 'avci' | 'koc' | 'coban' | 'anormal' | 'pence' | 'kristal' | 'muazzam' | 'dag' | 'tasiyici' | 'kapan' | 'kanat' | 'trol' | 'ulu';
export const INNATE_IDS: InnateId[] = ['saf', 'golge', 'ors', 'simsek', 'mancinik', 'safak', 'toslayan', 'uzunkol', 'avci', 'koc', 'coban', 'anormal', 'pence', 'kristal', 'muazzam', 'dag', 'tasiyici', 'kapan', 'kanat', 'trol', 'ulu'];
export type FormId = TitanId | InnateId;
export const FORM_IDS: FormId[] = [...TITAN_IDS, ...INNATE_IDS];

/** Bir dev formu gücü. Her tür, aynı kodla farklı sayılarla çalışır. */
export type Ability =
  /**
   * Çevredeki devleri sersemletir. `fill` ise kükreyiş dev barını sonuna kadar doldurur;
   * `call` metre içindeki devler sesi duyup koşarak gelir.
   */
  | { kind: 'stun'; name: string; cost: number; cd: number; radius: number; stun: number; fill?: boolean; call?: number }
  /** Bir süre yumrukları güçlendirir ve zırh kırdırır. */
  | { kind: 'buff'; name: string; cost: number; cd: number; dur: number; mult: number }
  /** Baktığı yöne atılır; yolundaki her şeye çarpar. */
  | { kind: 'rush'; name: string; cost: number; cd: number; speed: number; time: number; dmg: number; hitRadius: number; armorBreak: boolean }
  /** Çevresine anlık hasar verir, ayakta kalanı sersemletir. */
  | { kind: 'burst'; name: string; cost: number; cd: number; radius: number; dmg: number; stun: number; armorBreak: boolean }
  /** Baktığı yönde uzun, dar bir hat boyunca her şeyi yakar. */
  | { kind: 'beam'; name: string; cost: number; cd: number; dmg: number; length: number; width: number; armorBreak: boolean }
  /** Nişan alınan yere kaya (`log` ise kökünden sökülmüş bir ağaç) fırlatır. */
  | { kind: 'throw'; name: string; cost: number; cd: number; dmg: number; radius: number; speed: number; log?: boolean }
  /** Sırttaki tüfekten tek, isabetli bir mermi: bakılan hattaki ilk devi vurur (`width` m genişliğinde hat). */
  | { kind: 'shot'; name: string; cost: number; cd: number; dmg: number; range: number; width: number; armorBreak: boolean }
  /** Sırta fıçı takar; fıçı takılıyken `reach` m içindeki bir ağacı söküp odun olarak fıçıya koyar. */
  | { kind: 'load'; name: string; cost: number; cd: number; reach: number };

export interface TitanDef {
  id: FormId;
  name: string;
  /** Bu forma dönüştüren iğnenin adı (karaktere özgü formlarda boş). */
  needle: string;
  tagline: string;
  /** İğne, ışık sütunu ve parıltı rengi. */
  color: number;
  height: number;
  radius: number;
  speed: number;
  sprint: number;
  /** 0 ise zıplayamaz; Space olduğu yerde tepinir. */
  jump: number;
  gravity: number;
  /** Dev formunda barın saniyede azalma miktarı. */
  drain: number;
  /** Alınan hasarın bara etkisi (küçük = dayanıklı). */
  armor: number;
  camDist: number;
  punch: { name: string; dmg: number; range: number; reach: number; time: number; cost: number; armorBreak: boolean };
  q: Ability;
  e: Ability;
  /** Dev Güçleri sayfasında açılan özel güç (yalnızca dönüşmüş formda dolar). */
  x?: Ability;
  slam: { name: string; cost: number; radius: number; dmg: number };
  /**
   * Hücum Ruhu (formun asıl özelliği): yumruk, tekme ve ısırık `melee` kat sert vurur; gardda ya da gardla
   * karşıladıktan hemen sonra atılan darbe bir de `guard` kat sert vurur, gard daha çok darbe tutar (`block`).
   * Her isabet bir hücum yükü ekler (en çok `max`): her yük bütün güçleri `chain` oranında güçlendirir.
   * Yükler `hold` sn yeni isabet olmazsa söner.
   */
  onslaught?: { melee: number; guard: number; block: number; chain: number; max: number; hold: number };
  /**
   * Ağzıyla taşıma: ısırık değdiğinde F basılı tutulursa dev ağıza alınır (boyu en çok `maxH` oranı kadar olan).
   * Ağızdaki dev her `chomp` sn çiğnenir (yumruğun `dmg` katı), taşımak saniyede `drain` bar yakar;
   * F bırakılınca ya da `time` sn dolunca dev `throw` m/sn hızla baktığı yöne fırlatılır.
   */
  carry?: { maxH: number; chomp: number; dmg: number; drain: number; time: number; throw: number };
  /**
   * Çıldırma: dev formundayken bar `at` oranına (ör. yarısına) inince form çıldırır ve dönüşüm bitene dek öyle kalır.
   * Darbeler `dmg` kat sert, yumruklar `speed` kat kısa sürede, koşu `move` kat hızlı; bar `drain` kat hızlı yanar.
   */
  berserk?: { at: number; dmg: number; speed: number; move: number; drain: number };
  /** Dört ayak üstünde koşar (Pençe Devi). */
  crawl?: boolean;
  /** Çene devleri: Space nişan alınan yere (devin ensesine) atlatır; ense yarı yarıya tutar. */
  napeLeap?: boolean;
  /** Kanatlı: havada Space basılı tutulunca `up` m/sn ile yükselir, bırakınca en çok `glide` m/sn ile süzülür; tavan `ceil` m, uçuş saniyede `drain` bar yakar. */
  flight?: { up: number; glide: number; ceil: number; drain: number };
  /** Anormal: sarsak, düzensiz, çok hızlı hareketler. */
  erratic?: boolean;
  /** Kristal: dönüştüğü yerde bir koza kalır, gövde ona `tether` m'lik bir kabloyla bağlıdır; güçleri kristal diken çıkarır. */
  crystal?: { tether: number };
  /** Kristal çekiç: güçlenince eline dev bir çekiç oluşur; yumruğun erişimi `range` kat, savurması `push` m. */
  hammer?: { range: number; push: number };
  /** Dev yıkıcı: tekmesi suru deler; çevresindeki devleri `aura` m içinde saniyede `dps` can yakan buharla haşlar; ayak izi bırakır. */
  colossal?: { aura: number; dps: number };
  /**
   * Taşıyıcı: sırtında `ammo` mermili bir tüfek ve `wood` kütük alan bir fıçı taşır; formdan çıkınca her kütük `coin` av puanı eder.
   * Yalnızca kol savurur, ısırır ve sıçrar: tekme, gard, tepinme ve buhar yoktur.
   */
  hauler?: { ammo: number; wood: number; coin: number };
  /** Kutudan çıkma ağırlığı. */
  weight: number;
  palette: Palette;
  opts: HumanoidOpts;
}

export const TITANS: Record<TitanId, TitanDef> = {
  // Dengeli dövüşçü: ilk form.
  ofke: {
    id: 'ofke',
    name: 'Öfke Devi',
    needle: 'Kor İğnesi',
    tagline: 'Yumrukla, kükre, ez.',
    color: 0xff7a1a,
    height: 15,
    radius: 2.6,
    speed: 15,
    sprint: 22,
    jump: 24,
    gravity: 42,
    drain: 1.6,
    armor: 1,
    camDist: 30,
    punch: { name: 'Yumruk', dmg: 130, range: 8, reach: 6, time: 0.5, cost: 1.5, armorBreak: false },
    q: { kind: 'stun', name: 'Kükreme', cost: 15, cd: 12, radius: 70, stun: 5 },
    e: { kind: 'buff', name: 'Taş Yumruk', cost: 25, cd: 20, dur: 8, mult: 2.5 },
    slam: { name: 'Ezme', cost: 10, radius: 14, dmg: 80 },
    weight: 30,
    palette: { skin: 0x9a7362, top: 0x8a6557, legs: 0x7a584c, hair: 0x1a1412, hairStyle: 'spiky', eye: 0xff7a1a, glow: 0xff7a1a },
    opts: { style: 'titan', bulk: 1.15, head: 0.95, arm: 1.1, cracks: true },
  },
  // Küçük ve çevik: hızlı vurur, uzağa atılır, barı çabuk yakar, darbeye dayanıksız.
  firtina: {
    id: 'firtina',
    name: 'Fırtına Devi',
    needle: 'Rüzgâr İğnesi',
    tagline: 'Hızlı vur, durma.',
    color: 0x58c8ff,
    height: 11,
    radius: 2,
    speed: 22,
    sprint: 32,
    jump: 34,
    gravity: 46,
    drain: 2,
    armor: 1.4,
    camDist: 24,
    punch: { name: 'Pençe', dmg: 85, range: 6, reach: 4.5, time: 0.28, cost: 1, armorBreak: false },
    q: { kind: 'rush', name: 'Atılım', cost: 10, cd: 3, speed: 80, time: 0.38, dmg: 150, hitRadius: 5, armorBreak: false },
    e: { kind: 'burst', name: 'Girdap', cost: 16, cd: 6, radius: 13, dmg: 170, stun: 1.5, armorBreak: false },
    slam: { name: 'Dalış', cost: 8, radius: 12, dmg: 110 },
    weight: 18,
    palette: { skin: 0xb4c0cc, top: 0x9fb0c0, legs: 0x8a9cae, hair: 0xe8eef4, hairStyle: 'long', eye: 0x58c8ff, glow: 0x58c8ff },
    opts: { style: 'titan', bulk: 0.84, head: 1, arm: 1.2, cracks: true },
  },
  // Taş zırhlı ağır form: yavaş ama darbelere çok dayanıklı; her vuruşu zırh kırar.
  kaya: {
    id: 'kaya',
    name: 'Kaya Devi',
    needle: 'Taş İğnesi',
    tagline: 'Hiçbir şey seni durduramaz.',
    color: 0x8fdc6a,
    height: 17,
    radius: 3.2,
    speed: 10,
    sprint: 15,
    jump: 16,
    gravity: 44,
    drain: 1.2,
    armor: 0.3,
    camDist: 34,
    punch: { name: 'Ağır Yumruk', dmg: 190, range: 8.5, reach: 6.5, time: 0.7, cost: 2.5, armorBreak: true },
    q: { kind: 'rush', name: 'Koç Hücumu', cost: 18, cd: 8, speed: 36, time: 1.4, dmg: 260, hitRadius: 6.5, armorBreak: true },
    e: { kind: 'burst', name: 'Deprem', cost: 22, cd: 12, radius: 28, dmg: 120, stun: 4, armorBreak: true },
    slam: { name: 'Ezme', cost: 10, radius: 16, dmg: 110 },
    weight: 16,
    palette: { skin: 0x86837a, top: 0x767469, legs: 0x6a685e, eye: 0x8fdc6a, glow: 0x8fdc6a },
    opts: { style: 'titan', bulk: 1.42, head: 0.85, arm: 1.05, armor: true, plateColor: 0x5d6156, cracks: true },
  },
  // En büyük form: çok yavaş, zıplayamaz; uzaktan kaya fırlatır, geniş alanı sarsar.
  zirve: {
    id: 'zirve',
    name: 'Zirve Devi',
    needle: 'Doruk İğnesi',
    tagline: 'Uzaktan ez, yeri sars.',
    color: 0xb07cff,
    height: 26,
    radius: 4.6,
    speed: 7.5,
    sprint: 10.5,
    jump: 0,
    gravity: 44,
    drain: 2.4,
    armor: 0.6,
    camDist: 48,
    punch: { name: 'Süpürme', dmg: 170, range: 15, reach: 11, time: 0.9, cost: 3, armorBreak: false },
    q: { kind: 'throw', name: 'Kaya Fırlat', cost: 14, cd: 4, dmg: 260, radius: 13, speed: 75 },
    e: { kind: 'burst', name: 'Sarsıntı', cost: 25, cd: 16, radius: 46, dmg: 60, stun: 6, armorBreak: false },
    slam: { name: 'Tepinme', cost: 10, radius: 20, dmg: 100 },
    weight: 10,
    palette: { skin: 0x8f8497, top: 0x7f7488, legs: 0x6f6578, hair: 0x221a2a, hairStyle: 'long', eye: 0xb07cff, glow: 0xb07cff },
    opts: { style: 'titan', bulk: 1.25, head: 0.8, arm: 1.15, cracks: true },
  },
  // Uzaktan vuran form: ağzından çıkan ışın hattındaki her şeyi deler.
  isin: {
    id: 'isin',
    name: 'Işın Devi',
    needle: 'Işık İğnesi',
    tagline: 'Hizaya sok, yak.',
    color: 0xff4fe0,
    height: 16,
    radius: 2.8,
    speed: 13,
    sprint: 19,
    jump: 22,
    gravity: 44,
    drain: 1.9,
    armor: 0.9,
    camDist: 32,
    punch: { name: 'Kıvılcım', dmg: 120, range: 8, reach: 6, time: 0.45, cost: 1.5, armorBreak: false },
    q: { kind: 'beam', name: 'Işın', cost: 16, cd: 5, dmg: 280, length: 120, width: 8, armorBreak: true },
    e: { kind: 'stun', name: 'Kör Eden Işık', cost: 14, cd: 12, radius: 60, stun: 4.5 },
    slam: { name: 'Ezme', cost: 10, radius: 14, dmg: 90 },
    weight: 9,
    palette: { skin: 0xc9b4cc, top: 0xb8a2bc, legs: 0xa690aa, hair: 0xffd8f6, hairStyle: 'spiky', eye: 0xff4fe0, glow: 0xff4fe0 },
    opts: { style: 'titan', bulk: 1, head: 1, arm: 1.05, cracks: true },
  },
  // Buz zırhlı form: geniş bir alanı uzun süre dondurur, donmuş zırhı koçbaşı gibi kırar.
  buz: {
    id: 'buz',
    name: 'Buz Devi',
    needle: 'Kırağı İğnesi',
    tagline: 'Dondur, sonra kır.',
    color: 0x3f6bff,
    height: 14,
    radius: 2.5,
    speed: 14,
    sprint: 20,
    jump: 24,
    gravity: 44,
    drain: 1.5,
    armor: 0.7,
    camDist: 29,
    punch: { name: 'Buz Pençesi', dmg: 115, range: 7.5, reach: 5.5, time: 0.45, cost: 1.5, armorBreak: false },
    q: { kind: 'burst', name: 'Ayaz', cost: 15, cd: 9, radius: 42, dmg: 45, stun: 7, armorBreak: false },
    e: { kind: 'rush', name: 'Buz Kırıcı', cost: 14, cd: 6, speed: 60, time: 0.6, dmg: 220, hitRadius: 5.5, armorBreak: true },
    slam: { name: 'Kırağı', cost: 9, radius: 15, dmg: 100 },
    weight: 9,
    palette: { skin: 0xa8c0e0, top: 0x98b0d2, legs: 0x869fc4, hair: 0xe8f4ff, hairStyle: 'spiky', eye: 0x3f6bff, glow: 0x7fa8ff },
    opts: { style: 'titan', bulk: 1.12, head: 0.92, arm: 1.08, armor: true, plateColor: 0xd4e8ff, cracks: true },
  },
  // Dağınık uzun saçlı, sıradan devler gibi çıplak tenli iri dövüşçü. Asıl özelliği Hücum Ruhu: yakın dövüşte
  // her darbesi sert, gardda daha da sert; art arda isabetlerle bütün güçleri güçlenir. Kükreyişi barını doldurur.
  haykiran: {
    id: 'haykiran',
    name: 'Hücum Devi',
    needle: 'Hücum İğnesi',
    tagline: 'Saldır, durma, yık.',
    color: 0x36f0b0,
    height: 18,
    radius: 3,
    speed: 16,
    sprint: 24,
    jump: 25,
    gravity: 42,
    drain: 1.5,
    armor: 0.85,
    camDist: 35,
    punch: { name: 'Yumruk', dmg: 150, range: 9, reach: 7, time: 0.48, cost: 1.5, armorBreak: false },
    q: { kind: 'buff', name: 'Sertleşme', cost: 22, cd: 16, dur: 9, mult: 2.6 },
    e: { kind: 'stun', name: 'Kükreme', cost: 5, cd: 60, radius: 80, stun: 4, fill: true, call: 450 },
    slam: { name: 'Ezme', cost: 9, radius: 15, dmg: 95 },
    onslaught: { melee: 1.3, guard: 1.5, block: 0.9, chain: 0.08, max: 6, hold: 4 },
    carry: { maxH: 0.95, chomp: 0.7, dmg: 0.35, drain: 2, time: 8, throw: 24 },
    berserk: { at: 0.5, dmg: 1.4, speed: 0.75, move: 1.25, drain: 1.25 },
    weight: 8,
    // Ten sıradan devlerinki gibi baştan aşağı aynı renk; çatlak yok, yalnızca gözler parlar.
    palette: { skin: 0xc9a58c, top: 0xc9a58c, legs: 0xc9a58c, sleeve: 0xc9a58c, hair: 0x2a1a10, hairStyle: 'wild', eye: 0x36f0b0, glow: 0x36f0b0 },
    opts: { style: 'titan', bulk: 1.05, head: 0.94, arm: 1.1 },
  },
};

/** Karakterlere özgü formlar. Kutulardan çıkmazlar (ağırlık 0). */
export const INNATE: Record<InnateId, TitanDef> = {
  // Saf Dev: surların dışında dolaşan sıradan devlerden biri gibi. Orta boylu, dengeli, gösterişsiz; ilk alınan dev formu.
  saf: {
    id: 'saf',
    name: 'Saf Dev',
    needle: '',
    tagline: 'Sıradan bir dev. Bu kez içinde sen varsın.',
    color: 0xe0b08a,
    height: 10,
    radius: 1.9,
    speed: 16,
    sprint: 24,
    jump: 24,
    gravity: 44,
    drain: 1.5,
    armor: 1.15,
    camDist: 23,
    punch: { name: 'Yumruk', dmg: 90, range: 6, reach: 4.5, time: 0.42, cost: 1.2, armorBreak: false },
    q: { kind: 'stun', name: 'Böğürme', cost: 12, cd: 12, radius: 45, stun: 3.5 },
    e: { kind: 'rush', name: 'Kapaklanma', cost: 12, cd: 6, speed: 48, time: 0.5, dmg: 140, hitRadius: 5, armorBreak: false },
    slam: { name: 'Tepinme', cost: 8, radius: 11, dmg: 85 },
    weight: 0,
    palette: { skin: 0xd0a68a, top: 0xd0a68a, legs: 0xc89c80, sleeve: 0xd0a68a, hair: 0x4a3222, hairStyle: 'short', eye: 0x5a4632 },
    opts: { style: 'titan', bulk: 1, head: 1.16, arm: 1.02, face: 3, belly: 0.3 },
  },
  // Küçük suikastçı: en hızlı form, arka arkaya atılır.
  golge: {
    id: 'golge',
    name: 'Gölge Devi',
    needle: '',
    tagline: 'Görmeden önce biter.',
    color: 0x3fe0c5,
    height: 9,
    radius: 1.7,
    speed: 26,
    sprint: 36,
    jump: 38,
    gravity: 46,
    drain: 1.7,
    armor: 1.5,
    camDist: 21,
    punch: { name: 'Hançer', dmg: 80, range: 5.5, reach: 4, time: 0.22, cost: 1, armorBreak: false },
    q: { kind: 'rush', name: 'Gölge Adımı', cost: 8, cd: 2, speed: 95, time: 0.3, dmg: 170, hitRadius: 4.5, armorBreak: false },
    e: { kind: 'stun', name: 'Sis', cost: 14, cd: 10, radius: 45, stun: 4 },
    slam: { name: 'Pusu', cost: 7, radius: 10, dmg: 130 },
    weight: 0,
    palette: { skin: 0x4a4658, top: 0x3e3a4c, legs: 0x343042, hair: 0x111018, hairStyle: 'short', eye: 0x3fe0c5, glow: 0x3fe0c5 },
    opts: { style: 'titan', bulk: 0.78, head: 1.02, arm: 1.25, cracks: true },
  },
  // Kızgın demir zırhlı çekiççi: en ağır yumruk, her darbesi zırh kırar.
  ors: {
    id: 'ors',
    name: 'Örs Devi',
    needle: '',
    tagline: 'Döv, kır, yeniden döv.',
    color: 0xff4a2a,
    height: 19,
    radius: 3.5,
    speed: 9,
    sprint: 13.5,
    jump: 14,
    gravity: 44,
    drain: 1.3,
    armor: 0.25,
    camDist: 37,
    punch: { name: 'Çekiç', dmg: 230, range: 9, reach: 7, time: 0.8, cost: 3, armorBreak: true },
    q: { kind: 'buff', name: 'Kızgın Demir', cost: 20, cd: 18, dur: 10, mult: 2 },
    e: { kind: 'burst', name: 'Örs Darbesi', cost: 24, cd: 10, radius: 22, dmg: 240, stun: 3, armorBreak: true },
    slam: { name: 'Ezme', cost: 10, radius: 17, dmg: 130 },
    weight: 0,
    palette: { skin: 0x6b5a50, top: 0x5c4c44, legs: 0x4e403a, eye: 0xff4a2a, glow: 0xff4a2a },
    opts: { style: 'titan', bulk: 1.5, head: 0.82, arm: 1.1, armor: true, plateColor: 0x3a3432, cracks: true },
  },
  // Yıldırım çağıran: orta boy, kısa bekleme süreli patlamalar ve geniş sersemletme.
  simsek: {
    id: 'simsek',
    name: 'Şimşek Devi',
    needle: '',
    tagline: 'Önce ışık, sonra ses.',
    color: 0xffe94a,
    height: 13,
    radius: 2.3,
    speed: 18,
    sprint: 27,
    jump: 30,
    gravity: 44,
    drain: 2.1,
    armor: 1.1,
    camDist: 27,
    punch: { name: 'Kırbaç', dmg: 110, range: 9, reach: 6, time: 0.35, cost: 1.5, armorBreak: false },
    q: { kind: 'burst', name: 'Yıldırım', cost: 14, cd: 5, radius: 18, dmg: 220, stun: 2, armorBreak: false },
    e: { kind: 'stun', name: 'Gök Gürültüsü', cost: 18, cd: 14, radius: 90, stun: 6 },
    slam: { name: 'Çakım', cost: 9, radius: 15, dmg: 120 },
    weight: 0,
    palette: { skin: 0xd8cfa8, top: 0xc8bf98, legs: 0xb4ab86, hair: 0xfff4b0, hairStyle: 'long', eye: 0xffe94a, glow: 0xffe94a },
    opts: { style: 'titan', bulk: 0.95, head: 0.98, arm: 1.18, cracks: true },
  },
  // Uzun kollu atıcı: kısa aralıklarla uzağa kaya fırlatır.
  mancinik: {
    id: 'mancinik',
    name: 'Mancınık Devi',
    needle: '',
    tagline: 'Yaklaşmalarına gerek yok.',
    color: 0xc9a06a,
    height: 21,
    radius: 3.8,
    speed: 9,
    sprint: 13,
    jump: 12,
    gravity: 44,
    drain: 1.9,
    armor: 0.7,
    camDist: 40,
    punch: { name: 'Savurma', dmg: 150, range: 12, reach: 9, time: 0.75, cost: 2.5, armorBreak: false },
    q: { kind: 'throw', name: 'Kaya At', cost: 9, cd: 2.2, dmg: 240, radius: 12, speed: 95 },
    e: { kind: 'burst', name: 'Yer Yaran', cost: 22, cd: 12, radius: 30, dmg: 150, stun: 3.5, armorBreak: true },
    slam: { name: 'Tepinme', cost: 10, radius: 18, dmg: 100 },
    weight: 0,
    palette: { skin: 0xa08060, top: 0x8e7052, legs: 0x7c6146, hair: 0x5a3a20, hairStyle: 'long', eye: 0xc9a06a, glow: 0xc9a06a },
    opts: { style: 'titan', bulk: 1.05, head: 0.86, arm: 1.38, cracks: true },
  },
  // Son simyacının formu: büyük, hızlı ve barı en yavaş yakan form.
  safak: {
    id: 'safak',
    name: 'Şafak Devi',
    needle: '',
    tagline: 'Karanlık burada biter.',
    color: 0xfff0c0,
    height: 22,
    radius: 3.6,
    speed: 14,
    sprint: 20,
    jump: 22,
    gravity: 44,
    drain: 1.1,
    armor: 0.5,
    camDist: 40,
    punch: { name: 'Işık Yumruğu', dmg: 210, range: 11, reach: 8, time: 0.55, cost: 2, armorBreak: true },
    q: { kind: 'stun', name: 'Şafak Çanı', cost: 16, cd: 10, radius: 80, stun: 6 },
    e: { kind: 'buff', name: 'Tan Ateşi', cost: 22, cd: 16, dur: 12, mult: 2.2 },
    slam: { name: 'Göktaşı', cost: 10, radius: 22, dmg: 160 },
    weight: 0,
    palette: { skin: 0xe8e2d8, top: 0xd8d0c2, legs: 0xc4bcae, hair: 0xffffff, hairStyle: 'long', eye: 0xfff0c0, glow: 0xfff0c0 },
    opts: { style: 'titan', bulk: 1.1, head: 0.88, arm: 1.12, cracks: true },
  },
  // Toslayanın formu: kalın, kısa boyunlu; başını eğip uzağa toslar, yeri tepip sersemletir.
  toslayan: {
    id: 'toslayan',
    name: 'Toslayan Devi',
    needle: '',
    tagline: 'Önüne çıkan devrilir.',
    color: 0xe0703a,
    height: 15,
    radius: 3.3,
    speed: 14,
    sprint: 21,
    jump: 18,
    gravity: 44,
    drain: 1.5,
    armor: 0.6,
    camDist: 32,
    punch: { name: 'Omuz Darbesi', dmg: 160, range: 8, reach: 6, time: 0.5, cost: 2, armorBreak: false },
    q: { kind: 'rush', name: 'Tos', cost: 12, cd: 4, speed: 75, time: 0.9, dmg: 260, hitRadius: 6.5, armorBreak: true },
    e: { kind: 'burst', name: 'Yer Tepme', cost: 18, cd: 9, radius: 20, dmg: 160, stun: 2.5, armorBreak: false },
    slam: { name: 'Ezme', cost: 9, radius: 15, dmg: 110 },
    weight: 0,
    palette: { skin: 0xa86e54, top: 0x9a624a, legs: 0x8a5640, eye: 0xe0703a, glow: 0xe0703a },
    opts: { style: 'titan', bulk: 1.55, head: 0.8, arm: 1.02, cracks: true },
  },
  // Uzunkolun formu: sırık gibi, kolları dizini geçer; uzaktan savurur, kapan kurar, taş fırlatır.
  uzunkol: {
    id: 'uzunkol',
    name: 'Uzunkol Devi',
    needle: '',
    tagline: 'Eli her yere yetişir.',
    color: 0x8ad0c8,
    height: 20,
    radius: 2.8,
    speed: 12,
    sprint: 18,
    jump: 20,
    gravity: 44,
    drain: 1.6,
    armor: 0.9,
    camDist: 38,
    punch: { name: 'Uzun Savuruş', dmg: 150, range: 14, reach: 12, time: 0.6, cost: 2, armorBreak: false },
    q: { kind: 'stun', name: 'Kapan', cost: 14, cd: 9, radius: 55, stun: 4 },
    e: { kind: 'throw', name: 'Taş Fırlat', cost: 10, cd: 3, dmg: 200, radius: 10, speed: 95 },
    slam: { name: 'Tepinme', cost: 9, radius: 14, dmg: 100 },
    weight: 0,
    palette: { skin: 0xb0a090, top: 0xa49484, legs: 0x968676, hair: 0x2a2420, hairStyle: 'long', eye: 0x8ad0c8, glow: 0x8ad0c8 },
    opts: { style: 'titan', bulk: 0.74, head: 0.84, arm: 1.75, cracks: true },
  },
  // Kız Dev'in formu: derisiz, kasları dışarıda; dörtnala yetişen koşucu, atılıp çarpar, yeri dövüp sarsar.
  avci: {
    id: 'avci',
    name: 'Kız Dev',
    needle: '',
    tagline: 'Kaçan yetişilir.',
    color: 0x7dff9a,
    height: 22,
    radius: 3,
    speed: 22,
    sprint: 33,
    jump: 26,
    gravity: 44,
    drain: 1.6,
    armor: 0.8,
    camDist: 40,
    punch: { name: 'Pençe', dmg: 160, range: 9, reach: 7, time: 0.42, cost: 1.5, armorBreak: false },
    q: { kind: 'rush', name: 'Av Atılımı', cost: 12, cd: 4, speed: 70, time: 0.8, dmg: 230, hitRadius: 7, armorBreak: false },
    e: { kind: 'burst', name: 'Kök Sarsıntısı', cost: 20, cd: 10, radius: 32, dmg: 150, stun: 3, armorBreak: false },
    slam: { name: 'Dalış', cost: 9, radius: 16, dmg: 130 },
    weight: 0,
    palette: { skin: 0xc0907a, top: 0xb4544a, legs: 0xa24a42, sleeve: 0xaa4e44, hair: 0xe2c468, hairStyle: 'long', eye: 0x7dff9a, glow: 0x7dff9a },
    opts: { style: 'titan', bulk: 0.88, head: 0.92, arm: 1.08, female: true, muscle: true },
  },
  // Zırhlı Dev'in formu: baştan aşağı metal plaka; neredeyse yıkılmaz, zırhına rağmen çok hızlı koşar, toslayıp zırh deler.
  koc: {
    id: 'koc',
    name: 'Zırhlı Dev',
    needle: '',
    tagline: 'Duvar diye bir şey yok.',
    color: 0xff9a3a,
    height: 19,
    radius: 3.4,
    speed: 19,
    sprint: 31,
    jump: 18,
    gravity: 44,
    drain: 0.7,
    armor: 0.09,
    camDist: 37,
    punch: { name: 'Demir Yumruk', dmg: 310, range: 9, reach: 7, time: 0.5, cost: 2.5, armorBreak: true },
    q: { kind: 'rush', name: 'Sur Delen', cost: 16, cd: 7, speed: 84, time: 1.2, dmg: 460, hitRadius: 7, armorBreak: true },
    e: { kind: 'buff', name: 'Kızgın Plaka', cost: 22, cd: 18, dur: 10, mult: 2.2 },
    slam: { name: 'Ezme', cost: 10, radius: 16, dmg: 130 },
    weight: 0,
    palette: { skin: 0x8a7a6c, top: 0x7e6e60, legs: 0x705f52, hair: 0x9a958c, hairStyle: 'short', eye: 0xff9a3a, glow: 0xff9a3a },
    opts: { style: 'titan', bulk: 1.3, head: 0.9, arm: 1.1, plating: { color: 0x5a636c, trim: 0xa8834a, glow: 0xff9a3a } },
  },
  // Canavar Dev'in formu: kürklü, boynuzlu; dev kaya fırlatır, kükreyişiyle çevreyi sindirir.
  coban: {
    id: 'coban',
    name: 'Canavar Dev',
    needle: '',
    tagline: 'Sürü onu dinler.',
    color: 0xc8a070,
    height: 24,
    radius: 4,
    speed: 10,
    sprint: 14,
    jump: 12,
    gravity: 44,
    drain: 1.4,
    armor: 0.55,
    camDist: 43,
    punch: { name: 'Pençe', dmg: 190, range: 12, reach: 9, time: 0.7, cost: 2.5, armorBreak: false },
    q: { kind: 'throw', name: 'Dev Kaya', cost: 10, cd: 2.6, dmg: 320, radius: 16, speed: 90 },
    e: { kind: 'stun', name: 'Buyruk Kükreyişi', cost: 20, cd: 14, radius: 120, stun: 6 },
    slam: { name: 'Tepinme', cost: 10, radius: 20, dmg: 140 },
    weight: 0,
    palette: { skin: 0x5c483a, top: 0x5c483a, legs: 0x54412f, eye: 0xc8a070, glow: 0xc8a070 },
    opts: { style: 'titan', bulk: 1.2, head: 0.95, arm: 1.55, fur: { color: 0x4a3628, tip: 0x8a6c50 }, horns: 0xb4a27e },
  },
  // Anormal Dev'in formu: sarsak, ne yapacağı belli olmayan, çok hızlı bir dev.
  anormal: {
    id: 'anormal',
    name: 'Anormal Dev',
    needle: '',
    tagline: 'Kimse ne yapacağını bilemez.',
    color: 0xe0c060,
    height: 14,
    radius: 2.2,
    speed: 26,
    sprint: 40,
    jump: 30,
    gravity: 46,
    drain: 1.5,
    armor: 1.1,
    camDist: 28,
    punch: { name: 'Savuruş', dmg: 140, range: 8, reach: 6, time: 0.3, cost: 1.2, armorBreak: false },
    q: { kind: 'rush', name: 'Çılgın Atılış', cost: 10, cd: 3, speed: 90, time: 0.45, dmg: 200, hitRadius: 6, armorBreak: false },
    e: { kind: 'burst', name: 'Savrulma', cost: 14, cd: 7, radius: 16, dmg: 180, stun: 2, armorBreak: false },
    slam: { name: 'Düşüş', cost: 8, radius: 13, dmg: 120 },
    weight: 0,
    palette: { skin: 0xcfa892, top: 0xcfa892, legs: 0xcfa892, sleeve: 0xcfa892, eye: 0xe0c060, glow: 0xe0c060 },
    opts: { style: 'titan', bulk: 0.8, head: 1.25, arm: 1.25 },
    erratic: true,
  },
  // Pençe Devi: kemik yüzlü, aslan yeleli, uzun pençeli küçük dev. Dört ayak üstünde çok hızlı koşar, çok yükseğe sıçrar, barı zor biter.
  pence: {
    id: 'pence',
    name: 'Pençe Devi',
    needle: '',
    tagline: 'Pençe önce gelir.',
    color: 0xffc04a,
    height: 13,
    radius: 2.2,
    speed: 25,
    sprint: 40,
    jump: 42,
    gravity: 46,
    drain: 0.85,
    armor: 0.9,
    camDist: 27,
    punch: { name: 'Pençe', dmg: 165, range: 8, reach: 6, time: 0.3, cost: 1.2, armorBreak: false },
    q: { kind: 'rush', name: 'Sıçrayış', cost: 10, cd: 3, speed: 85, time: 0.5, dmg: 230, hitRadius: 6, armorBreak: true },
    e: { kind: 'burst', name: 'Pençe Fırtınası', cost: 16, cd: 8, radius: 15, dmg: 220, stun: 1.5, armorBreak: false },
    slam: { name: 'Üstüne Atla', cost: 8, radius: 13, dmg: 170 },
    weight: 0,
    palette: { skin: 0x7a5a44, top: 0x7a5a44, legs: 0x6e503c, sleeve: 0x7a5a44, hair: 0x6e4a28, hairStyle: 'mane', eye: 0xffc04a, glow: 0xffc04a },
    opts: { style: 'titan', bulk: 0.88, head: 0.95, arm: 1.15, boneFace: 0xe8dcc4, claws: 0xf2ecdc, maw: 0xf6efdc },
    crawl: true,
    napeLeap: true,
  },
  // Kristal Dev: bembeyaz, ağzının iki yanında beyaz çizgiler ve aralarında kızıllık. Dönüştüğü yerde kozası kalır, ona kabloyla bağlıdır.
  kristal: {
    id: 'kristal',
    name: 'Kristal Dev',
    needle: '',
    tagline: 'Toprak onun silahı.',
    color: 0xbfe8ff,
    height: 18,
    radius: 2.8,
    speed: 13,
    sprint: 19,
    jump: 20,
    gravity: 42,
    drain: 1.3,
    armor: 0.7,
    camDist: 34,
    punch: { name: 'Yumruk', dmg: 160, range: 9, reach: 7, time: 0.55, cost: 1.5, armorBreak: false },
    q: { kind: 'burst', name: 'Kristal Dikenler', cost: 18, cd: 8, radius: 28, dmg: 240, stun: 2, armorBreak: true },
    e: { kind: 'buff', name: 'Kristal Çekiç', cost: 22, cd: 16, dur: 12, mult: 2.4 },
    slam: { name: 'Dev Diken', cost: 14, radius: 18, dmg: 300 },
    weight: 0,
    palette: { skin: 0xf2f0ec, top: 0xf2f0ec, legs: 0xeceae4, sleeve: 0xf2f0ec, eye: 0xff6a5a, glow: 0xff6a5a },
    opts: { style: 'titan', bulk: 1.02, head: 0.94, arm: 1.08, stripes: { color: 0xffffff, accent: 0xc8322a } },
    crystal: { tether: 150 },
    hammer: { range: 1.9, push: 9 },
  },
  // Muazzam Dev'in formu: kastan gövde, dışarı çıkmış kaburgalar ve kafatası kemiği; buharı çevresini haşlar, tekmesi suru deler.
  muazzam: {
    id: 'muazzam',
    name: 'Muazzam Dev',
    needle: '',
    tagline: 'Sur, adım kadar.',
    color: 0xff7a4a,
    height: 45,
    radius: 6,
    speed: 8,
    sprint: 12,
    jump: 0,
    gravity: 44,
    drain: 1.7,
    armor: 0.35,
    camDist: 100,
    punch: { name: 'Ezen Yumruk', dmg: 360, range: 18, reach: 15, time: 1, cost: 3, armorBreak: true },
    q: { kind: 'burst', name: 'Kaynar Buhar', cost: 18, cd: 9, radius: 60, dmg: 230, stun: 2, armorBreak: false },
    e: { kind: 'stun', name: 'Dev Kükreyişi', cost: 16, cd: 14, radius: 110, stun: 4 },
    slam: { name: 'Tepinme', cost: 12, radius: 34, dmg: 280 },
    weight: 0,
    palette: { skin: 0xa04236, top: 0xa04236, legs: 0x963c30, sleeve: 0xa04236, eye: 0xff9a4a, glow: 0xff9a4a },
    opts: { style: 'titan', bulk: 1.05, head: 0.95, arm: 1.1, muscle: true, feet: 1.6, ribs: 0xe8dcc4, skullBone: 0xe8dcc4 },
    colossal: { aura: 40, dps: 160 },
  },
  // Dağ Devi'nin formu: bütün devlerin en irisi; kastan gövde, dev ayaklar. Tekmesi suru deler, buharı çevresini haşlar.
  dag: {
    id: 'dag',
    name: 'Dağ Devi',
    needle: '',
    tagline: 'Gölgesi bir köyü örter.',
    color: 0xff5a2a,
    height: 60,
    radius: 8,
    speed: 7,
    sprint: 10,
    jump: 0,
    gravity: 44,
    drain: 1.9,
    armor: 0.3,
    camDist: 130,
    punch: { name: 'Dağ Yumruğu', dmg: 420, range: 22, reach: 19, time: 1.15, cost: 3, armorBreak: true },
    q: { kind: 'burst', name: 'Kaynar Buhar', cost: 20, cd: 10, radius: 75, dmg: 260, stun: 2, armorBreak: false },
    e: { kind: 'stun', name: 'Dağ Kükreyişi', cost: 18, cd: 15, radius: 140, stun: 5 },
    slam: { name: 'Tepinme', cost: 14, radius: 44, dmg: 320 },
    weight: 0,
    palette: { skin: 0x9a3a30, top: 0x9a3a30, legs: 0x8e352b, sleeve: 0x9a3a30, eye: 0xffb04a, glow: 0xffb04a },
    opts: { style: 'titan', bulk: 0.95, head: 0.9, arm: 1.05, muscle: true, feet: 2.1 },
    colossal: { aura: 55, dps: 200 },
  },
  // Taşıyıcı Dev: iri, dört ayak üstünde yürüyen yük devi; az vurur ama ağaçların üstünden sıçrar. Sırtında uzun namlulu bir tüfek ve odun fıçısı taşır; buhar çıkaramaz.
  tasiyici: {
    id: 'tasiyici',
    name: 'Taşıyıcı Dev',
    needle: '',
    tagline: 'Yükü sırtında, namlusu ufukta.',
    color: 0xd8b25a,
    height: 20,
    radius: 3.2,
    speed: 16,
    sprint: 24,
    jump: 66,
    gravity: 44,
    drain: 0.8,
    armor: 0.75,
    camDist: 38,
    punch: { name: 'Kol Savurma', dmg: 60, range: 11, reach: 8, time: 0.6, cost: 1.5, armorBreak: false },
    q: { kind: 'shot', name: 'Sırt Tüfeği', cost: 5, cd: 2.4, dmg: 170, range: 420, width: 5, armorBreak: true },
    e: { kind: 'load', name: 'Fıçı', cost: 2, cd: 1, reach: 20 },
    slam: { name: 'Tepinme', cost: 1, radius: 0, dmg: 0 }, // kullanılmaz: Taşıyıcı tepinmez
    weight: 0,
    palette: { skin: 0x8f8a6e, top: 0x8f8a6e, legs: 0x827d63, sleeve: 0x8f8a6e, eye: 0xd8b25a, glow: 0xd8b25a },
    opts: { style: 'titan', bulk: 1.12, head: 1.02, arm: 1.2, belly: 0.5 },
    crawl: true,
    hauler: { ammo: 6, wood: 6, coin: 60 },
  },
  // Kapan Devi: yerde dört ayak üstünde deli gibi koşan, koca çeneli anormal. Çıplak derili, yüzü öfkeden çarpılmış.
  kapan: {
    id: 'kapan',
    name: 'Kapan Devi',
    needle: '',
    tagline: 'Kapanınca açılmaz.',
    color: 0xff8a5a,
    height: 11,
    radius: 2,
    speed: 30,
    sprint: 47,
    jump: 34,
    gravity: 46,
    drain: 1.1,
    armor: 1.05,
    camDist: 25,
    punch: { name: 'Pençe', dmg: 140, range: 7, reach: 5, time: 0.26, cost: 1.1, armorBreak: false },
    q: { kind: 'rush', name: 'Çene Kapanı', cost: 10, cd: 2.6, speed: 100, time: 0.42, dmg: 260, hitRadius: 5.5, armorBreak: true },
    e: { kind: 'stun', name: 'Diş Gıcırtısı', cost: 12, cd: 9, radius: 48, stun: 3.5 },
    slam: { name: 'Çullanma', cost: 8, radius: 12, dmg: 150 },
    weight: 0,
    palette: { skin: 0xc48a74, top: 0xc48a74, legs: 0xb67c66, sleeve: 0xc48a74, hair: 0x3a241a, hairStyle: 'wild', eye: 0xff8a5a, glow: 0xffc08a },
    opts: { style: 'titan', bulk: 0.78, head: 1.22, arm: 1.22, face: 7, maw: 0xf4ead0, claws: 0x4a3a30 },
    crawl: true,
    erratic: true,
    napeLeap: true,
  },
  // Kanat Devi: sırtında yarasa kanatları olan uçan anormal. Süzülür, yükselir, havadan enseye iner; ince kemikli ve kırılgandır.
  kanat: {
    id: 'kanat',
    name: 'Kanat Devi',
    needle: '',
    tagline: 'Gölge yukarıdan düşer.',
    color: 0xa88aff,
    height: 12,
    radius: 2,
    speed: 20,
    sprint: 34,
    jump: 30,
    gravity: 40,
    drain: 1,
    armor: 1.25,
    camDist: 30,
    punch: { name: 'Pençe', dmg: 130, range: 7, reach: 5.5, time: 0.3, cost: 1.1, armorBreak: false },
    q: { kind: 'rush', name: 'Pike', cost: 10, cd: 3, speed: 92, time: 0.6, dmg: 240, hitRadius: 6, armorBreak: false },
    e: { kind: 'stun', name: 'Gök Çığlığı', cost: 13, cd: 10, radius: 60, stun: 4 },
    slam: { name: 'Dalış', cost: 9, radius: 14, dmg: 180 },
    weight: 0,
    palette: { skin: 0x9a8a9a, top: 0x8e7e90, legs: 0x827284, sleeve: 0x8e7e90, eye: 0xc8a8ff, glow: 0xc8a8ff },
    opts: { style: 'titan', bulk: 0.74, head: 1.12, arm: 1.12, face: 6, maw: 0xf0e6f4, claws: 0x2a2030, wings: { skin: 0x5a3a52, bone: 0x8a7488 } },
    napeLeap: true,
    flight: { up: 19, glide: 5, ceil: 120, drain: 1.2 },
  },
  // Trol Dev: yosun tenli, alaycı, uzun kollu. Yerde ondan hızlısı yoktur; söktüğü ağacı mızrak gibi fırlatır.
  trol: {
    id: 'trol',
    name: 'Trol Dev',
    needle: '',
    tagline: 'Önce güler, sonra koşar.',
    color: 0x9ac86a,
    height: 13,
    radius: 2.3,
    speed: 31,
    sprint: 52,
    jump: 32,
    gravity: 46,
    drain: 1.25,
    armor: 1.05,
    camDist: 28,
    punch: { name: 'Şamar', dmg: 150, range: 8.5, reach: 6.5, time: 0.3, cost: 1.2, armorBreak: false },
    q: { kind: 'rush', name: 'Kapıp Kaçma', cost: 10, cd: 2.8, speed: 105, time: 0.5, dmg: 230, hitRadius: 6, armorBreak: false },
    e: { kind: 'stun', name: 'Alaylı Kahkaha', cost: 13, cd: 10, radius: 60, stun: 4.5 },
    slam: { name: 'Kök Söktüren', cost: 9, radius: 15, dmg: 170 },
    weight: 0,
    palette: { skin: 0x6f8660, top: 0x6f8660, legs: 0x647a5a, sleeve: 0x6f8660, hair: 0x2c3a24, hairStyle: 'mane', eye: 0xd8ff7a, glow: 0xb8f07a },
    opts: { style: 'titan', bulk: 1.14, head: 1.12, arm: 1.3, face: 9, ears: 0x6f8660, belly: 0.3 },
  },
  // Ulu Dev: dev yıkıcıların en büyüğü. Beline inen kır saçlı, sakallı, gözü öfkeyle yanan; kastan gövdesinin çatlaklarından kor sızar.
  ulu: {
    id: 'ulu',
    name: 'Ulu Dev',
    needle: '',
    tagline: 'Yürüyünce ufuk oynar.',
    color: 0xffa04a,
    height: 85,
    radius: 11,
    speed: 7.5,
    sprint: 11,
    jump: 0,
    gravity: 44,
    drain: 2.1,
    armor: 0.24,
    camDist: 175,
    punch: { name: 'Ulu Yumruk', dmg: 520, range: 30, reach: 26, time: 1.25, cost: 3, armorBreak: true },
    q: { kind: 'burst', name: 'Kor Buharı', cost: 22, cd: 11, radius: 100, dmg: 320, stun: 2.5, armorBreak: false },
    e: { kind: 'stun', name: 'Ulu Kükreyişi', cost: 20, cd: 16, radius: 190, stun: 5.5 },
    slam: { name: 'Tepinme', cost: 15, radius: 60, dmg: 400 },
    weight: 0,
    palette: { skin: 0x8a3c30, top: 0x7e342a, legs: 0x722e25, sleeve: 0x7e342a, hair: 0xb8b0a4, hairStyle: 'mane', eye: 0xffc04a, glow: 0xffa04a },
    opts: { style: 'titan', bulk: 1.02, head: 0.98, arm: 1.12, muscle: true, cracks: true, feet: 1.7, ribs: 0xe0d2b8, face: 6, beard: { color: 0xa8a094, long: true } },
    colossal: { aura: 70, dps: 240 },
  },
};

/** Tüm formlar: iğneyle açılanlar ve karakterlere özgü olanlar. */
export const FORMS: Record<FormId, TitanDef> = { ...TITANS, ...INNATE };

/** 0..1 arası bir zarla, ağırlıklara göre bir form seçer (kutulardaki iğne türü). */
export function rollTitan(roll: number): TitanId {
  const total = TITAN_IDS.reduce((sum, id) => sum + TITANS[id].weight, 0);
  let acc = 0;
  for (const id of TITAN_IDS) {
    acc += TITANS[id].weight / total;
    if (roll < acc) return id;
  }
  return 'ofke';
}

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
