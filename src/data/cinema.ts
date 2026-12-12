import type { CommonKind } from '../enemies/giantTypes';
import { CFG } from './config';

/**
 * Ara sahneler: sezon açılırken oynayan, kameranın kendi başına gezdiği kısa "film" bölümleri.
 * Her çekimde kamera `from` noktasından `to` noktasına süzülür ve `look` noktasına bakar
 * (y değerleri o noktadaki zeminden yüksekliktir). Altta anlatıcının yazısı görünür; Enter çekimi geçer.
 */
export interface Shot {
  from: [number, number, number];
  to: [number, number, number];
  look: [number, number, number];
  /** Süre (sn). */
  dur: number;
  text: string;
}

export interface Scene {
  /** Sahnede görünen devler: tür ve yer. Sahne bitince kaldırılır. */
  giants?: [CommonKind, number, number][];
  shots: Shot[];
}

const W = CFG.world.walls;
const IN = W[0].r;
const MID = W[1].r;
const OUT = W[2].r;
const IN_G = IN + W[0].district;
const OUT_G = OUT + W[2].district;
const SP = CFG.player.spawn;

/** Sezon kimliğine göre ara sahne. */
export const CINEMA: Record<string, Scene> = {
  s1: {
    giants: [
      ['normal', -22, IN_G + 150],
      ['normal', 30, IN_G + 178],
      ['runner', 4, IN_G + 215],
    ],
    shots: [
      { from: [0, 190, -560], to: [0, 130, -440], look: [0, 30, 0], dur: 6, text: 'Taç Suru. İnsanlığın elinde kalan son halka.' },
      { from: [64, 40, IN_G + 66], to: [34, 30, IN_G + 92], look: [4, 8, IN_G + 172], dur: 6, text: 'Kapının ötesi otuz yıldır onların. Çıkanların yarısı geri dönmedi.' },
      { from: [-60, 62, IN - 60], to: [-20, 56, IN - 30], look: [0, 20, IN_G], dur: 5, text: 'Surun tepesindeki nöbetçiler her sabah aynı ovaya bakar.' },
      { from: [10, 7, SP.z + 16], to: [5, 3, SP.z + 8], look: [SP.x, 1.5, SP.z], dur: 5, text: 'Bugün kapı yeniden açılıyor. Bu kez çıkan sensin.' },
    ],
  },
  s2: {
    giants: [
      ['armored', 0, MID - 330],
      ['normal', -70, MID - 420],
      ['leaper', 80, MID - 460],
    ],
    shots: [
      { from: [0, 120, IN_G + 200], to: [0, 80, IN_G + 420], look: [0, 10, IN_G + 900], dur: 6, text: 'Taç Suru ile Demir Sur arasında bir günlük yol var.' },
      { from: [120, 40, MID - 520], to: [60, 26, MID - 440], look: [0, 14, MID - 340], dur: 6, text: 'Yolun sonunda bir kapı, kapıda da onu tutan bir şey bekliyor.' },
      { from: [0, 210, MID - 700], to: [0, 150, MID - 450], look: [0, 40, MID], dur: 6, text: 'Demir Sur. Otuz yıldır kimse o kapıdan geçemedi.' },
    ],
  },
  s3: {
    giants: [
      ['normal', -60, MID + 420],
      ['brute', 70, MID + 520],
    ],
    shots: [
      { from: [0, 70, MID - 120], to: [0, 62, MID - 20], look: [0, 20, MID + 300], dur: 6, text: 'Demir Sur artık bizim. Ötesinde simyacıların bıraktıkları duruyor.' },
      { from: [-140, 36, MID + 330], to: [-80, 24, MID + 400], look: [0, 12, MID + 480], dur: 6, text: 'Dört iğne. Her biri insanı başka bir bedene sokar.' },
      { from: [200, 160, MID + 200], to: [120, 110, MID + 380], look: [0, 0, MID + 700], dur: 5, text: 'Onları devlerden önce bulmak gerek.' },
    ],
  },
  s4: {
    giants: [
      ['armored', -50, OUT - 380],
      ['thrower', 60, OUT - 460],
      ['blind', 0, OUT - 520],
    ],
    shots: [
      { from: [0, 150, OUT - 1100], to: [0, 100, OUT - 850], look: [0, 30, OUT - 300], dur: 6, text: 'Düzlük açık ve uzun. Saklanacak yer yok.' },
      { from: [130, 44, OUT - 600], to: [70, 30, OUT - 540], look: [0, 16, OUT - 470], dur: 6, text: 'Buradaki devler içeridekilere benzemez: zırhlısı var, gözsüzü var. Gözsüz görmez, ama dibine gireni sezer.' },
      { from: [0, 230, OUT - 700], to: [0, 160, OUT - 420], look: [0, 45, OUT], dur: 6, text: 'Kalkan Suru. Son sur. Onun ötesini gören kimse kalmadı.' },
    ],
  },
  s5: {
    giants: [
      ['normal', -90, OUT_G + 150],
      ['normal', 40, OUT_G + 110],
      ['runner', 100, OUT_G + 190],
      ['hulk', -20, OUT_G + 210],
    ],
    shots: [
      { from: [0, 64, OUT - 20], to: [0, 58, OUT + 40], look: [0, 20, OUT_G + 200], dur: 6, text: 'Kalkan Suru’nun tepesinden bakınca hepsinin aynı yöne yürüdüğü görülür.' },
      { from: [160, 50, OUT_G + 60], to: [90, 34, OUT_G + 120], look: [0, 14, OUT_G + 180], dur: 6, text: 'Devler surlara yürümüyordu. Bir çağrıya yürüyordu.' },
      { from: [220, 150, OUT_G + 40], to: [120, 90, OUT_G + 160], look: [0, 40, OUT_G + 260], dur: 6, text: 'Çağrının geldiği kule orada. Susturulmayı bekliyor.' },
    ],
  },
};

/** Sahnenin toplam süresi (sn). */
export function sceneLength(s: Scene) {
  return s.shots.reduce((n, x) => n + x.dur, 0);
}

/** Geçen süreye göre hangi çekimde ve çekimin neresinde (0–1) olunduğu; sahne bittiyse null. */
export function shotAt(s: Scene, t: number): { index: number; u: number } | null {
  let acc = 0;
  for (let i = 0; i < s.shots.length; i++) {
    const d = s.shots[i].dur;
    if (t < acc + d) return { index: i, u: Math.max(0, (t - acc) / d) };
    acc += d;
  }
  return null;
}
