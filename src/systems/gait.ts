/**
 * İnsansı hareketler (saf kurallar): yürüyüş ve koşunun eklem eğrileri, tepinme ve yere iniş.
 */

/** Tepinmede ayakların yerden kesildiği ve yere indiği an (0..1 arası sıçrayış zamanı). */
export const HOP_OFF = 0.28;
export const HOP_LAND = 0.78;

/**
 * Tepinmenin `u` (0..1) anındaki duruşu: `y` yerden yükseklik (0..1, tepe 1), `crouch` çömelme (0..1),
 * `air` ayaklar yerden kesik mi. Önce çömelir, sıçrar, inince dizleriyle karşılar.
 */
export function hopPose(u: number): { y: number; crouch: number; air: boolean } {
  if (u < HOP_OFF) return { y: 0, crouch: Math.sin((u / HOP_OFF) * Math.PI * 0.5), air: false };
  if (u < HOP_LAND) {
    const a = (u - HOP_OFF) / (HOP_LAND - HOP_OFF);
    return { y: 4 * a * (1 - a), crouch: 0.25, air: true };
  }
  const b = Math.min(1, (u - HOP_LAND) / (1 - HOP_LAND));
  return { y: 0, crouch: 1 - b, air: false };
}

/** Yere inişte dizlerin darbeyi karşılaması: `u` (0..1) iniş zamanı; hızla çömelir (tepe 1), yavaşça doğrulur. */
export function landCrouch(u: number): number {
  if (u <= 0 || u >= 1) return 0;
  return u < 0.25 ? Math.sin((u / 0.25) * Math.PI * 0.5) : 0.5 + 0.5 * Math.cos(((u - 0.25) / 0.75) * Math.PI);
}

// ---------------------------------------------------------------- insan yürüyüşü ve koşusu

const DEG = Math.PI / 180;
/** Döngü eğrisi: [an (0..1), açı (derece)] noktaları; ilk ve son nokta aynı andır. An 0, topuğun yere değdiği andır. */
type Keys = readonly (readonly [number, number])[];
// Gerçek yürüyüş ve koşu ölçümlerine yakın eklem açıları. Kalça ve bilek artı: öne/yukarı; diz artı: bükülü.
const WALK_HIP: Keys = [[0, 28], [0.12, 22], [0.3, 4], [0.5, -13], [0.6, -7], [0.74, 18], [0.87, 31], [1, 28]];
const WALK_KNEE: Keys = [[0, 4], [0.12, 17], [0.3, 6], [0.45, 7], [0.6, 36], [0.72, 60], [0.87, 24], [1, 4]];
const WALK_ANKLE: Keys = [[0, 2], [0.08, -6], [0.3, 6], [0.47, 10], [0.62, -18], [0.76, 0], [0.9, 3], [1, 2]];
const RUN_HIP: Keys = [[0, 34], [0.14, 20], [0.33, -17], [0.46, -14], [0.66, 38], [0.82, 52], [1, 34]];
const RUN_KNEE: Keys = [[0, 16], [0.14, 38], [0.32, 14], [0.5, 78], [0.64, 106], [0.82, 58], [1, 16]];
const RUN_ANKLE: Keys = [[0, 4], [0.14, 22], [0.33, -28], [0.5, -18], [0.78, 6], [1, 4]];

/** Noktalardan geçen yumuşak, kendini yineleyen eğri. */
function curve(keys: Keys, c: number): number {
  const n = keys.length - 1;
  let i = 0;
  while (i < n - 1 && c >= keys[i + 1][0]) i++;
  const [t1, y1] = keys[i];
  const [t2, y2] = keys[i + 1];
  const [t0, y0] = i > 0 ? keys[i - 1] : [keys[n - 1][0] - 1, keys[n - 1][1]];
  const [t3, y3] = i < n - 1 ? keys[i + 2] : [keys[1][0] + 1, keys[1][1]];
  const h = t2 - t1;
  const u = (c - t1) / h;
  const m1 = ((y2 - y0) / (t2 - t0)) * h;
  const m2 = ((y3 - y1) / (t3 - t1)) * h;
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * y1 + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * y2 + (u3 - u2) * m2;
}

/** Hızın bacak boyuna oranı: aynı oranda yürüyen her boydaki gövde aynı biçimde yürür. */
const pace = (speed: number, height: number) => speed / Math.sqrt(9.81 * height * 0.5);

/** Yürüyüşten koşuya geçiş (0..1): iri gövdeler daha yüksek hızda koşmaya başlar. */
export function runAmount(speed: number, height: number): number {
  const u = Math.max(0, Math.min(1, (pace(speed, height) - 0.62) / 0.95));
  return u * u * (3 - 2 * u);
}

/** Bir tam döngüde (iki adım) alınan yol (m): ayaklar yerde kaymasın diye hıza göre uzar. */
export function strideLength(speed: number, height: number): number {
  return height * (0.4 + 0.26 * Math.min(1, pace(speed, height) / 0.62) + 1.24 * runAmount(speed, height));
}

export interface GaitPose {
  /** Eklem dönüşleri (radyan, modelin işaretleriyle): bacakta eksi öne, dizde artı bükülü, bilekte artı uç aşağı. */
  legL: number;
  legR: number;
  kneeL: number;
  kneeR: number;
  ankleL: number;
  ankleR: number;
  armL: number;
  armR: number;
  elbowL: number;
  elbowR: number;
  /** Leğenin yüksekliği (birim boyda; eksi aşağı), yana kayması, dönüşü ve yana yatması. */
  y: number;
  x: number;
  yaw: number;
  roll: number;
  /** Göğsün leğene göre ters dönüşü ve yatması. */
  chestYaw: number;
  chestRoll: number;
  /** Öne eğilme (toplam). */
  lean: number;
}

/** Evrenin döngüdeki yeri: 0 topuk vuruşu. Sol ayak evre 3π/2'de, sağ ayak π/2'de yere değer. */
export function gaitCycle(phase: number, right = false): number {
  const c = phase / (Math.PI * 2) + (right ? 0.75 : 0.25);
  return c - Math.floor(c);
}

/** Kaçıncı adımda olunduğu: değer her artışında bir ayak yere değer (çift sayı sağ, tek sayı sol ayak). */
export const stepIndex = (phase: number) => Math.floor((phase - Math.PI / 2) / Math.PI);

/** Kalçadan ayağın en alt noktasına düşey uzaklık (birim boyda). */
function legReach(hip: number, knee: number, ankle: number): number {
  const shank = hip + knee;
  const foot = shank + ankle;
  const y = 0.245 * Math.cos(hip) + 0.215 * Math.cos(shank);
  // Topuk (geride) ve parmak ucu (önde): hangisi aşağıdaysa o yere değer.
  return y + 0.04 * Math.cos(foot) + Math.max(0.082 * Math.sin(foot), -0.045 * Math.sin(foot));
}

/** `phase` anındaki insan yürüyüşü/koşusu. `amp` (0..1) adımın büyüklüğü: yerinde dönerken küçülür. */
export function gaitPose(phase: number, run: number, amp = 1): GaitPose {
  const cl = gaitCycle(phase);
  const cr = gaitCycle(phase, true);
  const mix = (a: Keys, b: Keys, c: number) => (curve(a, c) * (1 - run) + curve(b, c) * run) * DEG * amp;
  const legL = -mix(WALK_HIP, RUN_HIP, cl);
  const legR = -mix(WALK_HIP, RUN_HIP, cr);
  const kneeL = Math.max(0.02, mix(WALK_KNEE, RUN_KNEE, cl));
  const kneeR = Math.max(0.02, mix(WALK_KNEE, RUN_KNEE, cr));
  const ankleL = -mix(WALK_ANKLE, RUN_ANKLE, cl);
  const ankleR = -mix(WALK_ANKLE, RUN_ANKLE, cr);
  // Leğen, yerdeki ayağın tuttuğu yüksekliktedir; koşuda iki ayak da havadayken gövde süzülür.
  const reach = Math.max(legReach(legL, kneeL, ankleL), legReach(legR, kneeR, ankleR));
  // Süzülme: bir ayak yerden kesildikten (0,33) öbürü değene (0,5) kadar.
  const air = (c: number) => (c > 0.33 && c < 0.5 ? Math.sin(((c - 0.33) / 0.17) * Math.PI) : 0);
  const flight = Math.max(air(cl), air(cr)) * 0.022 * run * amp;
  const step = Math.cos((cl - 0.3) * Math.PI * 2); // 1: yük solda, -1: sağda
  const reachDiff = Math.sin(cl * Math.PI * 2 + Math.PI / 2); // 1: sol bacak önde
  const lag = Math.sin((cl - 0.035) * Math.PI * 2 + Math.PI / 2); // kollar bacakları hafifçe geriden izler
  const yaw = reachDiff * (0.07 + 0.05 * run) * amp;
  const swing = lag * (0.36 + 0.42 * run) * amp;
  return {
    legL, legR, kneeL, kneeR, ankleL, ankleR,
    armL: swing + 0.06 - run * 0.1,
    armR: -swing + 0.06 - run * 0.1,
    // Öne gelen kolun dirseği kapanır; koşuda iki dirsek de kırıktır.
    elbowL: -(0.24 + run * 1.05 + Math.max(0, -lag) * (0.34 + run * 0.35) * amp),
    elbowR: -(0.24 + run * 1.05 + Math.max(0, lag) * (0.34 + run * 0.35) * amp),
    y: reach - 0.5 + flight,
    x: -step * 0.013 * (1 - run * 0.65) * amp,
    yaw,
    roll: -step * (0.045 - run * 0.015) * amp,
    chestYaw: -yaw * (1.9 + run * 0.7),
    chestRoll: step * 0.035 * amp,
    lean: 0.045 + run * 0.24,
  };
}

/** Öne eğilmenin kalça ile bel arasında paylaşımı: hafif eğilmede sırt bükülür, yatarken bütün gövde döner. */
export function splitLean(x: number): { hip: number; chest: number } {
  const w = Math.max(0, Math.min(1, (Math.abs(x) - 0.65) / 0.4));
  const chest = x * 0.62 * (1 - w);
  return { hip: x - chest * 0.92, chest };
}

/** Yumuşak, düzensiz salınım (-1..1): rüzgâr, titreme ve dalgın kıpırtılar için. */
export function noise1(t: number): number {
  const h = (n: number) => {
    const s = Math.sin(n * 127.1) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
  };
  const i = Math.floor(t);
  const f = t - i;
  return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f);
}
