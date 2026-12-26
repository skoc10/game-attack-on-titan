/**
 * Yontma aracı: küre, uzuv ve kutu gibi basit biçimler yumuşakça birleştirilip tek parça bir yüzeye çevrilir.
 * Her köşe hangi ekleme ne kadar bağlı olduğunu, malzemesini ve kuytuluğunu (girinti gölgesi) da bilir.
 */
export interface Prim {
  /** 0 elipsoit, 1 uzuv (iki ucu farklı kalınlıkta), 2 köşesi yuvarlak kutu, 3 alttan kesik elipsoit (saç kabuğu). */
  type: 0 | 1 | 2 | 3;
  /** Merkez. */
  x: number;
  y: number;
  z: number;
  /** Dünyadan biçimin kendi eksenlerine dönüş (satır satır 3×3); yoksa dönüşsüz. */
  m: number[] | null;
  /** Elipsoit: yarıçaplar. Uzuv: [üst kalınlık, yarı boy, alt kalınlık]. Kutu: yarı boylar. */
  a: number;
  b: number;
  c: number;
  /** Uzuvda ön-arka basıklık (1 yuvarlak). */
  flat: number;
  /** Komşusuna karışma payı (m). */
  k: number;
  /** Yüzeyden oyar. */
  sub: boolean;
  /** Eklem ve malzeme sırası. */
  joint: number;
  mat: number;
}

/** Biçimi saran kürenin yarıçapı. */
const reach = (p: Prim) => (p.type === 1 ? p.b + Math.max(p.a, p.c) * Math.max(1, p.flat) : Math.hypot(p.type === 2 ? p.a : Math.max(p.a, p.b, p.c), p.type === 2 ? p.b : 0, p.type === 2 ? p.c : 0));

export function primDist(p: Prim, wx: number, wy: number, wz: number): number {
  let x = wx - p.x;
  let y = wy - p.y;
  let z = wz - p.z;
  const m = p.m;
  if (m) {
    const tx = m[0] * x + m[1] * y + m[2] * z;
    const ty = m[3] * x + m[4] * y + m[5] * z;
    z = m[6] * x + m[7] * y + m[8] * z;
    x = tx;
    y = ty;
  }
  if (p.type === 1) {
    z /= p.flat;
    // Yarıçap eksen boyunca doğrusal değişir.
    const t = Math.min(1, Math.max(0, (y + p.b) / (2 * p.b)));
    const dy = y - (t * 2 - 1) * p.b;
    const d = Math.sqrt(x * x + dy * dy + z * z) - (p.c + (p.a - p.c) * t);
    return p.flat < 1 ? d * (0.5 + p.flat * 0.5) : d;
  }
  if (p.type === 2) {
    const r = Math.min(p.a, p.b, p.c) * 0.3;
    const qx = Math.abs(x) - p.a + r;
    const qy = Math.abs(y) - p.b + r;
    const qz = Math.abs(z) - p.c + r;
    const ox = Math.max(qx, 0);
    const oy = Math.max(qy, 0);
    const oz = Math.max(qz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
  }
  const ex = x / p.a;
  const ey = y / p.b;
  const ez = z / p.c;
  const k0 = Math.sqrt(ex * ex + ey * ey + ez * ez);
  if (k0 < 1e-6) return -Math.min(p.a, p.b, p.c);
  const gx = ex / p.a;
  const gy = ey / p.b;
  const gz = ez / p.c;
  const d = (k0 * (k0 - 1)) / Math.sqrt(gx * gx + gy * gy + gz * gz);
  return p.type === 3 ? Math.max(d, -(y + p.b * 0.25)) : d;
}

/** Bütün biçimlerin yumuşak birleşimi (eksi değer içeridedir). */
export function fieldDist(prims: Prim[], x: number, y: number, z: number): number {
  let d = 1e3;
  for (let i = 0; i < prims.length; i++) {
    const p = prims[i];
    const e = primDist(p, x, y, z);
    if (p.sub) {
      const h = Math.max(0, p.k - Math.abs(d + e)) / p.k;
      d = Math.max(d, -e) + h * h * p.k * 0.25;
    } else {
      const h = Math.max(0, p.k - Math.abs(d - e)) / p.k;
      d = Math.min(d, e) - h * h * p.k * 0.25;
    }
  }
  return d;
}

export interface SculptOpts {
  /** Izgara aralığı: küçüldükçe ayrıntı ve köşe sayısı artar. */
  cell: number;
  /** Eklem ağırlıkları hesaplansın mı ve geçişin yumuşaklığı (m). */
  joints?: number;
  /** Yüzeye kumaş kıvrımları eklensin mi. */
  cloth?: boolean;
  /** Kuytuların kararma gücü ve ölçeği (m). */
  ao?: number;
  aoSize?: number;
  /** Kuytularda ışığın rengi (deride kızıla kayar). */
  aoTint?: [number, number, number];
}

const BLOCK = 6;

/** Yontulan yüzeyin ham verisi: iş parçacıkları arasında kopyasız taşınır. */
export interface RawSurface {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  skinI: Uint16Array | null;
  skinW: Float32Array | null;
  index: Uint32Array;
  /** Malzeme öbekleri: [başlangıç, uzunluk, malzeme]. */
  groups: [number, number, number][];
}

/** Yumuşak üç boyutlu gürültü (0..1). */
function noise3(x: number, y: number, z: number) {
  const h = (a: number, b: number, c: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const f = (t: number) => t * t * (3 - 2 * t);
  const [u, v, w] = [f(x - i), f(y - j), f(z - k)];
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  const face = (c: number) => mix(mix(h(i, j, c), h(i + 1, j, c), u), mix(h(i, j + 1, c), h(i + 1, j + 1, c), u), v);
  return mix(face(k), face(k + 1), w);
}
/** Kumaş kıvrımları: enine uzayan, düzensiz ince dalgalar. */
const folds = (x: number, y: number, z: number) => (noise3(x * 24 + 5, y * 62 + x * 18, z * 24) - 0.5) * 0.0062 + (noise3(x * 60, y * 110, z * 60) - 0.5) * 0.0016;

/** Biçimlerden tek parça yüzey kurar. Üçgenler malzemeye (`Prim.mat`) göre gruplanır. Three'ye bağlı değildir: iş parçacığında da çalışır. */
export function sculptRaw(prims: Prim[], o: SculptOpts): RawSurface {
  const s = o.cell;
  const bump = o.cloth ? folds : undefined;
  const min = [1e9, 1e9, 1e9];
  const max = [-1e9, -1e9, -1e9];
  const rad = prims.map(reach);
  prims.forEach((p, i) => {
    if (p.sub) return;
    const r = rad[i];
    [p.x, p.y, p.z].forEach((v, a) => {
      min[a] = Math.min(min[a], v - r);
      max[a] = Math.max(max[a], v + r);
    });
  });
  const pad = s * 2.5;
  const dims = [0, 1, 2].map((a) => Math.ceil((max[a] - min[a] + pad * 2) / s / BLOCK) * BLOCK + 1);
  const [nx, ny, nz] = dims;
  const ox = min[0] - pad;
  const oy = min[1] - pad;
  const oz = min[2] - pad;
  const field = new Float32Array(nx * ny * nz).fill(1);
  const bx = (nx - 1) / BLOCK;
  const by = (ny - 1) / BLOCK;
  const bz = (nz - 1) / BLOCK;
  const lists: (Prim[] | null)[] = new Array(bx * by * bz).fill(null);
  const diag = (Math.sqrt(3) * BLOCK * s) / 2;
  let maxK = 0;
  for (const p of prims) maxK = Math.max(maxK, p.k);
  // Yüzeyden uzak bloklar atlanır; kalanlarda yalnızca yakındaki biçimler hesaba girer.
  for (let k = 0; k < bz; k++) {
    for (let j = 0; j < by; j++) {
      for (let i = 0; i < bx; i++) {
        const cx = ox + (i + 0.5) * BLOCK * s;
        const cy = oy + (j + 0.5) * BLOCK * s;
        const cz = oz + (k + 0.5) * BLOCK * s;
        const near: Prim[] = [];
        for (let q = 0; q < prims.length; q++) {
          const p = prims[q];
          const dx = cx - p.x;
          const dy = cy - p.y;
          const dz = cz - p.z;
          const lim = rad[q] + diag + maxK * 1.5 + s;
          if (dx * dx + dy * dy + dz * dz < lim * lim && primDist(p, cx, cy, cz) < diag * 1.6 + maxK * 1.5 + s) near.push(p);
        }
        if (near.length === 0 || near.every((p) => p.sub)) continue;
        lists[(k * by + j) * bx + i] = near;
        for (let c = 0; c <= BLOCK; c++) {
          for (let b = 0; b <= BLOCK; b++) {
            let at = ((k * BLOCK + c) * ny + j * BLOCK + b) * nx + i * BLOCK;
            const y = oy + (j * BLOCK + b) * s;
            const z = oz + (k * BLOCK + c) * s;
            for (let a = 0; a <= BLOCK; a++, at++) {
              const x = ox + (i * BLOCK + a) * s;
              field[at] = fieldDist(near, x, y, z) + (bump ? bump(x, y, z) : 0);
            }
          }
        }
      }
    }
  }

  // Yüzey ağı: işaretin değiştiği her hücreye bir köşe, her kesilen kenara bir dörtgen.
  const pos: number[] = [];
  const owner: Prim[][] = [];
  const idOf = new Int32Array(nx * ny * nz).fill(-1);
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const E = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  const v = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const list = lists[(Math.floor(k / BLOCK) * by + Math.floor(j / BLOCK)) * bx + Math.floor(i / BLOCK)];
        if (!list) continue;
        const base = at(i, j, k);
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          v[c] = field[base + (c & 1) + (c & 2 ? nx : 0) + (c & 4 ? nx * ny : 0)];
          if (v[c] < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let px = 0;
        let py = 0;
        let pz = 0;
        let n = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = E[e];
          const b = E[e + 1];
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          px += (a & 1) + ((b & 1) - (a & 1)) * t;
          py += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          pz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          n++;
        }
        idOf[base] = pos.length / 3;
        pos.push(ox + (i + px / n) * s, oy + (j + py / n) * s, oz + (k + pz / n) * s);
        owner.push(list);
      }
    }
  }

  const N = pos.length / 3;
  const P = new Float32Array(pos);
  const nor = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const mats = new Uint8Array(N);
  const skinI = o.joints ? new Uint16Array(N * 4) : null;
  const skinW = o.joints ? new Float32Array(N * 4) : null;
  const h = s * 0.5;
  const near = new Map<number, number>();
  for (let i = 0; i < N; i++) {
    const L = owner[i];
    let x = P[i * 3];
    let y = P[i * 3 + 1];
    let z = P[i * 3 + 2];
    const f = (a: number, b: number, c: number) => fieldDist(L, a, b, c) + (bump ? bump(a, b, c) : 0);
    let gx = 0;
    let gy = 0;
    let gz = 0;
    for (let it = 0; it < 2; it++) {
      const a = f(x + h, y - h, z - h);
      const b = f(x - h, y - h, z + h);
      const c = f(x - h, y + h, z - h);
      const d = f(x + h, y + h, z + h);
      gx = a - b - c + d;
      gy = -a - b + c + d;
      gz = -a + b - c + d;
      const l = Math.hypot(gx, gy, gz) || 1;
      gx /= l;
      gy /= l;
      gz /= l;
      if (it === 0) {
        // Köşe tam yüzeye oturtulur: ızgaranın basamakları kaybolur.
        const e = Math.max(-s, Math.min(s, f(x, y, z)));
        x -= gx * e;
        y -= gy * e;
        z -= gz * e;
      }
    }
    P.set([x, y, z], i * 3);
    nor.set([gx, gy, gz], i * 3);
    if (o.ao) {
      const q = o.aoSize ?? 0.03;
      let occ = 0;
      for (const [r, w] of [[q, 0.6], [q * 2.2, 0.4]] as const) occ += Math.max(0, 1 - fieldDist(L, x + gx * r, y + gy * r, z + gz * r) / r) * w;
      occ = Math.min(1, occ * o.ao);
      const t = o.aoTint ?? [1, 1, 1];
      col.set([1 - occ * t[0], 1 - occ * t[1], 1 - occ * t[2]], i * 3);
    } else col.fill(1, i * 3, i * 3 + 3);
    let best = 1e9;
    near.clear();
    for (const p of L) {
      if (p.sub) continue;
      const d = primDist(p, x, y, z);
      if (d < best) {
        best = d;
        mats[i] = p.mat;
      }
      const c = near.get(p.joint);
      if (c === undefined || d < c) near.set(p.joint, d);
    }
    if (skinI && skinW) {
      const w = [...near].map(([j, d]) => [j, Math.exp(-(d - best) / o.joints!)] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = w.reduce((a, b) => a + b[1], 0);
      w.forEach(([j, q], c) => {
        skinI[i * 4 + c] = j;
        skinW[i * 4 + c] = q / sum;
      });
    }
  }

  const tris: number[][] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // Dörtgenin malzemesi köşelerin çoğunluğundan gelir.
    const m = [mats[a], mats[b], mats[c], mats[d]].sort()[1];
    (tris[m] ??= []).push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  };
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const b = at(i, j, k);
        const neg = field[b] < 0;
        if (neg !== field[b + 1] < 0) quad(idOf[at(i, j - 1, k - 1)], idOf[at(i, j, k - 1)], idOf[b], idOf[at(i, j - 1, k)], !neg);
        if (neg !== field[b + nx] < 0) quad(idOf[at(i - 1, j, k - 1)], idOf[at(i - 1, j, k)], idOf[b], idOf[at(i, j, k - 1)], !neg);
        if (neg !== field[b + nx * ny] < 0) quad(idOf[at(i - 1, j - 1, k)], idOf[at(i, j - 1, k)], idOf[b], idOf[at(i - 1, j, k)], !neg);
      }
    }
  }
  const index = new Uint32Array(tris.reduce((n, t) => n + (t ? t.length : 0), 0));
  const groups: [number, number, number][] = [];
  let start = 0;
  tris.forEach((t, m) => {
    index.set(t, start);
    groups.push([start, t.length, m]);
    start += t.length;
  });
  return { pos: P, nor, col, skinI, skinW, index, groups };
}
