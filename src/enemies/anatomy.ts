import * as THREE from 'three';
import { sculptLater, type Prim } from '../core/sdf';

/** Gövdenin biçimini belirleyen ölçüler (aynı ölçüler aynı geometriyi paylaşır). */
export interface Shape {
  /** Dev ya da dev formu (insan değil). */
  big: boolean;
  bulk: number;
  arm: number;
  belly: number;
  female: boolean;
  /** Derisiz, kasları dışarıda. */
  muscle: boolean;
  feet: number;
}

/** Eklem sırası: iskelet dizisi de bu sırayla kurulur. */
export const JOINT = { hip: 0, chest: 1, armL: 2, armR: 3, foreL: 4, foreR: 5, legL: 6, legR: 7, shinL: 8, shinR: 9 } as const;
/** Malzeme sırası. */
export const MAT = { skin: 0, top: 1, legs: 2, arm: 3, boot: 4 } as const;

/** Birim boydaki kemik ölçüleri. */
export function bones(q: Shape) {
  const S = q.big ? 1 : 0.84;
  const sb = Math.sqrt(q.bulk);
  return {
    S, sb, B: q.bulk * S,
    shoulderX: 0.15 * q.bulk * S + (q.big ? 0.026 : 0.02), shoulderY: 0.758, hipX: 0.058 * q.bulk, hipY: 0.5,
    upper: 0.2 * q.arm, fore: 0.19 * q.arm, thigh: 0.245, shin: 0.215,
    ru: 0.036 * sb * (q.big ? 1 : 0.94), rf: 0.03 * sb, rt: 0.05 * sb * (q.big ? 1 : 0.96), rs: 0.04 * sb,
  };
}
/** Göğüs ekleminin yüksekliği. */
export const CHEST_Y = 0.6;
/** Yontma duruşu: kollar ve bacaklar açık tutulur ki koltuk altı ve kasık birbirine kaynamasın. */
const REST_ARM = 0.5;
const REST_LEG = 0.1;
const JAW_OPEN = 0.34;

/** Yontulacak biçimleri eklemin kendi ekseninde toplayan yardımcı. */
export class Clay {
  readonly prims: Prim[] = [];
  private joint = 0;
  private mat = 0;
  private readonly m = new THREE.Matrix4();
  private readonly r = new THREE.Matrix3();

  on(joint: number, mat: number, m?: THREE.Matrix4) {
    this.joint = joint;
    this.mat = mat;
    if (m) this.m.copy(m);
    else this.m.identity();
    this.r.setFromMatrix4(this.m);
    return this;
  }

  private push(type: Prim['type'], c: THREE.Vector3, axes: [THREE.Vector3, THREE.Vector3, THREE.Vector3] | null, a: number, b: number, d: number, k: number, flat: number, sub: boolean) {
    c.applyMatrix4(this.m);
    const ax = axes ?? [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
    const rows = ax.flatMap((v) => v.clone().applyMatrix3(this.r).toArray());
    this.prims.push({ type, x: c.x, y: c.y, z: c.z, m: rows, a, b, c: d, flat, k, sub, joint: this.joint, mat: this.mat });
    return this;
  }

  private axes(rot?: [number, number, number]): [THREE.Vector3, THREE.Vector3, THREE.Vector3] | null {
    if (!rot) return null;
    const e = new THREE.Euler(...rot);
    return [new THREE.Vector3(1, 0, 0).applyEuler(e), new THREE.Vector3(0, 1, 0).applyEuler(e), new THREE.Vector3(0, 0, 1).applyEuler(e)];
  }

  ball(x: number, y: number, z: number, a: number, b: number, c: number, k: number, o: { rot?: [number, number, number]; sub?: boolean } = {}) {
    return this.push(0, new THREE.Vector3(x, y, z), this.axes(o.rot), a, b, c, k, 1, o.sub ?? false);
  }

  box(x: number, y: number, z: number, a: number, b: number, c: number, k: number, o: { rot?: [number, number, number]; sub?: boolean } = {}) {
    return this.push(2, new THREE.Vector3(x, y, z), this.axes(o.rot), a, b, c, k, 1, o.sub ?? false);
  }

  /** `p`'den (kalınlık `ra`) `q`'ya (kalınlık `rb`) uzanan uzuv. */
  limb(p: [number, number, number], q: [number, number, number], ra: number, rb: number, k: number, o: { flat?: number; sub?: boolean } = {}) {
    const a = new THREE.Vector3(...p);
    const b = new THREE.Vector3(...q);
    const y = a.clone().sub(b);
    const len = y.length() || 1e-4;
    y.divideScalar(len);
    const x = new THREE.Vector3().crossVectors(y, new THREE.Vector3(0, 0, 1));
    if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
    x.normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    return this.push(1, a.add(b).multiplyScalar(0.5), [x, y, z], ra, len / 2, rb, k, o.flat ?? 1, o.sub ?? false);
  }
}

/** Yontma duruşunda eklemlerin gövdeye göre yerleri. */
export function restMatrices(q: Shape): THREE.Matrix4[] {
  const o = bones(q);
  const out: THREE.Matrix4[] = [new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, CHEST_Y, 0)];
  const place = (x: number, y: number, rz: number) => new THREE.Matrix4().makeTranslation(x, y, 0).multiply(new THREE.Matrix4().makeRotationZ(rz));
  for (const s of [-1, 1]) out[s < 0 ? JOINT.armL : JOINT.armR] = place(s * o.shoulderX, o.shoulderY, s * REST_ARM);
  for (const s of [-1, 1]) out[s < 0 ? JOINT.legL : JOINT.legR] = place(s * o.hipX, o.hipY, s * REST_LEG);
  const down = (m: THREE.Matrix4, y: number) => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -y, 0));
  out[JOINT.foreL] = down(out[JOINT.armL], o.upper);
  out[JOINT.foreR] = down(out[JOINT.armR], o.upper);
  out[JOINT.shinL] = down(out[JOINT.legL], o.thigh);
  out[JOINT.shinR] = down(out[JOINT.legR], o.thigh);
  return out;
}

function bodyClay(q: Shape) {
  const c = new Clay();
  const o = bones(q);
  const { B, sb, ru, rf, rt, rs } = o;
  const M = restMatrices(q);
  const lean = q.big && q.belly === 0 && q.bulk <= 1.35;
  const f = q.female ? 1 : 0;

  // ---- Leğen ve bel
  c.on(JOINT.hip, MAT.legs);
  c.ball(0, 0.515, -0.004, (0.1 + f * 0.012) * B, 0.062, 0.074 * B, 0.03);
  for (const s of [-1, 1]) c.ball(s * 0.05 * B, 0.49, -0.036 * B, 0.054 * B * (1 + f * 0.1), 0.055, 0.05 * B, 0.025);
  c.on(JOINT.hip, MAT.top);
  c.limb([0, 0.64, 0], [0, 0.55, 0], (0.094 - f * 0.01) * B, (0.09 + f * 0.006) * B, 0.03, { flat: 0.76 });
  if (q.belly > 0) c.ball(0, 0.585 - q.belly * 0.014, 0.03 * B + q.belly * 0.03, 0.1 * B * (1 + q.belly * 0.2), 0.078 + q.belly * 0.03, 0.062 * B + q.belly * 0.045, 0.04);

  // ---- Göğüs kafesi, omuz kuşağı ve boyun
  c.on(JOINT.chest, MAT.top);
  c.ball(0, 0.692, -0.004, (0.119 - f * 0.008) * B, 0.105, 0.081 * B, 0.03);
  const gx = q.big ? 0.112 * B : 0.092 * B;
  c.limb([-gx, 0.762, -0.006], [gx, 0.762, -0.006], 0.034, 0.034, 0.045);
  for (const s of [-1, 1]) {
    c.limb([s * 0.014, 0.842, -0.016], [s * 0.125 * B, 0.776, -0.01], 0.02 * sb, 0.019 * sb, 0.036); // omuz üstü kası
    if (q.big) {
      // Göğüs kası: köprücükten koltuk altına uzanan yassı yelpaze.
      c.ball(s * 0.056 * B, 0.735, 0.05 * B, 0.062 * B, 0.036, 0.024 * B, 0.026, { rot: [0.2, s * 0.3, s * 0.2] });
      c.limb([s * 0.06 * B, 0.745, 0.05 * B], [s * 0.142 * B, 0.75, 0.018], 0.024, 0.021, 0.026);
      c.ball(s * 0.086 * B, 0.672, -0.03 * B, 0.042 * B, 0.085, 0.042 * B, 0.026); // sırtın yan kası
      c.ball(s * 0.056 * B, 0.728, -0.056 * B, 0.048 * B, 0.052, 0.026 * B, 0.018); // kürek kemiği
      c.limb([s * 0.014, 0.785, 0.044 * B], [s * 0.125 * B, 0.793, 0.012], 0.0075, 0.0065, 0.014); // köprücük kemiği
      c.ball(s * 0.03 * B, 0.62, -0.058 * B, 0.026 * B, 0.11, 0.022 * B, 0.018); // omurganın yanındaki uzun kaslar
    }
    if (f) c.ball(s * 0.046 * B, 0.71, 0.058 * B, 0.044 * B, 0.041, 0.041 * B, q.big ? 0.014 : 0.024);
  }
  if (q.big) {
    for (const s of [-1, 1]) c.ball(s * 0.074 * B, 0.605, 0.022 * B, 0.03 * B, 0.055, 0.042 * B, 0.022); // yan karın
    if (lean) {
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) c.ball(s * 0.023 * B, 0.66 - i * 0.031, (0.066 - i * 0.002) * B, 0.022 * B, 0.0155, 0.014 * B, 0.008); // karın bölmeleri
      c.limb([0, 0.74, 0.094 * B], [0, 0.555, 0.082 * B], 0.007, 0.006, 0.012, { sub: true });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) c.limb([s * 0.075 * B, 0.7 - i * 0.024, 0.062 * B], [s * 0.118 * B, 0.708 - i * 0.022, 0.012 * B], 0.0042, 0.0042, 0.01); // kaburgalar
    }
    c.limb([0, 0.77, -0.092 * B], [0, 0.54, -0.084 * B], 0.012, 0.01, 0.022, { sub: true }); // omurga oluğu
    c.ball(0, 0.567, (0.078 + q.belly * 0.075) * B + q.belly * 0.012, 0.007, 0.009, 0.012, 0.008, { sub: true }); // göbek
  } else {
    // Ceket: göğüs düz iner, etek kalçada hafifçe açılır.
    c.on(JOINT.hip, MAT.top);
    c.limb([0, 0.62, 0.002], [0, 0.492, 0.002], 0.096 * o.S * (1 + f * 0.02), 0.118 * o.S * (1 + f * 0.06), 0.03, { flat: 0.74 });
    c.on(JOINT.chest, MAT.top);
    c.limb([0, 0.812, -0.004], [0, 0.79, 0], 0.043, 0.05, 0.016); // yaka
  }
  c.on(JOINT.chest, MAT.skin);
  c.limb([0, 0.885, 0.004], [0, 0.79, -0.008], q.big ? 0.037 * sb : 0.033, q.big ? 0.042 * sb : 0.034, q.big ? 0.028 : 0.006);
  if (q.big) for (const s of [-1, 1]) c.limb([s * 0.036, 0.868, -0.012], [s * 0.01, 0.788, 0.034 * sb], 0.0095, 0.007, 0.012); // boyun kirişi

  // ---- Kollar
  for (const s of [-1, 1]) {
    const Lu = o.upper;
    const Lf = o.fore;
    c.on(s < 0 ? JOINT.armL : JOINT.armR, MAT.arm, M[s < 0 ? JOINT.armL : JOINT.armR]);
    c.limb([0, 0, 0], [0, -Lu, 0], ru * (q.big ? 0.98 : 0.9), ru * (q.big ? 0.76 : 0.74), 0.03);
    if (q.big) c.ball(s * 0.002, -0.02, 0, ru * 1.24, ru * 1.6, ru * 1.28, 0.034); // omuz kası
    else c.ball(-s * 0.006, -0.012, 0, ru * 0.98, ru * 1.15, ru * 1.02, 0.036);
    if (q.big) {
      c.ball(-s * ru * 0.1, -Lu * 0.52, ru * 0.44, ru * 0.72, Lu * 0.29, ru * 0.64, 0.011); // pazı
      c.ball(s * ru * 0.18, -Lu * 0.46, -ru * 0.42, ru * 0.8, Lu * 0.33, ru * 0.66, 0.012); // arka kol
    }
    c.on(s < 0 ? JOINT.foreL : JOINT.foreR, MAT.arm, M[s < 0 ? JOINT.foreL : JOINT.foreR]);
    c.limb([0, 0, 0], [0, -Lf, 0], rf * (q.big ? 0.95 : 0.98), rf * (q.big ? 0.64 : 0.82), 0.022);
    c.ball(0, 0.002, -rf * 0.42, rf * 0.6, rf * 0.72, rf * 0.6, 0.014); // dirsek
    if (q.big) {
      c.ball(s * rf * 0.36, -Lf * 0.24, rf * 0.16, rf * 0.72, Lf * 0.27, rf * 0.78, 0.013);
      c.ball(-s * rf * 0.34, -Lf * 0.3, -rf * 0.12, rf * 0.64, Lf * 0.25, rf * 0.72, 0.013);
    }
  }

  // ---- Bacaklar
  for (const s of [-1, 1]) {
    const Lt = o.thigh;
    const Ls = o.shin;
    c.on(s < 0 ? JOINT.legL : JOINT.legR, MAT.legs, M[s < 0 ? JOINT.legL : JOINT.legR]);
    c.limb([0, 0.012, 0], [0, -Lt, 0], rt * 1.1, rt * (q.big ? 0.72 : 0.84), 0.03);
    if (q.big) {
      c.ball(s * rt * 0.2, -Lt * 0.44, rt * 0.4, rt * 0.8, Lt * 0.4, rt * 0.68, 0.016); // ön uyluk
      c.ball(-s * rt * 0.34, -Lt * 0.79, rt * 0.34, rt * 0.42, Lt * 0.17, rt * 0.42, 0.012); // diz üstü damla kas
      c.ball(0, -Lt * 0.5, -rt * 0.42, rt * 0.76, Lt * 0.38, rt * 0.62, 0.016); // arka uyluk
      c.ball(-s * rt * 0.4, -Lt * 0.2, 0, rt * 0.62, Lt * 0.28, rt * 0.85, 0.02); // iç uyluk
    }
    c.on(s < 0 ? JOINT.shinL : JOINT.shinR, q.big ? MAT.boot : MAT.boot, M[s < 0 ? JOINT.shinL : JOINT.shinR]);
    if (q.big) {
      c.limb([0, 0, 0], [0, -Ls - 0.006, 0], rs * 0.9, rs * 0.6, 0.022);
      c.ball(0, 0.003, rs * 0.66, rs * 0.52, rs * 0.66, rs * 0.44, 0.012); // diz kapağı
      for (const e of [-1, 1]) c.ball(e * rs * 0.34, -Ls * (e === -s ? 0.34 : 0.29), -rs * 0.42, rs * 0.62, Ls * 0.28, rs * 0.7, 0.012); // baldırın iki başı
      c.limb([0, -Ls * 0.55, -rs * 0.52], [0, -Ls, -rs * 0.5], rs * 0.34, rs * 0.26, 0.014); // topuk kirişi
    } else {
      // Pantolon paçası dizin altında bol çizmenin içine girer.
      c.on(s < 0 ? JOINT.shinL : JOINT.shinR, MAT.legs, M[s < 0 ? JOINT.shinL : JOINT.shinR]);
      c.limb([0, 0, 0], [0, -0.05, 0], rs * 1.02, rs * 1.06, 0.02);
      c.on(s < 0 ? JOINT.shinL : JOINT.shinR, MAT.boot, M[s < 0 ? JOINT.shinL : JOINT.shinR]);
      c.limb([0, -0.05, -0.002], [0, -Ls - 0.006, 0], rs * 1.08, rs * 0.86, 0.006);
      c.ball(0, -Ls * 0.42, -rs * 0.3, rs * 0.86, Ls * 0.3, rs * 0.86, 0.016);
    }
  }
  return c.prims;
}

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
}

/** Ölçüler yuvarlanır: rastgele doğan devler sınırlı sayıda gövdeyi paylaşır, her doğuşta yeniden yontulmaz. */
export function roundShape(q: Shape): Shape {
  const r = (v: number, s: number) => Math.round(v / s) * s;
  return { ...q, bulk: r(q.bulk, 0.14), arm: r(q.arm, 0.14), belly: r(q.belly, 0.35) };
}
const keyOf = (q: Shape) => [q.big, q.bulk.toFixed(2), q.arm.toFixed(2), q.belly.toFixed(2), q.female, q.muscle, q.feet].join('|');

export const SKIN_AO: [number, number, number] = [0.72, 0.95, 1];

/** Boyundan ayak bileğine tek parça gövde; `JOINT` sırasıyla eklemlere bağlı. */
export function bodyGeometry(q: Shape) {
  return cached('body' + keyOf({ ...q, muscle: false, feet: 1 }), () =>
    sculptLater(bodyClay(q), {
      cell: q.big ? 0.0088 : 0.0084,
      joints: q.big ? 0.011 : 0.013,
      ao: 0.75,
      aoSize: 0.026,
      aoTint: q.big ? SKIN_AO : [0.9, 0.95, 1],
      cloth: !q.big,
    }),
  );
}

/** El: `side` -1 sol, 1 sağ; `fist` kabza tutan yumruk. Bilek (0,0,0)'dadır, parmaklar aşağı bakar. */
export function handGeometry(side: number, fist: boolean) {
  return cached(`hand${side}${fist}`, () => {
    const c = new Clay().on(0, 0);
    const m = -side; // avucun baktığı yön (gövdeye doğru)
    c.limb([0, 0.012, 0], [0, -0.012, 0], 0.0165, 0.0165, 0.012);
    if (fist) {
      c.box(side * 0.012, -0.022, 0, 0.0085, 0.022, 0.0215, 0.008);
      for (let i = 0; i < 4; i++) {
        const z = (1.5 - i) * 0.0104;
        const r = 0.0062 - Math.abs(i - 1.2) * 0.0004;
        c.limb([side * 0.013, -0.042, z], [m * 0.008, -0.045, z], r, r, 0.004);
        c.limb([m * 0.008, -0.045, z], [m * 0.0165, -0.028, z], r, r * 0.95, 0.003);
        c.limb([m * 0.0165, -0.028, z], [m * 0.005, -0.015, z], r * 0.95, r * 0.85, 0.003);
      }
      c.limb([side * 0.006, -0.006, 0.02], [m * 0.01, -0.016, 0.026], 0.0085, 0.0068, 0.006);
      c.limb([m * 0.01, -0.016, 0.026], [m * 0.016, -0.034, 0.02], 0.0068, 0.0058, 0.004);
    } else {
      c.box(side * 0.002, -0.03, 0, 0.0098, 0.025, 0.021, 0.01);
      const len = [0.92, 1, 0.94, 0.76];
      for (let i = 0; i < 4; i++) {
        const z = (1.5 - i) * 0.0108;
        const L = len[i];
        c.limb([side * 0.003, -0.05, z], [m * 0.001, -0.05 - 0.021 * L, z * 1.06], 0.0062, 0.0056, 0.005);
        c.limb([m * 0.001, -0.05 - 0.021 * L, z * 1.06], [m * 0.009, -0.05 - 0.037 * L, z * 1.06], 0.0056, 0.005, 0.003);
        c.limb([m * 0.009, -0.05 - 0.037 * L, z * 1.06], [m * 0.018, -0.05 - 0.046 * L, z * 1.04], 0.005, 0.0042, 0.003);
      }
      c.limb([m * 0.002, -0.012, 0.014], [m * 0.01, -0.034, 0.03], 0.0098, 0.007, 0.01);
      c.limb([m * 0.01, -0.034, 0.03], [m * 0.013, -0.054, 0.033], 0.0068, 0.0052, 0.004);
    }
    return sculptLater(c.prims, { cell: 0.0031, ao: 0.85, aoSize: 0.007, aoTint: SKIN_AO });
  });
}

/** Ayak: bilek (0,0,0)'dadır, taban 0,04 aşağıda. `boot` ise çizme burnu ve tabanı (malzeme 1 = taban). */
export function footGeometry(side: number, boot: boolean, k: number) {
  return cached(`foot${side}${boot}${k}`, () => {
    const c = new Clay().on(0, 0);
    const y0 = -0.04 / k;
    if (boot) {
      c.limb([0, 0.03, 0], [0, 0, 0], 0.036, 0.034, 0.01);
      c.ball(0, -0.012, -0.012, 0.034, 0.03, 0.036, 0.016);
      c.limb([0, -0.008, 0.01], [0, -0.022, 0.062], 0.032, 0.0255, 0.018);
      c.ball(0, -0.022, 0.064, 0.034, 0.019, 0.032, 0.014);
      c.box(0, -0.062, 0.02, 0.2, 0.0265, 0.2, 0.004, { sub: true });
      c.on(0, 1);
      c.box(0, -0.035, -0.016, 0.034, 0.0062, 0.032, 0.002);
      c.box(0, -0.035, 0.052, 0.037, 0.0052, 0.045, 0.002);
    } else {
      const m = -side; // baş parmak içeride
      c.limb([0, 0.03, 0], [0, -0.002, 0], 0.026, 0.026, 0.012);
      c.ball(0, y0 + 0.022, -0.026, 0.025, 0.024, 0.028, 0.02);
      c.limb([0, -0.006, 0.004], [m * 0.004, y0 + 0.018, 0.058], 0.025, 0.017, 0.022);
      c.ball(m * 0.002, y0 + 0.014, 0.052, 0.037, 0.014, 0.028, 0.016);
      c.ball(side * 0.012, y0 + 0.013, 0.012, 0.024, 0.014, 0.045, 0.02);
      for (let i = 0; i < 5; i++) {
        const x = m * (0.0245 - i * 0.0122);
        const r = i === 0 ? 0.0108 : 0.0082 - i * 0.0005;
        const z = 0.083 - i * 0.0055 - (i === 0 ? 0.002 : 0);
        c.limb([x * 0.95, y0 + 0.013, 0.058], [x * 1.08, y0 + r, z], r, r * 0.94, 0.005);
      }
      for (const s of [-1, 1]) c.ball(s * 0.022, 0.002, -0.002, 0.009, 0.01, 0.01, 0.01); // bilek kemiği
      c.box(0, y0 - 0.05, 0.02, 0.2, 0.05, 0.2, 0.005, { sub: true });
    }
    return sculptLater(c.prims, { cell: 0.0044, ao: 0.8, aoSize: 0.01, aoTint: SKIN_AO });
  });
}

/** Yüz ölçüleri. */
export interface FaceShape {
  style: 'human' | 'giant' | 'titan';
  female: boolean;
  /** Göz büyüklüğü, ağız genişliği, sırıtma. */
  eye: number;
  mouth: number;
  grin: boolean;
  blind: boolean;
  brow: number;
  /** Göz kapağının düşüklüğü (0 fal taşı gibi açık). */
  lid: number;
}

/** Göz küresinin baştaki yeri ve yarıçapı. */
export function eyeSpot(f: FaceShape) {
  const r = f.style === 'giant' ? 0.0152 * f.eye : f.style === 'titan' ? 0.013 : 0.0136;
  return { x: f.style === 'giant' ? 0.03 : 0.0285, y: f.style === 'giant' ? 0.085 : 0.083, z: (f.style === 'giant' ? 0.0645 : 0.0632) - r, r };
}

/** Çene eklemi başın içinde. */
export const JAW_AT = new THREE.Vector3(0, 0.05, 0);
/** Ağzı açılan yüzlerde çenenin yontma duruşundaki yeri. */
export const jawRestMatrix = () => new THREE.Matrix4().makeTranslation(JAW_AT.x, JAW_AT.y, JAW_AT.z).multiply(new THREE.Matrix4().makeRotationX(JAW_OPEN));

/** Baş: insanlarda kapalı ağızlı tek parça; devlerde baş (0) ve çene (1) eklemine bağlı, ağzı açılan yüz. */
export function headGeometry(f: FaceShape) {
  const key = `head${f.style}${f.female}${f.eye}${f.mouth}${f.grin}${f.blind}${f.brow}${f.lid}`;
  return cached(key, () => {
    const c = new Clay().on(0, 0);
    const big = f.style !== 'human';
    const e = eyeSpot(f);
    const slim = f.female ? 0.94 : 1;
    // Kafatası, şakaklar ve yüzün ön kütlesi
    c.ball(0, 0.092, -0.012, 0.0665, 0.066, 0.075, 0.02);
    c.ball(0, 0.062, 0.018, 0.0545 * slim, 0.058, 0.05, 0.03);
    c.ball(0, 0.108, 0.03, 0.052, 0.036, 0.0385, 0.02); // alın
    for (const s of [-1, 1]) {
      c.ball(s * 0.0435 * slim, 0.0615, 0.041, 0.018, big ? 0.0125 : 0.0115, 0.017, 0.018); // elmacık
      c.limb([s * 0.007, e.y + 0.0185 + e.r * 0.3, 0.0635], [s * 0.046, e.y + 0.019 + e.r * 0.3, 0.043], big ? 0.0095 : 0.0062, big ? 0.008 : 0.0056, 0.014); // kaş kemiği
    }
    // Göz çukurları: önce geniş, sığ bir çöküntü; içinde badem biçimli göz aralığı ve üst kapağın kıvrımı.
    const open = e.r * (f.style === 'giant' ? 0.86 - f.lid * 0.36 : 0.62 - f.lid * 0.28);
    for (const s of [-1, 1]) {
      c.ball(s * e.x, e.y + 0.001, 0.086, 0.023, 0.0165 + e.r * 0.2, 0.0225, 0.014, { sub: true });
      if (f.blind) continue;
      const tilt = s * (f.style === 'titan' ? 0.2 : f.style === 'giant' ? -f.brow * 0.35 : 0.05);
      c.ball(s * e.x, e.y, e.z + e.r, e.r * 1.08, open, e.r * 0.95, 0.0035, { sub: true, rot: [0, 0, tilt] });
      const lid = (sx: number, sy: number): [number, number, number] => [s * (e.x + sx * e.r), e.y + sy * open + sx * Math.tan(tilt * s) * e.r, e.z + e.r * (Math.abs(sx) > 0.5 ? 0.78 : 1.0)];
      c.limb(lid(-1.0, 0.3), lid(0, 1.22), 0.0021, 0.0027, 0.0035);
      c.limb(lid(0, 1.22), lid(1.05, 0.25), 0.0027, 0.0021, 0.0035);
      c.limb(lid(-0.95, -0.4), lid(0, -1.2), 0.0018, 0.0022, 0.004);
      c.limb(lid(0, -1.2), lid(1.0, -0.35), 0.0022, 0.0018, 0.004);
    }
    // Burun: kemer, uç, kanatlar ve delikler
    const nz = big ? 0.0785 : 0.0785;
    c.limb([0, 0.093, big ? 0.0625 : 0.061], [0, 0.066, nz - (big ? 0 : 0.0025)], big ? 0.0062 : 0.0043, big ? 0.0074 : 0.005, big ? 0.01 : 0.008);
    c.ball(0, 0.0635, nz + (big ? 0.001 : -0.002), big ? 0.0105 : 0.0062, big ? 0.0075 : 0.0052, big ? 0.0085 : 0.0064, 0.006);
    for (const s of [-1, 1]) {
      c.ball(s * (big ? 0.0105 : 0.0064), 0.0615, nz - (big ? 0.006 : 0.0075), big ? 0.0058 : 0.0038, big ? 0.0058 : 0.004, big ? 0.0075 : 0.0058, big ? 0.006 : 0.004);
      c.ball(s * (big ? 0.0048 : 0.0034), big ? 0.0565 : 0.058, nz - (big ? 0.002 : 0.004), big ? 0.0026 : 0.0016, big ? 0.003 : 0.002, big ? 0.004 : 0.003, 0.002, { sub: true });
      // Kulak: kıvrım ve çukur
      c.ball(s * 0.0685, 0.077, -0.006, 0.0068, big ? 0.0225 : 0.0185, 0.0125, 0.006, { rot: [-0.18, s * 0.35, 0] });
      c.ball(s * 0.0752, 0.079, -0.002, 0.0045, big ? 0.013 : 0.0105, 0.0068, 0.005, { rot: [-0.18, s * 0.35, 0], sub: true });
    }
    if (!big) {
      // Çene hattı, çene ucu ve dudaklar
      for (const s of [-1, 1]) c.limb([s * 0.0425 * slim, 0.046, 0.002], [s * 0.0095, 0.0125, 0.0425], 0.0112, 0.0092, 0.022);
      c.ball(0, 0.0118, 0.0492, 0.0118 * slim, 0.0092, 0.0098, 0.013);
      c.ball(0, 0.031, 0.042, 0.0295 * slim, 0.0245, 0.0245, 0.02);
      c.on(0, 1);
      c.ball(0, 0.0398, 0.0635, 0.0142, 0.0034, 0.0058, 0.0035);
      c.ball(0, 0.0327, 0.062, 0.0118, 0.0039, 0.0062, 0.0035);
      c.on(0, 0);
      c.limb([-0.0165, 0.0361, 0.0645], [0.0165, 0.0361, 0.0645], 0.0014, 0.0014, 0.0034, { sub: true });
      return sculptLater(c.prims, { cell: 0.0032, ao: 0.62, aoSize: 0.012, aoTint: [0.6, 0.95, 1] });
    }
    const w = f.mouth;
    const up = f.grin ? 0.012 : 0; // sırıtınca ağız köşeleri kalkar
    c.ball(0, 0.052, 0.0445, 0.028 + 0.008 * w, 0.018, 0.023, 0.018); // üst çene
    for (const s of [-1, 1]) {
      c.on(0, 1);
      c.limb([0, 0.0525, 0.0705], [s * 0.034 * w, 0.0505 + up, 0.0705 - 0.021 * w], 0.0048, 0.0042, 0.006); // üst dudak
      c.on(0, 0);
      c.ball(s * 0.0435, 0.048, 0.02, 0.0145, 0.023, 0.026, 0.016); // yanak
      if (f.grin) c.ball(s * 0.046, 0.066, 0.044, 0.017, 0.013, 0.015, 0.014);
    }
    // Alt çene: açık yontulur, kapanınca dudaklar birleşir.
    const J = jawRestMatrix();
    c.on(1, 0, J);
    // Çene insan ölçüsünde: dar, kısa ve dudakların gerisinde. Sırıtmayan yüzde ağız kapanınca dudaklar değer.
    const lip = f.grin ? -0.0185 : -0.0078;
    for (const s of [-1, 1]) {
      c.limb([s * 0.0425, -0.004, 0], [s * 0.0125, -0.0315, 0.041], 0.0115, 0.0102, 0.02);
      c.on(1, 1, J);
      c.limb([0, lip, 0.0645], [s * 0.032 * w, lip + 0.003 + up * 0.7, 0.064 - 0.02 * w], 0.005, 0.0042, 0.006); // alt dudak
      c.on(1, 0, J);
    }
    c.ball(0, -0.0315, 0.0455, 0.0145, 0.0112, 0.0112, 0.015);
    c.ball(0, -0.0225, 0.05, 0.02, 0.0125, 0.0095, 0.012); // dudak altı
    c.ball(0, -0.029, 0.018, 0.0305, 0.0115, 0.032, 0.018);
    // Ağız boşluğu
    c.on(0, 0);
    c.ball(0, f.grin ? 0.036 : 0.0385, 0.046, 0.029 * Math.min(1.3, w) + 0.003, f.grin ? 0.0165 : 0.0145, 0.034, 0.005, { sub: true, rot: [0.17, 0, 0] });
    if (f.grin || w > 1.05) for (const s of [-1, 1]) c.ball(s * 0.03 * w, 0.0385 + up, 0.05 - 0.008 * w, 0.015, 0.011, 0.022, 0.005, { sub: true });
    return sculptLater(c.prims, { cell: 0.0034, joints: 0.003, ao: 0.68, aoSize: 0.014, aoTint: [0.6, 0.95, 1] });
  });
}

/** Diş sırası: ağız kavsine dizilmiş tek tek dişler. `lower` alt sıra. */
export function teethGeometry(w: number, grin: boolean, lower: boolean) {
  return cached(`teeth${w}${grin}${lower}`, () => {
    const n = Math.round(7 + 5 * w);
    const unit = new THREE.SphereGeometry(1, 8, 6);
    const src = unit.attributes.position;
    const pos: number[] = [];
    const nor: number[] = [];
    const idx: number[] = [];
    const m = new THREE.Matrix4();
    const nm = new THREE.Matrix3();
    const v = new THREE.Vector3();
    const half = 0.0315 * Math.min(w, 1.3) * (grin ? 0.94 : 1);
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1;
      const x = u * half;
      const z = (grin ? 0.0585 : 0.0535) - u * u * 0.0205 * Math.min(w, 1.3); // dişler dudakların gerisinde
      const y = (lower ? (grin ? -0.0148 : -0.0178) : grin ? 0.0465 : 0.0492) + (grin ? 0.012 * u * u : 0);
      const ry = Math.atan2(2 * u * 0.0205 * w, half) * 0.9;
      const tw = (half / n) * 1.02;
      const th = (lower ? 0.0062 : 0.0076) * (1 - 0.28 * u * u);
      m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(tw, th, 0.0036));
      nm.getNormalMatrix(m);
      const base = pos.length / 3;
      for (let k = 0; k < src.count; k++) {
        // Köşeli diş: küre, küpe doğru şişirilir.
        v.fromBufferAttribute(src, k);
        const q = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
        v.multiplyScalar(1 + (1 / q - 1) * 0.5);
        const o = v.clone().normalize().applyMatrix3(nm).normalize();
        v.applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        nor.push(o.x, o.y, o.z);
      }
      for (let k = 0; k < unit.index!.count; k++) idx.push(base + unit.index!.getX(k));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  });
}

/**
 * Bir gruptaki basit parçaları (saç tutamları, kürk, sakal) tek yüzeye kaynatır ve onların yerine koyar.
 * Aynı dizilim yeniden yontulmaz. Dönen örgü `parent`'ın içindedir; malzemeler parçalarınkidir.
 */
export function fuseParts(parent: THREE.Object3D, parts: THREE.Mesh[], kinds: Map<THREE.BufferGeometry, 'ball' | 'capsule' | 'taper' | 'cone' | 'box' | 'cap'>, cell: number, blend: number) {
  if (parts.length < 2) return null;
  const mats: THREE.Material[] = [];
  const prims: Prim[] = [];
  const rows = new THREE.Matrix4();
  for (const p of parts) {
    const kind = kinds.get(p.geometry);
    if (!kind) return null;
    const mt = p.material as THREE.Material;
    let mi = mats.indexOf(mt);
    if (mi < 0) mi = mats.push(mt) - 1;
    rows.makeRotationFromQuaternion(p.quaternion).transpose();
    const e = rows.elements;
    // Satır satır: parçanın eksenlerine dönüş.
    const m = [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
    const { x: sx, y: sy, z: sz } = p.scale;
    const base = { x: p.position.x, y: p.position.y, z: p.position.z, m, k: blend, sub: false, joint: 0, mat: mi, flat: 1 };
    if (kind === 'ball' || kind === 'cap') prims.push({ ...base, type: kind === 'cap' ? 3 : 0, a: sx, b: sy, c: sz });
    else if (kind === 'box') prims.push({ ...base, type: 2, a: sx / 2, b: sy / 2, c: sz / 2 });
    else if (kind === 'capsule') prims.push({ ...base, type: 1, a: sx, b: Math.max(1e-3, sy * 2 - sx * 0.5), c: sx, flat: sz / sx });
    else {
      // Koni: dibi kalın, ucu sivri. Boru: altı biraz dar.
      const top = kind === 'cone' ? 0.12 : 1;
      const bot = kind === 'cone' ? 0.92 : 0.74;
      prims.push({ ...base, type: 1, a: sx * top, b: sy * 0.5, c: sx * bot, flat: sz / sx });
    }
  }
  const key = 'fuse' + cell + prims.map((p) => `${p.type}${p.mat}${[p.x, p.y, p.z, p.a, p.b, p.c, ...(p.m ?? [])].map((v) => Math.round(v * 2000)).join(',')}`).join(';');
  const geo = cached(key, () => sculptLater(prims, { cell, ao: 0.6, aoSize: cell * 3 }));
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = true;
  parent.add(mesh);
  for (const p of parts) p.removeFromParent();
  return mesh;
}
