import { mulberry32, type Rng } from './rng';

/**
 * Kodla çizilen bütün dokular: harici görsel dosyası yok. Three'ye bağlı değildir; arka planda (iş parçacığında) çizilir,
 * `textures.ts` sonucu malzemelere dağıtır.
 */
export interface Painted {
  w: number;
  h: number;
  map: Uint8ClampedArray;
  /** Aynı yükseklikten çıkan kabartı haritası. */
  normal?: Uint8ClampedArray;
}

export function canvas(w: number, h: number) {
  // İş parçacığında sayfa yoktur; orada ekran dışı tuval kullanılır.
  const c = typeof document === 'undefined' ? (new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement) : document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

const pixels = (g: CanvasRenderingContext2D, w: number, h: number): Painted => ({ w, h, map: g.getImageData(0, 0, w, h).data as Uint8ClampedArray });

/** Döşenen değer gürültüsü (0..1): `n` yatayda, `m` düşeyde dönem sayısı. */
export function tileNoise(rng: Rng, n: number, m = n) {
  const g = Float32Array.from({ length: n * m }, () => rng());
  return (u: number, v: number) => {
    const x = u * n;
    const y = v * m;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => g[(((b % m) + m) % m) * n + (((a % n) + n) % n)];
    const p = at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx;
    const q = at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx;
    return p * (1 - fy) + q * fy;
  };
}

/** Birkaç dönemin toplamı: bulutsu, döşenen gürültü (0..1). */
export function tileFbm(rng: Rng, base: number, octaves: number) {
  const layers = Array.from({ length: octaves }, (_, i) => tileNoise(rng, base * 2 ** i));
  let norm = 0;
  for (let i = 0; i < octaves; i++) norm += 0.5 ** i;
  return (u: number, v: number) => {
    let s = 0;
    for (let i = 0; i < octaves; i++) s += layers[i](u, v) * 0.5 ** i;
    return s / norm;
  };
}

/** Tuvalin her pikselini `k(u, v)` ile çarpar: çizimin üstüne gürültüyle leke, kir ve aşınma ekler. */
function shadeCanvas(g: CanvasRenderingContext2D, w: number, h: number, k: (u: number, v: number) => [number, number, number] | number) {
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const m = k(x / w, y / h);
      const i = (y * w + x) * 4;
      if (typeof m === 'number') {
        d[i] *= m;
        d[i + 1] *= m;
        d[i + 2] *= m;
      } else {
        d[i] *= m[0];
        d[i + 1] *= m[1];
        d[i + 2] *= m[2];
      }
    }
  }
  g.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- yer ve deri
function grass() {
  const S = 1024;
  const { g } = canvas(S, S);
  const rng = mulberry32(11);
  g.fillStyle = '#b3bb8c';
  g.fillRect(0, 0, S, S);
  // Alttan üste üç kat ot sapı: koyu dipler, orta ton, ışık alan uçlar. Kenarda sarılarak döşenir.
  const layers: [number, number, number, number][] = [
    [9000, 96, 118, 66],
    [12000, 142, 162, 98],
    [8000, 196, 208, 142],
  ];
  for (const [n, r0, g0, b0] of layers) {
    for (let i = 0; i < n; i++) {
      const x = rng() * S;
      const y = rng() * S;
      const a = rng() * 6.28;
      const l = 7 + rng() * 15;
      const v = 0.82 + rng() * 0.36;
      const dry = rng() < 0.12 ? 34 : 0;
      g.strokeStyle = `rgba(${r0 * v + dry},${g0 * v + dry * 0.5},${b0 * v},0.6)`;
      g.lineWidth = 1.2 + rng() * 1.8;
      const dx = Math.cos(a) * l;
      const dy = Math.sin(a) * l;
      const wrap = x < 24 || y < 24 || x > S - 24 || y > S - 24;
      for (const ox of wrap ? [-S, 0, S] : [0]) {
        for (const oy of wrap ? [-S, 0, S] : [0]) {
          g.beginPath();
          g.moveTo(x + ox, y + oy);
          g.quadraticCurveTo(x + ox + dx * 0.5 - dy * 0.18, y + oy + dy * 0.5 + dx * 0.18, x + ox + dx, y + oy + dy);
          g.stroke();
        }
      }
    }
  }
  const big = tileFbm(rng, 4, 4);
  const soil = tileFbm(rng, 7, 4);
  shadeCanvas(g, S, S, (u, v) => {
    const b = 0.8 + big(u, v) * 0.42;
    // Otların seyreldiği yerlerde toprak görünür.
    const e = Math.max(0, soil(u, v) - 0.6) * 2.2;
    return [b * (1 + e * 0.16), b * (1 - e * 0.2), b * (1 - e * 0.22)];
  });
  return pixels(g, S, S);
}

function dirt() {
  const W = 512;
  const H = 1024;
  const { g } = canvas(W, H);
  const rng = mulberry32(12);
  g.fillStyle = '#8f7a5e';
  g.fillRect(0, 0, W, H);
  const big = tileFbm(rng, 5, 5);
  const fine = tileFbm(rng, 40, 3);
  shadeCanvas(g, W, H, (u, v) => {
    // İki tekerlek izi çökük ve koyu, aralarında kabarık ot sırtı; kenarlar çayıra karışır.
    const wob = Math.sin(v * Math.PI * 2) * 0.012;
    const rut = Math.exp(-(((u - 0.32 - wob) / 0.055) ** 2)) + Math.exp(-(((u - 0.68 - wob) / 0.055) ** 2));
    const n = 0.7 + big(u, v) * 0.45 + (fine(u, v) - 0.5) * 0.3;
    const edge = Math.min(u, 1 - u);
    const green = Math.max(0, 1 - edge / 0.13 + (big(v, u) - 0.5) * 1.6) * 0.75 + Math.exp(-(((u - 0.5) / 0.07) ** 2)) * Math.max(0, fine(u, v) * 1.5 - 0.35) * 0.6;
    const k = Math.min(1, Math.max(0, green));
    const b = n * (1 - rut * 0.3);
    return [b * (1.08 - 0.22 * k), b * (1.02 + 0.12 * k), b * (0.96 - 0.22 * k)];
  });
  // Çakıllar: gölgesi ve ışığı olan küçük taşlar.
  for (let i = 0; i < 1500; i++) {
    const x = W * (0.1 + rng() * 0.8);
    const y = rng() * H;
    const r = 1.2 + rng() * rng() * 6;
    const v = 118 + rng() * 80;
    g.fillStyle = 'rgba(40,30,20,0.5)';
    g.beginPath();
    g.ellipse(x + r * 0.4, y + r * 0.45, r, r * 0.8, 0, 0, 7);
    g.fill();
    g.fillStyle = `rgb(${v},${v * 0.94},${v * 0.85})`;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.78, rng() * 3, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(255,245,225,0.25)';
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.25, r * 0.5, r * 0.35, 0, 0, 7);
    g.fill();
  }
  return pixels(g, W, H);
}

/**
 * Deri dokusu (tek, paylaşılan): hafif lekeler, kılcal damar izleri ve gözenekler.
 * Renk haritası beyaza yakındır, malzeme rengiyle çarpılır; aynı doku kabartma haritası olarak da kullanılır.
 */
function skin() {
  const S = 512;
  const { g } = canvas(S, S);
  const rng = mulberry32(4242);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  const flush = tileFbm(rng, 4, 4); // kızarıklık
  const pale = tileFbm(rng, 6, 3);
  const vein = tileFbm(rng, 5, 3);
  const wrinkle = tileNoise(rng, 40, 90);
  const pore = tileNoise(rng, 120);
  shadeCanvas(g, S, S, (u, v) => {
    const f = Math.max(0, flush(u, v) - 0.45) * 1.1;
    const b = Math.max(0, 1 - Math.abs(vein(u, v) - 0.5) * 34) * Math.max(0, pale(u, v) - 0.42) * 0.5;
    const n = 0.93 + pale(u, v) * 0.08 - (wrinkle(u, v) * 0.035 + (pore(u, v) > 0.78 ? 0.035 : 0));
    return [n * (1 - b * 0.55), n * (1 - f * 0.22 - b * 0.3), n * (1 - f * 0.27 - b * 0.1)];
  });
  return pixels(g, S, S);
}

/**
 * Çıplak kas dokusu: boyuna uzanan ince lifler (koyu oluklar, açık sırtlar) ve aralarda beyazımsı kiriş şeritleri.
 * Malzemenin rengiyle çarpılır; tümsek haritası olarak da kullanılır.
 */
function muscle() {
  const S = 512;
  const { g } = canvas(S, S);
  const rng = mulberry32(7171);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, S, S);
  const bundle = tileNoise(rng, 14, 3); // kas demetleri
  const fiber = tileNoise(rng, 70, 7);
  const fine = tileNoise(rng, 180, 14);
  const fat = tileFbm(rng, 4, 4);
  const sway = tileNoise(rng, 3, 4);
  shadeCanvas(g, S, S, (u, v) => {
    const x = u + (sway(u, v) - 0.5) * 0.09;
    const groove = Math.max(0, 1 - Math.abs(bundle(x, v) - 0.5) * 9);
    const t = fiber(x, v) * 0.6 + fine(x, v) * 0.4;
    // Demetlerin arasında ve kas uçlarında soluk kiriş zarı.
    const w = Math.max(0, fat(u, v) - 0.6) * 1.3;
    const k = 0.72 + t * 0.32 - groove * 0.24;
    return [Math.min(1, k * 1.06 + w * 0.5), Math.min(1, k * 0.86 + w * 0.85), Math.min(1, k * 0.84 + w * 0.8)];
  });
  return pixels(g, S, S);
}

// ---------------------------------------------------------------- yapı yüzeyleri
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** Bir kez hesaplanan döşenen gürültü alanları: dokular bunları farklı kaydırmalarla paylaşır. */
const FN = 512;
let fields: { cloud: Float32Array; grain: Float32Array } | null = null;
function noiseFields() {
  if (fields) return fields;
  const rng = mulberry32(909);
  const make = (f: (u: number, v: number) => number) => {
    const a = new Float32Array(FN * FN);
    for (let y = 0; y < FN; y++) for (let x = 0; x < FN; x++) a[y * FN + x] = f(x / FN, y / FN);
    return a;
  };
  return (fields = { cloud: make(tileFbm(rng, 4, 6)), grain: make(tileFbm(rng, 48, 3)) });
}
/** Alandan yumuşak okuma; `u`, `v` birimi bir karodur, tam sayı katlarda kendini yineler. */
function read(a: Float32Array, u: number, v: number) {
  const x = u * FN;
  const y = v * FN;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const m = FN - 1;
  const p = a[(iy & m) * FN + (ix & m)] * (1 - fx) + a[(iy & m) * FN + ((ix + 1) & m)] * fx;
  const q = a[((iy + 1) & m) * FN + (ix & m)] * (1 - fx) + a[((iy + 1) & m) * FN + ((ix + 1) & m)] * fx;
  return p * (1 - fy) + q * fy;
}

/** Kenarları sarılan kutu bulanıklığı (iki yönde). */
function blur(h: Float32Array, W: number, H: number, r: number) {
  const t = new Float32Array(h.length);
  const o = new Float32Array(h.length);
  const n = r * 2 + 1;
  for (let y = 0; y < H; y++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += h[y * W + ((k + W) % W)];
    for (let x = 0; x < W; x++) {
      t[y * W + x] = s / n;
      s += h[y * W + ((x + r + 1) % W)] - h[y * W + ((x - r + W) % W)];
    }
  }
  for (let x = 0; x < W; x++) {
    let s = 0;
    for (let k = -r; k <= r; k++) s += t[((k + H) % H) * W + x];
    for (let y = 0; y < H; y++) {
      o[y * W + x] = s / n;
      s += t[((y + r + 1) % H) * W + x] - t[((y - r + H) % H) * W + x];
    }
  }
  return o;
}

/**
 * Renk (RGB, 0..255) ve yükseklikten (0..1) yüzey üretir. `depth`: kabartının dikliği (piksel başına),
 * `ao`: oyukların kararması, `aoR`: oyuk aranan yarıçap (piksel).
 */
function surface(W: number, H: number, rgb: Uint8ClampedArray, h: Float32Array, depth: number, ao = 1, aoR = 7): Painted {
  const map = new Uint8ClampedArray(W * H * 4);
  const normal = new Uint8ClampedArray(W * H * 4);
  const wide = blur(h, W, H, aoR);
  for (let y = 0; y < H; y++) {
    const up = ((y - 1 + H) % H) * W;
    const dn = ((y + 1) % H) * W;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const k = i * 4;
      const shade = 1 - clamp((wide[i] - h[i]) * 1.7 * ao);
      map[k] = rgb[k] * shade;
      map[k + 1] = rgb[k + 1] * shade;
      map[k + 2] = rgb[k + 2] * shade;
      map[k + 3] = 255;
      const dx = (h[y * W + ((x + 1) % W)] - h[y * W + ((x - 1 + W) % W)]) * depth;
      const dy = (h[dn + x] - h[up + x]) * depth;
      const l = 1 / Math.hypot(dx, dy, 1);
      normal[k] = (-dx * l * 0.5 + 0.5) * 255;
      normal[k + 1] = (dy * l * 0.5 + 0.5) * 255;
      normal[k + 2] = (l * 0.5 + 0.5) * 255;
      normal[k + 3] = 255;
    }
  }
  return { w: W, h: H, map, normal };
}

/** Kesme taş: kaba yontulmuş, kenarları yıpranmış bloklar; bir karo 8 m, taş sıraları 1 m. */
function stone() {
  const S = 1024;
  const rng = mulberry32(14);
  const { cloud, grain } = noiseFields();
  const rows = 8;
  const rh = S / rows;
  // Sıra sıra blok sınırları; son blok başa sarılır.
  const cuts = Array.from({ length: rows }, () => {
    const c = [rng() * 90];
    while (c[c.length - 1] < S + c[0] - 230) c.push(c[c.length - 1] + 118 + rng() * 128);
    return c;
  });
  const look = cuts.map((c) => c.map(() => ({ v: 0.72 + rng() * 0.3, warm: rng(), dx: (rng() - 0.5) * 0.1, dy: (rng() - 0.5) * 0.1, up: rng() * 0.12, o: rng() })));
  const rgb = new Uint8ClampedArray(S * S * 4);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const w1 = read(cloud, u * 2, v * 2);
      // Harç çizgisi düz değil: taşların kenarı hafifçe eğri büğrü.
      const yy = y + (read(cloud, u * 3 + 0.3, v * 3) - 0.5) * 16;
      const r = ((Math.floor(yy / rh) % rows) + rows) % rows;
      const c = cuts[r];
      let xx = x + (read(cloud, u * 3, v * 3 + 0.6) - 0.5) * 16;
      if (xx < c[0]) xx += S;
      let b = c.length - 1;
      while (b > 0 && xx < c[b]) b--;
      const x0 = c[b];
      const x1 = b + 1 < c.length ? c[b + 1] : c[0] + S;
      const fy = ((yy % rh) + rh) % rh;
      const ex = Math.min(xx - x0, x1 - xx);
      const ey = Math.min(fy, rh - fy);
      // Köşeler yuvarlanır: iki kenara uzaklığın yumuşak en küçüğü.
      const R = 20;
      const qx = Math.max(0, R - ex);
      const qy = Math.max(0, R - ey);
      const edge = R - Math.hypot(qx, qy);
      const body = smooth(2.5, 13, edge);
      const L = look[r][b];
      const g = read(grain, u * 2 + L.o, v * 2);
      const chip = smooth(0.56, 0.7, read(cloud, u * 4 + L.o, v * 4 + L.o)) * 0.16;
      const tilt = ((xx - x0) / (x1 - x0) - 0.5) * L.dx + (fy / rh - 0.5) * L.dy;
      const i = y * S + x;
      h[i] = body * (0.62 + L.up + tilt - chip) + (g - 0.5) * (0.05 + body * 0.13) + w1 * 0.06 * body;
      const mossy = smooth(0.52, 0.72, read(cloud, u + 0.41, v + 0.17)) * (0.35 + 0.65 * (1 - body));
      const t = L.v * (0.82 + w1 * 0.26 + (g - 0.5) * 0.34) - chip * 0.35;
      const m = 1 - body;
      const col = [
        (178 + L.warm * 16) * t * body + 112 * m,
        (174 + L.warm * 6) * t * body + 104 * m,
        (166 - L.warm * 10) * t * body + 92 * m,
      ];
      const k = i * 4;
      rgb[k] = col[0] * (1 - mossy * 0.36);
      rgb[k + 1] = col[1] * (1 - mossy * 0.24);
      rgb[k + 2] = col[2] * (1 - mossy * 0.42);
    }
  }
  return surface(S, S, rgb, h, 5.5, 0.9, 6);
}

/** Arnavut kaldırımı: boyları değişen, üstü aşınmış taşlar; aralarında toprak ve ot. Bir karo 5 m. */
function cobble() {
  const S = 1024;
  const N = 15;
  const rng = mulberry32(13);
  const { cloud, grain } = noiseFields();
  const cell = Array.from({ length: N * N }, () => ({ x: 0.5 + (rng() - 0.5) * 0.62, y: 0.5 + (rng() - 0.5) * 0.62, v: 0.7 + rng() * 0.36, warm: rng(), up: rng() * 0.25, ax: (rng() - 0.5) * 0.35, ay: (rng() - 0.5) * 0.35 }));
  const rgb = new Uint8ClampedArray(S * S * 4);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const px = u * N + (read(cloud, u * 3, v * 3) - 0.5) * 0.5;
      const py = v * N + (read(cloud, u * 3 + 0.5, v * 3) - 0.5) * 0.5;
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      let d1 = 9;
      let d2 = 9;
      let best = cell[0];
      let bx = 0;
      let by = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const c = cell[(((iy + j) % N) + N) % N * N + ((((ix + i) % N) + N) % N)];
          const dx = ix + i + c.x - px;
          const dy = iy + j + c.y - py;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = c;
            bx = dx;
            by = dy;
          } else if (d < d2) d2 = d;
        }
      }
      const e = d2 - d1; // taşın kenarına uzaklık
      const body = smooth(0.05, 0.24, e);
      const g = read(grain, u * 2, v * 2);
      const big = read(cloud, u, v);
      const i = y * S + x;
      h[i] = body * (0.5 + best.up + Math.min(0.5, e) * 0.35 + bx * best.ax + by * best.ay) + (g - 0.5) * 0.12;
      const t = best.v * (0.84 + big * 0.2 + (g - 0.5) * 0.3);
      const soil = 1 - body;
      const green = smooth(0.5, 0.64, read(cloud, u * 2 + 0.7, v * 2 + 0.2)) * soil;
      const k = i * 4;
      rgb[k] = (158 + best.warm * 22) * t * body + (100 - green * 24) * soil;
      rgb[k + 1] = (152 + best.warm * 10) * t * body + (90 + green * 2) * soil;
      rgb[k + 2] = (142 - best.warm * 6) * t * body + (76 - green * 26) * soil;
    }
  }
  return surface(S, S, rgb, h, 5, 0.75, 6);
}

/** Alaturka kiremit: üst üste binen kavisli sıralar, kırık ve yosunlu tekler. Bir karo 3 m. */
function roof() {
  const S = 512;
  const rng = mulberry32(16);
  const { cloud, grain } = noiseFields();
  const rows = 8;
  const cols = 10;
  const tile = Array.from({ length: rows * cols }, () => ({ v: 0.78 + rng() * 0.34, warm: rng(), dy: (rng() - 0.5) * 0.12, moss: rng() }));
  const rgb = new Uint8ClampedArray(S * S * 4);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const px = u * cols;
      const c = Math.floor(px) % cols;
      const fx = px - Math.floor(px);
      // Alt kenarı hilal biçimli: sıra sınırı ortada aşağı sarkar.
      const sag = Math.sin(fx * Math.PI) * 0.16;
      const py0 = v * rows - sag;
      const t0 = tile[((Math.floor(py0 + 8) % rows) * cols + c) % tile.length];
      const py = py0 + t0.dy * 0.5;
      const r = ((Math.floor(py) % rows) + rows) % rows;
      const fy = py - Math.floor(py);
      const T = tile[r * cols + c];
      const arch = Math.sin(fx * Math.PI);
      const g = read(grain, u * 2, v * 2);
      const i = y * S + x;
      // Alt uç kalın ve yüksek, üst uç bir üsttekinin altına girer.
      h[i] = arch * 0.55 + fy * 0.42 * smooth(1, 0.94, fy) + (g - 0.5) * 0.1;
      const big = read(cloud, u + 0.2, v + 0.6);
      const moss = smooth(0.6, 0.8, big + (T.moss - 0.5) * 0.3) * 0.45;
      const lip = 1 - (1 - smooth(0, 0.14, fy)) * 0.42; // üstteki kiremidin gölgesi
      const t = T.v * (0.76 + arch * 0.26 + (g - 0.5) * 0.3) * lip;
      const k = i * 4;
      rgb[k] = (188 + T.warm * 18) * t * (1 - moss * 0.45);
      rgb[k + 1] = (98 + T.warm * 26) * t * (1 + moss * 0.12);
      rgb[k + 2] = (72 + T.warm * 14) * t * (1 - moss * 0.15);
    }
  }
  return surface(S, S, rgb, h, 3.4, 0.8, 5);
}

/** Tahta: yan yana kalaslar, damarlar, budaklar ve çivi başları. Bir karo, kutunun bir yüzüdür. */
function plank() {
  const S = 512;
  const rng = mulberry32(18);
  const { cloud, grain } = noiseFields();
  const n = 5;
  const plank = Array.from({ length: n }, () => ({ v: 0.8 + rng() * 0.28, o: rng(), knot: rng() }));
  const rgb = new Uint8ClampedArray(S * S * 4);
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const p = Math.floor(v * n);
      const fv = v * n - p;
      const P = plank[p];
      const gap = smooth(0, 0.05, Math.min(fv, 1 - fv));
      const kx = u - P.knot;
      const ky = (fv - 0.5) * 0.2;
      const knot = Math.exp(-(kx * kx + ky * ky) * 900);
      const wave = read(cloud, u * 0.5 + P.o, v) * 7 + fv * 9 + knot * 6;
      const vein = 0.5 + 0.5 * Math.sin(wave * 6.283);
      const g = read(grain, u * 0.25 + P.o, v * 3);
      const i = y * S + x;
      h[i] = gap * (0.6 + vein * 0.1) + (g - 0.5) * 0.24;
      const t = P.v * (0.8 + vein * 0.14 + (g - 0.5) * 0.5) * (1 - knot * 0.45) * (0.45 + 0.55 * gap);
      const k = i * 4;
      rgb[k] = 236 * t;
      rgb[k + 1] = 226 * t;
      rgb[k + 2] = 212 * t;
    }
  }
  return surface(S, S, rgb, h, 3, 0.6, 4);
}

/** Yarı ahşap cephe: dört ayrı 4 m × 3,2 m bölme (pencere, kepenk, çapraz kiriş). Bir karo 8 m × 6,4 m. */
function facade() {
  const S = 1024;
  const P = S / 2;
  const rng = mulberry32(15);
  const { cloud, grain } = noiseFields();
  const col = canvas(S, S);
  const hgt = canvas(S, S);
  const both = (color: string, up: number, draw: (g: CanvasRenderingContext2D) => void) => {
    col.g.fillStyle = col.g.strokeStyle = color;
    hgt.g.fillStyle = hgt.g.strokeStyle = `rgb(${up},${up},${up})`;
    draw(col.g);
    draw(hgt.g);
  };
  both('#e9dfca', 92, (g) => g.fillRect(0, 0, S, S));
  const wood = (r: Rng) => {
    const v = 62 + r() * 20;
    return `rgb(${v + 14},${v - 6},${v - 22})`;
  };
  const beam = (x0: number, y0: number, x1: number, y1: number, w: number, up = 178) => {
    const c = wood(rng);
    both(c, up, (g) => {
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
    });
    // Damarlar kirişin boyunca uzanır.
    const l = Math.hypot(x1 - x0, y1 - y0);
    const nx = -(y1 - y0) / l;
    const ny = (x1 - x0) / l;
    for (let i = 0; i < w / 2.4; i++) {
      const o = (rng() - 0.5) * w * 0.9;
      col.g.strokeStyle = rng() < 0.6 ? 'rgba(20,12,6,0.4)' : 'rgba(190,150,110,0.22)';
      col.g.lineWidth = 0.8 + rng() * 1.4;
      col.g.beginPath();
      col.g.moveTo(x0 + nx * o, y0 + ny * o);
      col.g.lineTo(x1 + nx * (o + (rng() - 0.5) * 4), y1 + ny * (o + (rng() - 0.5) * 4));
      col.g.stroke();
    }
  };
  /** Yarım bölme (2 m): `x`, `y` sol üst köşe. */
  const half = (x: number, y: number, kind: 'brace' | 'cross' | 'window' | 'shutter' | 'box' | 'rail', flip: boolean) => {
    const W = P / 2;
    const a = x + 14;
    const b = x + W - 14;
    const top = y + 30;
    const bot = y + P;
    if (kind === 'brace') {
      beam(a, y + P * 0.52, b, y + P * 0.52, 20);
      beam(flip ? b : a, bot, flip ? a : b, y + P * 0.54, 22, 168);
      return;
    }
    if (kind === 'cross') {
      beam(a, bot, b, top, 21, 164);
      beam(b, bot, a, top, 21, 172);
      return;
    }
    if (kind === 'rail') {
      beam(a, y + P * 0.36, b, y + P * 0.36, 18);
      beam(a, y + P * 0.7, b, y + P * 0.7, 18);
      return;
    }
    const ww = kind === 'shutter' ? 92 : 118;
    const wx = x + W / 2 - ww / 2;
    const wy = y + P * 0.24;
    const wh = P * 0.42;
    if (kind === 'shutter') {
      const paint = flip ? [74, 98, 88] : [104, 62, 48];
      for (const s of [-1, 1]) {
        const sx = s < 0 ? wx - 50 : wx + ww + 4;
        both(`rgb(${paint.join()})`, 186, (g) => g.fillRect(sx, wy - 4, 46, wh + 8));
        for (let i = 0; i < 9; i++) both(`rgb(${paint.map((q) => Math.round(q * (0.72 + (i % 2) * 0.1))).join()})`, 150, (g) => g.fillRect(sx + 6, wy + 6 + i * (wh / 9), 34, wh / 9 - 7));
      }
    }
    both('#57402c', 214, (g) => g.fillRect(wx - 9, wy - 9, ww + 18, wh + 18));
    both('#1d2733', 34, (g) => g.fillRect(wx, wy, ww, wh));
    // Camda gökyüzü yansır: üstte açık, altta koyu; eğik bir ışık şeridi.
    const sky = col.g.createLinearGradient(0, wy, 0, wy + wh);
    sky.addColorStop(0, 'rgba(176,204,226,0.85)');
    sky.addColorStop(0.5, 'rgba(94,118,142,0.6)');
    sky.addColorStop(1, 'rgba(30,38,48,0.3)');
    col.g.fillStyle = sky;
    col.g.fillRect(wx, wy, ww, wh);
    col.g.save();
    col.g.beginPath();
    col.g.rect(wx, wy, ww, wh);
    col.g.clip();
    col.g.fillStyle = 'rgba(235,244,250,0.2)';
    col.g.beginPath();
    col.g.moveTo(wx + ww * 0.1, wy + wh);
    col.g.lineTo(wx + ww * 0.62, wy);
    col.g.lineTo(wx + ww * 0.92, wy);
    col.g.lineTo(wx + ww * 0.4, wy + wh);
    col.g.fill();
    // İçeride perde
    col.g.fillStyle = 'rgba(222,210,186,0.3)';
    col.g.fillRect(wx, wy, ww * 0.2, wh);
    col.g.fillRect(wx + ww * 0.8, wy, ww * 0.2, wh);
    col.g.restore();
    both('#6a4f38', 190, (g) => {
      g.fillRect(wx + ww / 2 - 4, wy, 8, wh);
      for (const q of [0.33, 0.66]) g.fillRect(wx, wy + wh * q - 3, ww, 6);
    });
    both('#6a5038', 240, (g) => g.fillRect(wx - 16, wy + wh + 6, ww + 32, 14)); // denizlik
    if (kind === 'box') {
      both('#6b4630', 236, (g) => g.fillRect(wx - 6, wy + wh + 10, ww + 12, 30));
      for (let i = 0; i < 90; i++) {
        const fx = wx - 6 + rng() * (ww + 12);
        const fy = wy + wh - 12 + rng() * 26;
        const leaf = rng() < 0.62;
        both(leaf ? `rgb(${52 + rng() * 40},${92 + rng() * 46},44)` : ['#c8443a', '#e8c14a', '#d88aa8', '#f0e8dc'][Math.floor(rng() * 4)], 200 + rng() * 55, (g) => {
          g.beginPath();
          g.arc(fx, fy, leaf ? 6 : 4.4, 0, 7);
          g.fill();
        });
      }
    }
  };
  const plan: [Parameters<typeof half>[2], Parameters<typeof half>[2]][] = [
    ['brace', 'shutter'],
    ['box', 'brace'],
    ['window', 'cross'],
    ['rail', 'shutter'],
  ];
  plan.forEach(([l, r], i) => {
    const x = (i % 2) * P;
    const y = Math.floor(i / 2) * P;
    half(x, y, l, i % 2 === 1);
    half(x + P / 2, y, r, i % 3 === 0);
    beam(x + P / 2, y, x + P / 2, y + P, 24);
    beam(x, y, x, y + P, 26);
    if (x === 0) beam(S, y, S, y + P, 26);
    beam(x, y + 15, x + P, y + 15, 32, 200);
  });
  const ci = col.g.getImageData(0, 0, S, S).data;
  const hi = hgt.g.getImageData(0, 0, S, S).data;
  const h = new Float32Array(S * S);
  for (let i = 0; i < h.length; i++) h[i] = hi[i * 4] / 255;
  const soft = blur(h, S, S, 1);
  const rgb = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      const k = i * 4;
      const u = x / S;
      const v = y / S;
      const g = read(grain, u * 2, v * 2);
      const big = read(cloud, u * 2, v * 2);
      const glass = h[i] < 0.2 ? 1 : 0;
      const plaster = h[i] > 0.33 && h[i] < 0.39 ? 1 : 0;
      // Sıva: mala izleri, lekeler ve yer yer dökülüp altındaki tuğlayı gösteren yamalar.
      const bare = plaster * smooth(0.7, 0.72, read(cloud, u * 2 + 0.13, v * 2 + 0.37));
      const br = Math.floor((v * S) / 13);
      const bx = u * S + (br % 2) * 16;
      const joint = Math.min((v * S) % 13, 13 - ((v * S) % 13)) < 1.6 || Math.min(bx % 32, 32 - (bx % 32)) < 1.6 ? 1 : 0;
      const t = glass ? 1 : 0.8 + big * 0.22 + (g - 0.5) * (plaster ? 0.2 : 0.34);
      soft[i] += glass ? 0 : (g - 0.5) * 0.09 + (plaster ? (big - 0.5) * 0.12 : 0) - bare * (0.1 + joint * 0.06);
      const mix = (a: number, b: number) => a * (1 - bare) + b * bare;
      rgb[k] = mix(ci[k], joint ? 150 : 158) * t;
      rgb[k + 1] = mix(ci[k + 1], joint ? 138 : 92) * t;
      rgb[k + 2] = mix(ci[k + 2], joint ? 120 : 72) * t;
    }
  }
  return surface(S, S, rgb, soft, 5, 0.85, 9);
}

/** Kaya: katman çizgileri, çatlaklar ve liken lekeleri; rengi malzemeninkiyle çarpılır, açıklığı kabartıdır. */
function rock(): Painted {
  const S = 512;
  const rng = mulberry32(21);
  const { cloud, grain } = noiseFields();
  const crack = tileNoise(rng, 7);
  const crack2 = tileNoise(rng, 17);
  const map = new Uint8ClampedArray(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const n = read(cloud, u, v);
      const wob = (n - 0.5) * 0.12;
      const line = Math.max(0, 1 - Math.abs(crack(u + wob, v + wob) - 0.5) * 26) * 0.5 + Math.max(0, 1 - Math.abs(crack2(u + wob, v) - 0.5) * 18) * 0.22;
      const lichen = smooth(0.6, 0.68, read(cloud, u * 2 + 0.3, v * 2)) * 0.2;
      const t = 0.7 + n * 0.36 + (read(grain, u, v) - 0.5) * 0.42 - line * 0.5;
      const k = (y * S + x) * 4;
      map[k] = 255 * t * (1 + lichen * 0.1);
      map[k + 1] = 255 * t * (1 + lichen * 0.35);
      map[k + 2] = 255 * t * (1 - lichen * 0.6);
      map[k + 3] = 255;
    }
  }
  return { w: S, h: S, map };
}

// ---------------------------------------------------------------- efektler
/** Efekt dokuları: ışıklandırılabilsin diye biçimin yüzey yönü (R,G), iç ayrıntısı (B) ve saydamlığı (A) saklanır. */
function noise2(seed: number) {
  const h = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    let fx = x - ix;
    let fy = y - iy;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    return (h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx) * (1 - fy) + (h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx) * fy;
  };
}

function fbm(seed: number, oct: number) {
  const n = noise2(seed);
  return (x: number, y: number) => {
    let v = 0;
    let a = 0.5;
    let s = 0;
    for (let i = 0; i < oct; i++) {
      v += n(x, y) * a;
      s += a;
      x = x * 2.03 + 11.3;
      y = y * 2.03 + 4.7;
      a *= 0.5;
    }
    return v / s;
  };
}

const step = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Bir hücreyi yükseklik alanından doldurur: yüzey yönü yükseklik farkından gelir. */
function cell(out: Uint8ClampedArray, W: number, ox: number, oy: number, S: number, height: (u: number, v: number) => number, alpha: (u: number, v: number, h: number) => number, detail: (u: number, v: number) => number, bump: number) {
  // Yükseklik bir kez örneklenir; yön komşu örneklerin farkıdır.
  const N = S + 2;
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) H[y * N + x] = height((x - 0.5) / S, (y - 0.5) / S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S;
      const v = (y + 0.5) / S;
      const q = (y + 1) * N + x + 1;
      const nx = (H[q - 1] - H[q + 1]) * 1.5 * bump;
      const ny = (H[q - N] - H[q + N]) * 1.5 * bump;
      const k = 1 / Math.hypot(nx, ny, 1);
      const edge = Math.min(u, v, 1 - u, 1 - v);
      const i = ((oy + y) * W + ox + x) * 4;
      out[i] = (nx * k * 0.5 + 0.5) * 255;
      out[i + 1] = (ny * k * 0.5 + 0.5) * 255;
      out[i + 2] = Math.min(1, Math.max(0, detail(u, v))) * 255;
      out[i + 3] = Math.min(1, Math.max(0, alpha(u, v, H[q]) * step(0, 0.03, edge))) * 255;
    }
  }
}

/** 4×2 hücre: dört duman öbeği, kan damlası, taş parçası, yaprak, alev. */
function sprites(): Painted {
  const S = 192;
  const W = S * 4;
  const out = new Uint8ClampedArray(W * S * 2 * 4);
  const rng = mulberry32(77);
  for (let k = 0; k < 4; k++) {
    // Karnabahar gibi kabaran duman: üst üste binen küreler, kenarı gürültüyle yenmiş.
    const balls = Array.from({ length: 16 }, () => {
      const a = rng() * 6.28;
      const r = Math.sqrt(rng()) * 0.24;
      return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.1 + rng() * 0.13];
    });
    const warp = fbm(k + 1, 4);
    const fine = fbm(k + 20, 5);
    const h = (u: number, v: number) => {
      const wu = u + (warp(u * 5, v * 5) - 0.5) * 0.12;
      const wv = v + (warp(u * 5 + 9, v * 5 + 3) - 0.5) * 0.12;
      let m = 0;
      for (const [x, y, r] of balls) {
        const d = 1 - ((wu - x) ** 2 + (wv - y) ** 2) / (r * r);
        if (d > 0) m = Math.max(m, Math.sqrt(d) * r * 2.4 + 0.12);
      }
      return m + (fine(u * 9, v * 9) - 0.5) * 0.1 * Math.min(1, m * 4);
    };
    cell(out, W, k * S, 0, S, h, (u, v, m) => step(0.06, 0.5, m) * (0.7 + 0.45 * fine(u * 6, v * 6)) * step(0.5, 0.36, Math.hypot(u - 0.5, v - 0.5)), (u, v) => fine(u * 7, v * 7), 7);
  }
  // Kan damlası: parlak, hafif düzensiz bir küre.
  const wob = noise2(5);
  const drop = (u: number, v: number) => {
    const d = Math.hypot(u - 0.5, v - 0.5) / (0.36 + wob(u * 4, v * 4) * 0.08);
    return Math.sqrt(Math.max(0, 1 - d * d)) * 0.36;
  };
  cell(out, W, 0, S, S, drop, (_u, _v, m) => step(0, 0.08, m), () => 0.5, 14);
  // Taş parçası: kırık düzlemlerle kesilmiş.
  const planes = Array.from({ length: 7 }, (_, i) => [Math.cos(i * 0.9 + rng() * 0.5), Math.sin(i * 0.9 + rng() * 0.5), 0.27 + rng() * 0.1]);
  const grain = fbm(8, 4);
  const stone = (u: number, v: number) => {
    let m = 0.24;
    for (const [x, y, d] of planes) m = Math.min(m, (d - ((u - 0.5) * x + (v - 0.5) * y)) * 1.2);
    return m + (grain(u * 12, v * 12) - 0.5) * 0.03;
  };
  cell(out, W, S, S, S, stone, (_u, _v, m) => step(0.005, 0.02, m), (u, v) => grain(u * 10, v * 10), 11);
  // Yaprak
  const leafH = (u: number, v: number) => {
    const w = 0.24 * Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.06) / 0.88))) ** 0.8;
    return (w - Math.abs(v - 0.5)) * 0.8 - Math.exp(-(((v - 0.5) / 0.012) ** 2)) * 0.03;
  };
  cell(out, W, S * 2, S, S, leafH, (_u, _v, m) => step(0, 0.02, m + 0.02), (u, v) => 0.4 + leafH(u, v), 5);
  // Alev: yukarı doğru sivrilen diller.
  const lick = fbm(31, 5);
  const flame = (u: number, v: number) => {
    const x = (u - 0.5) * 2 + (lick(u * 4, v * 3) - 0.5) * 0.7;
    const y = (v - 0.46) * 2 + (lick(u * 4 + 5, v * 4 + 2) - 0.5) * 0.7;
    return Math.max(0, 1 - Math.hypot(x, y) * 1.25) + (lick(u * 8, v * 8) - 0.5) * 0.35;
  };
  cell(out, W, S * 3, S, S, flame, (u, v, m) => step(0.03, 0.4, m) * step(0.5, 0.34, Math.hypot(u - 0.5, v - 0.5)), (u, v) => flame(u, v), 3);
  return { w: W, h: S * 2, map: out };
}

/** Zemin izleri, 4 hücre: iki kan sıçraması, yanık izi, çatlak. B: iç ton, A: saydamlık. */
function decals(): Painted {
  const S = 256;
  const W = S * 4;
  const out = new Uint8ClampedArray(W * S * 4);
  const rng = mulberry32(313);
  for (let k = 0; k < 2; k++) {
    const n = fbm(k + 40, 4);
    const drops = Array.from({ length: 34 }, () => {
      const a = rng() * 6.28;
      const r = 0.14 + rng() * 0.3;
      return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, (0.008 + rng() * 0.03) * (1.1 - r), Math.cos(a), Math.sin(a)];
    });
    const h = (u: number, v: number) => {
      const a = Math.atan2(v - 0.5, u - 0.5);
      // Orta birikinti ve dışa uzanan ince kollar.
      const ray = 0.12 + 0.07 * Math.abs(Math.sin(a * 5 + k * 2)) ** 6 * 2 + n(Math.cos(a) * 3 + 5, Math.sin(a) * 3 + 5) * 0.13;
      let m = (ray - Math.hypot(u - 0.5, v - 0.5)) * 6;
      for (const [x, y, r, co, si] of drops) {
        const dx = (u - x) * co + (v - y) * si;
        const dy = (v - y) * co - (u - x) * si;
        m = Math.max(m, 1 - Math.hypot(dx * 0.55, dy) / r);
      }
      return Math.min(0.35, Math.max(0, m));
    };
    cell(out, W, k * S, 0, S, h, (_u, _v, m) => step(0, 0.14, m) * 0.92, (u, v) => 0.35 + n(u * 8, v * 8) * 0.6, 4);
  }
  const s = fbm(51, 5);
  cell(
    out, W, S * 2, 0, S,
    (u, v) => s(u * 9, v * 9) * 0.1,
    (u, v) => {
      const a = Math.atan2(v - 0.5, u - 0.5);
      const d = Math.hypot(u - 0.5, v - 0.5) * 2;
      const ray = s(Math.cos(a) * 5 + 9, Math.sin(a) * 5 + 9);
      return step(0.55 + ray * 0.5, 0.1, d) * (0.55 + s(u * 7, v * 7) * 0.6);
    },
    (u, v) => step(0, 0.6, Math.hypot(u - 0.5, v - 0.5) * 2) * 0.5 + s(u * 14, v * 14) * 0.3,
    4,
  );
  // Çatlak: merkezden dallanan kırıklar.
  const segs: [number, number, number, number, number][] = [];
  const grow = (x: number, y: number, a: number, w: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const l = 0.045 + rng() * 0.03;
      const nx = x + Math.cos(a) * l;
      const ny = y + Math.sin(a) * l;
      segs.push([x, y, nx, ny, w * (1 - (i / n) * 0.75)]);
      if (rng() < 0.32 && w > 0.004) grow(nx, ny, a + (rng() < 0.5 ? 0.8 : -0.8), w * 0.55, Math.floor(n * 0.45));
      x = nx;
      y = ny;
      a += (rng() - 0.5) * 0.8;
    }
  };
  for (let i = 0; i < 9; i++) grow(0.5, 0.5, (i / 9) * 6.28 + rng() * 0.4, 0.011, 8);
  const crack = (u: number, v: number) => {
    let m = 0;
    for (const [ax, ay, bx, by, w] of segs) {
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.min(1, Math.max(0, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
      m = Math.max(m, 1 - Math.hypot(u - ax - dx * t, v - ay - dy * t) / w);
      if (m >= 1) break;
    }
    return m;
  };
  const cr = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) cr[y * S + x] = crack((x + 0.5) / S, (y + 0.5) / S);
  const at = (u: number, v: number) => cr[Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)))];
  cell(out, W, S * 3, 0, S, (u, v) => -Math.max(0, at(u, v)) * 0.05, (u, v) => {
    const pit = step(0.16, 0.02, Math.hypot(u - 0.5, v - 0.5)) * (0.4 + s(u * 9, v * 9) * 0.5);
    return Math.max(step(0, 0.6, at(u, v)) * 0.95, pit);
  }, (u, v) => 0.25 + s(u * 9, v * 9) * 0.25, 5);
  return { w: W, h: S, map: out };
}

export const PAINT = { grass, dirt, skin, muscle, stone, cobble, roof, plank, facade, rock, sprites, decals };
export type PaintId = keyof typeof PAINT;
