/**
 * Sur kırma sahnesi: dev yıkıcı önce iki elini sura dayar ve bastırır (taş kırıntıları dökülür),
 * sonra bacağını iyice geriye gerer ve tekmeyi indirir. Hem oyuncunun formu hem düşman devler bunu oynar.
 */
export const WALL_SCENE = { press: 1.5, wind: 0.95, kick: 0.28, recover: 0.7 } as const;
/** Tekmenin sura değdiği an ve sahnenin toplam süresi. */
export const WALL_HIT = WALL_SCENE.press + WALL_SCENE.wind + WALL_SCENE.kick;
export const WALL_TOTAL = WALL_HIT + WALL_SCENE.recover;

export type WallPhase = 'press' | 'wind' | 'kick' | 'recover';

export interface WallPose {
  phase: WallPhase;
  /** Omuz, dirsek, kalça ve diz açıları; gövdenin ve başın eğimi. */
  arm: number;
  elbow: number;
  legR: number;
  kneeR: number;
  legL: number;
  kneeL: number;
  tilt: number;
  head: number;
  jaw: number;
  /** Ellerin sura bastırma gücü (kırıntı ve titreme bununla artar). */
  push: number;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const ease = (k: number) => {
  const q = Math.max(0, Math.min(1, k));
  return q * q * (3 - 2 * q);
};

/** Sahnenin `t` anındaki duruş. */
export function wallPose(t: number): WallPose {
  const S = WALL_SCENE;
  if (t < S.press) {
    // Eller sura uzanır (ilk üçte bir), sonra gövde ağırlığını verip bastırır.
    const reach = ease(t / (S.press * 0.35));
    const push = ease((t - S.press * 0.35) / (S.press * 0.5));
    return { phase: 'press', arm: mix(0, -1.62, reach), elbow: mix(-0.3, mix(-0.95, -0.35, push), reach), legR: mix(0, 0.3, push), kneeR: 0.12, legL: mix(0, -0.34, push), kneeL: mix(0.1, 0.5, push), tilt: mix(0, 0.3, push), head: mix(0, 0.16, push), jaw: 0.15 + push * 0.3, push };
  }
  if (t < S.press + S.wind) {
    // Bacak geriye gerilir: diz bükülür, gövde öne yatar, eller surda kalır.
    const k = ease((t - S.press) / S.wind);
    return { phase: 'wind', arm: -1.62, elbow: -0.4, legR: mix(0.3, 1.25, k), kneeR: mix(0.12, 1.5, k), legL: mix(-0.34, -0.16, k), kneeL: 0.42, tilt: mix(0.3, 0.42, k), head: mix(0.16, -0.3, k), jaw: mix(0.45, 0.9, k), push: 0.45 };
  }
  if (t < WALL_HIT) {
    const k = (t - S.press - S.wind) / S.kick;
    return { phase: 'kick', arm: mix(-1.62, -0.5, k), elbow: -0.6, legR: mix(1.25, -1.5, k), kneeR: mix(1.5, 0.05, k), legL: 0.12, kneeL: 0.2, tilt: mix(0.42, -0.24, k), head: -0.3, jaw: 1, push: 0 };
  }
  const k = ease((t - WALL_HIT) / S.recover);
  return { phase: 'recover', arm: mix(-0.5, 0, k), elbow: -0.4, legR: mix(-1.5, 0, k), kneeR: mix(0.05, 0.3, k), legL: mix(0.12, 0, k), kneeL: 0.15, tilt: mix(-0.24, 0, k), head: mix(-0.3, 0, k), jaw: mix(1, 0, k), push: 0 };
}
