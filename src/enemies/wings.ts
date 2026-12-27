import * as THREE from 'three';

/** Kanadın kemik uçları (birim boyda gövde, kanat düzleminde): omuz, dirsek, bilek ve dört parmak ucu, kökün altı. */
const ROOT: P = [0, 0, 0];
const ELBOW: P = [0.17, 0.15, -0.03];
const WRIST: P = [0.36, 0.22, 0.0];
const TIPS: P[] = [
  [0.82, 0.16, -0.06],
  [0.74, -0.1, -0.07],
  [0.54, -0.27, -0.06],
  [0.31, -0.33, -0.05],
];
const BASE: P = [0.015, -0.24, -0.02];
type P = [number, number, number];

const BONES: [P, P, number][] = [
  [ROOT, ELBOW, 0.017],
  [ELBOW, WRIST, 0.013],
  ...TIPS.map((t, i): [P, P, number] => [WRIST, t, 0.0085 - i * 0.0007]),
];

/** Kemikler: kapsül olarak kurulacak uç çiftleri (`s` yönünde). */
export function wingBones(s: number) {
  return BONES.map(([a, b, r]) => ({ a: new THREE.Vector3(a[0] * s, a[1], a[2]), b: new THREE.Vector3(b[0] * s, b[1], b[2]), r }));
}

const cache = new Map<number, THREE.BufferGeometry>();
/** Kanat zarı: parmakların arasında gerilen, arka kenarı içe kavisli deri; ortası hafifçe şişkindir. */
export function wingSkin(s: number) {
  const had = cache.get(s);
  if (had) return had;
  const pos: number[] = [];
  const col: number[] = [];
  const N = 7;
  // Her göz (iki kemiğin arası) bir üçgen yama: tepe ortak, taban kenarı içe çekik.
  const patch = (o: P, a: P, b: P, sag: number) => {
    const at = (i: number, j: number): P => {
      const v = i / N;
      const u = i === 0 ? 0 : j / i;
      const e: P = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
      const arch = 4 * u * (1 - u);
      const k = v * (1 - sag * arch * v);
      return [o[0] + (e[0] - o[0]) * k, o[1] + (e[1] - o[1]) * k, o[2] + (e[2] - o[2]) * k - 0.035 * arch * v * (1.2 - v)];
    };
    const put = (p: P, edge: number) => {
      pos.push(p[0] * s, p[1], p[2]);
      const c = 1 - edge * 0.35;
      col.push(c, c, c);
    };
    for (let i = 0; i < N; i++) {
      for (let j = 0; j <= i; j++) {
        put(at(i, j), i / N);
        put(at(i + 1, j), (i + 1) / N);
        put(at(i + 1, j + 1), (i + 1) / N);
        if (j < i) {
          put(at(i, j), i / N);
          put(at(i + 1, j + 1), (i + 1) / N);
          put(at(i, j + 1), i / N);
        }
      }
    }
  };
  for (let i = 0; i < TIPS.length - 1; i++) patch(WRIST, TIPS[i], TIPS[i + 1], 0.34);
  patch(WRIST, TIPS[3], BASE, 0.22);
  patch(WRIST, BASE, ELBOW, 0);
  patch(ELBOW, BASE, ROOT, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  cache.set(s, g);
  return g;
}
