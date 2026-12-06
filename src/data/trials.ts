import type { CommonKind } from '../enemies/giantTypes';

/** Büyük Baskınlar: O tuşuyla açılan sayfadan başlatılan, puanlanan ve sandık kazandıran karşılaşmalar. */
export type TrialId = 'suru' | 'kiz' | 'gemi' | 'muazzam' | 'ofke';
export type TrialKind = 'field' | 'duel' | 'bay' | 'wall' | 'town';

export interface TrialDef {
  id: TrialId;
  name: string;
  kind: TrialKind;
  /** Zorluk: 1 en kolay, 5 en zor. */
  diff: 1 | 2 | 3 | 4 | 5;
  label: string;
  desc: string;
  /** Hedef süre (sn): bu sürede bitiren tam süre puanı alır. */
  par: number;
  /** Tam puan; av puanı ve XP ödülü de derecenin oranına göre verilir. */
  base: number;
  coins: number;
  xp: number;
  /** Kazanılan sandıkların cinsi: 0 tahta, 1 demir, 2 altın. */
  chest: 0 | 1 | 2;
}

export const TRIALS: TrialDef[] = [
  {
    id: 'suru',
    name: 'Sürü Baskını',
    kind: 'field',
    diff: 1,
    label: 'EN KOLAY',
    desc: 'Taç Suru’nun içine üç sürü art arda girer; her sürüde 2–3 dev var. Hepsini indir.',
    par: 150,
    base: 1000,
    coins: 500,
    xp: 400,
    chest: 0,
  },
  {
    id: 'kiz',
    name: 'Kız Dev Baskını',
    kind: 'duel',
    diff: 2,
    label: 'KOLAY',
    desc: 'Taç Suru’nun içinde Kız Dev’le dövüş. Canı yarıya inince sura tırmanır ve Hücum Devi gelir; onu indir, sonra surdan inen Kız Dev’in kalan canını bitir.',
    par: 300,
    base: 1600,
    coins: 900,
    xp: 700,
    chest: 0,
  },
  {
    id: 'gemi',
    name: 'Zırhlı Dev Baskını',
    kind: 'bay',
    diff: 3,
    label: 'ORTA',
    desc: 'Bir gölden gemi geçiyor; karşı kıyıdaki yeşil ışığa varmalı. Önce sıradan devler, sonra Zırhlı Dev gemiyi batırmaya gelir. Gemiyi koru.',
    par: 170,
    base: 2200,
    coins: 1300,
    xp: 1000,
    chest: 1,
  },
  {
    id: 'muazzam',
    name: 'Muazzam Dev Baskını',
    kind: 'wall',
    diff: 4,
    label: 'ZOR',
    desc: 'Surun tepesinden toplarla dev yıkıcıyı döv. Canı yarıya inince dev barın dolar: deve dönüş ve işini bitir.',
    par: 300,
    base: 3000,
    coins: 1800,
    xp: 1500,
    chest: 1,
  },
  {
    id: 'ofke',
    name: 'Hücum Devi Baskını',
    kind: 'town',
    diff: 5,
    label: 'EN ZOR',
    desc: 'Hücum Devi Taç Suru’nun içine girdi. Aşırı güçlü; şehrin ortasında onu indir.',
    par: 330,
    base: 4200,
    coins: 2600,
    xp: 2200,
    chest: 2,
  },
];

export const TRIAL_BY_ID = Object.fromEntries(TRIALS.map((t) => [t.id, t])) as Record<TrialId, TrialDef>;
export const TRIAL_IDS = TRIALS.map((t) => t.id);

/** Sürü baskınının üç sürüsü. */
export const PACKS: CommonKind[][] = [
  ['normal', 'normal'],
  ['normal', 'normal', 'runner'],
  ['normal', 'armored', 'leaper'],
];

/** Baskın devlerinin (sıradan devler dışında) olağana göre gücü: can ve vuruş çarpanı, ense kesiği sayısı. */
export const TRIAL_POWER = {
  kiz: { hp: 3, dmg: 1.5, cuts: 6 },
  kizHucum: { hp: 2.5, dmg: 1.5, cuts: 5 },
  zirhli: { hp: 3, dmg: 1.5, cuts: 6 },
  muazzam: { hp: 1.8, dmg: 1.4, cuts: 8 },
  ofke: { hp: 5, dmg: 1.8, cuts: 8 },
} as const;

export const TRIAL_CFG = {
  lives: 3,
  prep: 6,
  rest: 5,
  /** Göl: geminin yolu (m), hızı (m/sn), dev aralığı (sn) ve Zırhlı Dev'in geliş anı (sn). */
  bay: { len: 480, speed: 3.4, every: 16, perWave: 2, armoredAt: 45, hitSlow: 2.2 },
  /** Sur: yıkıcının her yumruğu surun sağlamlığından bu kadarını götürür. */
  wall: { hit: 0.02, dist: 260 },
} as const;

export const CHEST_NAMES = ['Tahta Sandık', 'Demir Sandık', 'Altın Sandık'] as const;
