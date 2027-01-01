import type { Side } from '../systems/escape';
import type { Deed, Role } from '../world/intro/actor';
import type { ThreatKind } from '../world/intro/threats';
import type { RaidId } from './raids';
import type { TrialId } from './trials';

/**
 * Baskın açılışları: kısa bir sahne, ardından A / S / D ile sıyrılınan kaçış koşusu, çıkışta son bir çekim ve dövüş.
 * Sahnedeki yerler koşunun başına (son çekimde sonuna) göredir: [sağa, yukarı, ileri] metre; ileri, kaçış yönüdür.
 */
export type IntroId = TrialId | RaidId;
export type Spot = [number, number, number];

export interface Take {
  dur: number;
  text: string;
  from: Spot;
  to: Spot;
  look: Spot;
  /** Bakışın kaydığı yer (yoksa `look`ta kalır). */
  lookTo?: Spot;
  fov?: number;
}

export interface Cast {
  id: string;
  role: Role;
  /** [sağa, ileri] */
  at: [number, number];
  /** Yüzünün döndüğü yer: [sağa, ileri]; yoksa oyuncuya bakar. */
  face?: [number, number];
  deed?: Deed;
}

/** Sahnenin `t`. saniyesinde olan şey. `who` 'ben' ise oyuncudur. */
export interface Act {
  t: number;
  who?: string;
  deed?: Deed;
  /** Koşacağı yer: [sağa, ileri] ve hızı. */
  to?: [number, number];
  speed?: number;
  /** Bu kişinin durduğu yere yıldırım düşer (renk). */
  bolt?: number;
  /** Kamera sarsılır. */
  shake?: number;
}

export interface Part {
  cast: Cast[];
  acts: Act[];
  takes: Take[];
}

export interface Intro {
  /** Başlığın üstündeki küçük yazı ve başlık. */
  label: string;
  title: string;
  /** Kaçışın geçtiği yer: şehrin altındaki tünel, arazi ya da surun tepesi. */
  where: 'tunnel' | 'field' | 'wall';
  before: Part;
  run: {
    beats: number;
    text: string;
    threats: Record<Side, ThreatKind>;
  };
  after: Part;
}

/** Oyuncunun sahnedeki adı. */
export const ME = 'ben';
const KIZ_HAND = { kind: 'hand', scale: 30, skin: 0xc0907a, muscle: 0xaa4e44 } as const;

/** Çıkışta oyuncunun çevresinden dolanan olağan son çekim. */
const turnUp = (text: string, look: Spot): Take => ({ dur: 2.6, text, from: [-2.2, 1.5, 3.4], to: [2.6, 2.3, -4.6], look: [0, 1.5, 0], lookTo: look });

export const INTROS: Record<IntroId, Intro> = {
  kiz: {
    label: 'ESKİ SARNIÇ',
    title: 'KIZ DEV',
    where: 'tunnel',
    before: {
      cast: [
        { id: 'asker', role: 'hooded', at: [0.45, 2.35] },
        { id: 'kiz', role: 'form:avci', at: [0.45, 6], deed: 'hidden' },
      ],
      acts: [
        { t: 0.7, who: 'asker', deed: 'reach' },
        { t: 7.2, who: ME, deed: 'run', to: [-7.6, 7.2], speed: 7.5 },
        { t: 8.3, who: 'asker', bolt: 0x7dff9a, deed: 'hidden' },
        { t: 8.36, who: 'kiz', deed: 'roar', shake: 1 },
      ],
      takes: [
        { dur: 3.8, text: 'Kapüşonlu asker: “Suru geçmenin başka bir yolu var. Elini ver, seni çıkarayım.”', from: [-1.5, 1.85, -1.9], to: [-0.95, 1.7, -1.1], look: [0.5, 1.42, 2.3], fov: 46 },
        { dur: 3.2, text: 'Uzattığı elin avucunda taze bir ısırık izi var.', from: [-0.95, 1.5, 0.95], to: [-0.5, 1.42, 1.2], look: [0.38, 1.32, 2.0], lookTo: [0.45, 1.55, 2.35], fov: 40 },
        { dur: 3.9, text: 'Bu bir asker değil. Sarnıca koş!', from: [1.6, 1.5, -6.4], to: [2.8, 1.0, -12.5], look: [-2.2, 1.9, 4], lookTo: [-0.8, 11.5, 6], fov: 64 },
      ],
    },
    run: { beats: 7, text: 'Tünelde koşuyorsun. Elleri duvarların ardında — nereden çıkacağı belli değil!', threats: { left: KIZ_HAND, right: KIZ_HAND, top: KIZ_HAND } },
    after: {
      cast: [{ id: 'kiz', role: 'form:avci', at: [0, 46], deed: 'hidden' }],
      acts: [{ t: 0.9, who: 'kiz', deed: 'rise', shake: 0.9 }],
      takes: [
        { dur: 3.9, text: 'Gün ışığı. Ama yer altında kalan bir tek sen değildin.', from: [1.7, 0.9, -3.4], to: [2.2, 1.5, -4.6], look: [0, 2, 14], lookTo: [0, 12, 46], fov: 62 },
      ],
    },
  },

  suru: {
    label: 'TAÇ SURU’NUN İÇİ',
    title: 'SÜRÜ',
    where: 'field',
    before: {
      cast: [
        { id: 'nobetci', role: 'soldier', at: [1.5, -0.9], face: [0, -40], deed: 'point' },
        { id: 'd1', role: 'normal', at: [-6, -62] },
        { id: 'd2', role: 'normal', at: [7, -78] },
        { id: 'd3', role: 'runner', at: [1, -98] },
      ],
      acts: [
        { t: 0.2, who: 'd1', deed: 'run', to: [-4, 4], speed: 8 },
        { t: 0.2, who: 'd2', deed: 'run', to: [5, 2], speed: 8.5 },
        { t: 0.6, who: 'd3', deed: 'run', to: [0, 6], speed: 13 },
        { t: 5.9, who: 'nobetci', deed: 'run', to: [14, 22], speed: 6 },
        { t: 6.3, who: ME, deed: 'run', to: [0, 30], speed: 8 },
      ],
      takes: [
        { dur: 3.3, text: 'Nöbetçi: “Kapı düştü! Caddeye girdiler!”', from: [-1.5, 1.5, 4.6], to: [-1.0, 1.6, 3.7], look: [1.0, 1.7, -4], lookTo: [0.7, 2.6, -14], fov: 50 },
        { dur: 2.7, text: 'Taşlar her adımda yerinden oynuyor.', from: [5.5, 1.1, -24], to: [4.6, 1.5, -20], look: [-1, 7, -50], fov: 58 },
        { dur: 2.0, text: 'Şatoya doğru koş!', from: [-3.4, 1.0, 8], to: [-2.6, 1.3, 10.5], look: [0.4, 2.2, -6], fov: 60 },
      ],
    },
    run: { beats: 6, text: 'Yan sokaklardan üstüne atılıyorlar!', threats: { left: { kind: 'lunge', role: 'normal' }, right: { kind: 'lunge', role: 'runner' }, top: { kind: 'leap', role: 'leaper' } } },
    after: { cast: [], acts: [], takes: [turnUp('Kaçacak yer kalmadı. Kılıçlarını çek.', [0, 5, 60])] },
  },

  gemi: {
    label: 'GÖL KIYISI',
    title: 'ZIRHLI DEV',
    where: 'field',
    before: {
      cast: [
        { id: 'tayfa', role: 'soldier', at: [1.6, 2.6] },
        { id: 'd1', role: 'normal', at: [-10, -50] },
        { id: 'd2', role: 'runner', at: [9, -66] },
      ],
      acts: [
        { t: 0.5, who: 'tayfa', deed: 'reach' },
        { t: 3.0, who: 'd1', deed: 'run', to: [-6, 6], speed: 8 },
        { t: 3.0, who: 'd2', deed: 'run', to: [5, 8], speed: 11 },
        { t: 5.4, who: 'tayfa', deed: 'run', to: [3, 60], speed: 8 },
        { t: 5.7, who: ME, deed: 'run', to: [0, 40], speed: 8 },
      ],
      takes: [
        { dur: 3.1, text: 'Tayfa: “Gemi kalkıyor. Şimdi koşmazsan kıyıda kalırsın.”', from: [-1.9, 1.7, -1.6], to: [-1.3, 1.65, -1.0], look: [1.1, 1.5, 2.6], lookTo: [0.9, 1.9, 9], fov: 50 },
        { dur: 2.5, text: 'Arkadaki çamlar sallanıyor. Rüzgâr yok.', from: [3.2, 1.5, 6.4], to: [2.7, 1.8, 5.4], look: [-1, 4, -30], fov: 50 },
        { dur: 1.9, text: 'Gemiye!', from: [-3.2, 1.0, 9], to: [-2.6, 1.3, 12], look: [0.3, 2, -4], fov: 62 },
      ],
    },
    run: { beats: 6, text: 'Gemiye ulaş! Çamların arasından geliyorlar.', threats: { left: { kind: 'lunge', role: 'normal' }, right: { kind: 'rock' }, top: { kind: 'leap', role: 'leaper' } } },
    after: { cast: [], acts: [], takes: [turnUp('Gemi yola çıktı. Karşı kıyıya varana dek onu koru.', [9, 3.6, 12])] },
  },

  muazzam: {
    label: 'KALKAN SURU’NUN TEPESİ',
    title: 'MUAZZAM DEV',
    where: 'wall',
    before: {
      cast: [
        { id: 'gozcu', role: 'soldier', at: [2.4, 2.2], face: [60, 2.2], deed: 'point' },
        { id: 'dev', role: 'boss:yikici', at: [135, 34], deed: 'hidden' },
      ],
      acts: [
        { t: 2.9, who: 'dev', bolt: 0xff8a5a, deed: 'rise', shake: 0.7 },
        { t: 6.5, who: ME, deed: 'run', to: [0, 30], speed: 8 },
      ],
      takes: [
        { dur: 2.8, text: 'Gözcü: “Ufuktaki tepe... Az önce orada değildi.”', from: [-2.9, 2.1, 0.2], to: [-2.0, 2.0, 0.7], look: [2.2, 1.6, 2.4], lookTo: [14, 2.6, 6], fov: 52 },
        { dur: 3.5, text: 'Tepe ayağa kalkıyor.', from: [-1.9, 4.6, -3.4], to: [-1.1, 4.2, -2.4], look: [60, 4, 14], lookTo: [60, 9, 14], fov: 44 },
        { dur: 1.9, text: 'Taş söküyor. Topa ulaş!', from: [-1.4, 1.0, 8], to: [-1.2, 1.3, 10.5], look: [0.4, 2, -5], fov: 62 },
      ],
    },
    run: { beats: 6, text: 'Kayalar sura yağıyor. Topa varana dek durma!', threats: { left: { kind: 'rock' }, right: { kind: 'rock' }, top: { kind: 'rock' } } },
    after: { cast: [], acts: [], takes: [{ dur: 2.6, text: 'Topun başındasın. Nişan al.', from: [-2.6, 3.0, 2.6], to: [-3.6, 3.6, -1.6], look: [1, 1.4, 0], lookTo: [40, -5, 2], fov: 58 }] },
  },

  ofke: {
    label: 'ŞEHRİN ORTASI',
    title: 'HÜCUM DEVİ',
    where: 'field',
    before: {
      cast: [
        { id: 'nobetci', role: 'soldier', at: [-2.2, 2.2] },
        { id: 'hucum', role: 'form:haykiran', at: [2, -44], deed: 'hidden' },
      ],
      acts: [
        { t: 2.7, who: 'hucum', deed: 'drop' },
        { t: 4.6, who: 'hucum', deed: 'roar', shake: 0.8 },
        { t: 6.0, who: 'hucum', deed: 'run', to: [0, 0], speed: 15 },
        { t: 6.0, who: 'nobetci', deed: 'run', to: [-15, 14], speed: 6.5 },
        { t: 6.1, who: ME, deed: 'run', to: [0, 30], speed: 8.5 },
      ],
      takes: [
        { dur: 2.5, text: 'Nöbetçi: “Bir çığlık duydun mu? Bütün camlar...”', from: [2.3, 1.7, -1.2], to: [1.6, 1.65, -0.5], look: [-1.6, 1.55, 2.2], fov: 48 },
        { dur: 3.5, text: 'Gökten indi. Kaldırım iki sokak öteye kadar çatladı.', from: [-2.4, 1.1, 5.6], to: [-1.8, 1.4, 4.4], look: [1, 9, -40], lookTo: [1, 10, -44], fov: 56 },
        { dur: 1.9, text: 'Koş — her adımı senin yirmi adımın!', from: [-3.2, 1.0, 9], to: [-2.5, 1.3, 11.5], look: [0.6, 4, -10], fov: 64 },
      ],
    },
    run: { beats: 7, text: 'Hücum Devi damdan dama atlayıp önünü kesiyor!', threats: { left: { kind: 'lunge', role: 'form:haykiran' }, right: { kind: 'lunge', role: 'form:haykiran' }, top: { kind: 'leap', role: 'form:haykiran' } } },
    after: { cast: [], acts: [], takes: [turnUp('Artık kaçmak yok. Onu burada indir.', [0, 6, 60])] },
  },

  degirmen: {
    label: 'DEMİR OVA',
    title: 'DEĞİRMEN BASKINI',
    where: 'field',
    before: {
      cast: [
        { id: 'haberci', role: 'soldier', at: [1.4, 2.4] },
        { id: 'd1', role: 'normal', at: [-8, -58] },
        { id: 'd2', role: 'normal', at: [6, -72] },
      ],
      acts: [
        { t: 0.8, who: 'haberci', deed: 'point' },
        { t: 1.5, who: 'd1', deed: 'run', to: [-5, 6], speed: 8 },
        { t: 1.5, who: 'd2', deed: 'run', to: [4, 6], speed: 9 },
        { t: 5.2, who: 'haberci', deed: 'run', to: [4, 60], speed: 7 },
        { t: 5.5, who: ME, deed: 'run', to: [0, 40], speed: 8 },
      ],
      takes: [
        { dur: 2.9, text: 'Haberci: “Değirmen durdu. Köy daha uyanmadı — onlardan önce varmalısın!”', from: [-1.8, 1.7, -1.5], to: [-1.3, 1.65, -0.9], look: [1, 1.5, 2.5], fov: 50 },
        { dur: 2.4, text: 'Ekinler yarılıyor.', from: [3.4, 1.3, 7], to: [2.8, 1.6, 6], look: [-1, 4, -36], fov: 48 },
        { dur: 1.9, text: 'Köye koş!', from: [-3.2, 1.0, 9], to: [-2.6, 1.3, 11.5], look: [0.3, 2, -4], fov: 62 },
      ],
    },
    run: { beats: 5, text: 'Köye devlerden önce var!', threats: { left: { kind: 'lunge', role: 'normal' }, right: { kind: 'lunge', role: 'normal' }, top: { kind: 'leap', role: 'runner' } } },
    after: { cast: [], acts: [], takes: [turnUp('Köy ayakta. Şimdi onu ayakta tut.', [0, 4, 50])] },
  },

  kuzgun: {
    label: 'KALKAN ORMANLARI',
    title: 'KUZGUN ORMANI',
    where: 'field',
    before: {
      cast: [
        { id: 'izci', role: 'soldier', at: [-1.5, 2.3], face: [-20, -20] },
        { id: 'd1', role: 'leaper', at: [-9, -46] },
        { id: 'd2', role: 'armored', at: [7, -64] },
      ],
      acts: [
        { t: 1.0, who: 'izci', deed: 'point' },
        { t: 2.8, who: 'd2', deed: 'run', to: [5, 5], speed: 8 },
        { t: 3.2, who: 'd1', deed: 'run', to: [-5, 5], speed: 10 },
        { t: 5.0, who: 'izci', deed: 'run', to: [-5, 60], speed: 7 },
        { t: 5.3, who: ME, deed: 'run', to: [0, 40], speed: 8 },
      ],
      takes: [
        { dur: 2.7, text: 'İzci: “Kuzgunlar sustu. Kuzgunlar hiç susmaz.”', from: [1.9, 1.7, -1.5], to: [1.3, 1.65, -0.8], look: [-1.2, 1.5, 2.4], fov: 48 },
        { dur: 2.4, text: 'Ağaçlar birer birer devriliyor.', from: [-3.0, 1.3, 6.5], to: [-2.4, 1.6, 5.5], look: [1, 5, -34], fov: 50 },
        { dur: 1.9, text: 'Ormandan çık!', from: [3.0, 1.0, 9], to: [2.4, 1.3, 11.5], look: [-0.3, 2, -4], fov: 62 },
      ],
    },
    run: { beats: 6, text: 'Devrilen çamların altından kay, gölgelerden sakın!', threats: { left: { kind: 'lunge', role: 'leaper' }, right: { kind: 'lunge', role: 'normal' }, top: { kind: 'trunk' } } },
    after: { cast: [], acts: [], takes: [turnUp('Köy ağaçların bittiği yerde. Onlar da öyle.', [0, 5, 50])] },
  },

  yikici: {
    label: 'KALKAN SURU’NUN TEPESİ',
    title: 'SUR YIKAN',
    where: 'wall',
    before: {
      cast: [
        { id: 'topcu', role: 'soldier', at: [1.8, 2.6], face: [0, 30], deed: 'point' },
        { id: 'dev', role: 'boss:yikici', at: [120, -24], deed: 'hidden' },
      ],
      acts: [
        { t: 2.6, who: 'dev', bolt: 0xffb060, deed: 'rise', shake: 0.7 },
        { t: 5.7, who: ME, deed: 'run', to: [0, 30], speed: 8 },
      ],
      takes: [
        { dur: 2.5, text: 'Topçu: “Tırnak sesi bu. Surun iki yüzünden birden geliyor.”', from: [-2.5, 2.0, -1.6], to: [-1.8, 1.9, -0.9], look: [1.0, 1.5, 2.6], fov: 52 },
        { dur: 3.0, text: 'Surdan uzun bir gölge yola çıktı. Tırmananlar onun habercisi.', from: [-1.9, 4.6, 3.2], to: [-1.1, 4.2, 2.4], look: [60, 4, -12], lookTo: [60, 9, -12], fov: 44 },
        { dur: 1.9, text: 'Yarılmadan önce yerine geç!', from: [-1.4, 1.0, 8], to: [-1.2, 1.3, 10.5], look: [0.4, 2, -5], fov: 62 },
      ],
    },
    run: { beats: 6, text: 'Surun iki kenarından tırmanıp uzanıyorlar!', threats: { left: { kind: 'lunge', role: 'climber', sink: 0.42 }, right: { kind: 'lunge', role: 'climber', sink: 0.42 }, top: { kind: 'rock' } } },
    after: { cast: [], acts: [], takes: [{ dur: 2.6, text: 'Yerindesin. O da geldi.', from: [-2.6, 3.0, 2.6], to: [-3.6, 3.6, -1.6], look: [1, 1.4, 0], lookTo: [40, -5, 2], fov: 58 }] },
  },

  tas: {
    label: 'DEMİR SUR’UN İÇİ',
    title: 'TAŞ SUR',
    where: 'field',
    before: {
      cast: [
        { id: 'a1', role: 'soldier', at: [1.3, 2.4] },
        { id: 'a2', role: 'soldier', at: [-1.5, 2.9], face: [0, 0.5] },
        { id: 'a3', role: 'hooded', at: [3.4, 4.2], face: [20, -10] },
        { id: 'd1', role: 'abnormal', at: [-9, -52] },
        { id: 'd2', role: 'normal', at: [6, -62] },
      ],
      acts: [
        { t: 0.6, who: 'a1', deed: 'point' },
        { t: 2.6, who: 'd1', deed: 'run', to: [-5, 5], speed: 12 },
        { t: 2.6, who: 'd2', deed: 'run', to: [5, 5], speed: 8 },
        { t: 5.0, who: 'a2', deed: 'run', to: [-5, 60], speed: 7.5 },
        { t: 5.2, who: 'a1', deed: 'run', to: [5, 60], speed: 7.5 },
        { t: 5.4, who: 'a3', deed: 'run', to: [8, 60], speed: 7 },
        { t: 5.5, who: ME, deed: 'run', to: [0, 40], speed: 8 },
      ],
      takes: [
        { dur: 2.8, text: 'Asker: “Yıkık evlere kadar durmak yok. Duvarların arkasında toplanırız.”', from: [-0.2, 1.75, -2.2], to: [-0.1, 1.65, -1.5], look: [0.5, 1.5, 2.6], fov: 52 },
        { dur: 2.4, text: 'Aranızdan biri hiç konuşmuyor. Sadece elini tutuyor.', from: [1.9, 1.6, 2.9], to: [2.2, 1.55, 3.2], look: [3.4, 1.5, 4.2], fov: 38 },
        { dur: 2.0, text: 'Geldiler — koşun!', from: [-3.2, 1.0, 9], to: [-2.6, 1.3, 11.5], look: [0.4, 2.6, -6], fov: 62 },
      ],
    },
    run: { beats: 6, text: 'Yıkık evlere ulaş! Anormaller nereye atlayacağını belli etmez.', threats: { left: { kind: 'lunge', role: 'abnormal' }, right: { kind: 'lunge', role: 'normal' }, top: { kind: 'leap', role: 'abnormal' } } },
    after: { cast: [], acts: [], takes: [turnUp('Duvarlar delik deşik. Devler de içinde.', [0, 4, 44])] },
  },
};
