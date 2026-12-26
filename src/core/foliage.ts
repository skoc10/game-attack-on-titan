import * as THREE from 'three';
import { mulberry32, type Rng } from './rng';
import { SUN_DIR } from './atmosphere';
import { windUniforms } from './wind';

/**
 * Bitki dokuları ve malzemesi. Yapraklar saydam kartlara çizilir; her şey kodla üretilir, harici görsel yoktur.
 * Tek atlas kullanılır: solda ağaç kabuğu (dikeyde döşenir), sağda iki iğne yapraklı dal ve iki yaprak kümesi.
 */
export const ATLAS = {
  bark: { u0: 0.004, u1: 0.246 },
  pine: [
    { u0: 0.255, u1: 0.62, v0: 0.505, v1: 0.995 },
    { u0: 0.255, u1: 0.62, v0: 0.005, v1: 0.495 },
  ],
  leaf: [
    { u0: 0.63, u1: 0.995, v0: 0.505, v1: 0.995 },
    { u0: 0.63, u1: 0.995, v0: 0.005, v1: 0.495 },
  ],
} as const;

/** Tuvali, saydam pikselleri `fill` rengine boyanmış bir dokuya çevirir (küçülen görüntüde koyu kenar oluşmaz). */
function cutout(c: HTMLCanvasElement, fill: [number, number, number]) {
  const { width: w, height: h } = c;
  const src = c.getContext('2d')!.getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 4;
      const d = ((h - 1 - y) * w + x) * 4;
      const a = src[s + 3] / 255;
      out[d] = src[s] * a + fill[0] * (1 - a);
      out[d + 1] = src[s + 1] * a + fill[1] * (1 - a);
      out[d + 2] = src[s + 2] * a + fill[2] * (1 - a);
      out[d + 3] = src[s + 3];
    }
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function drawBark(g: CanvasRenderingContext2D, rng: Rng, W: number, H: number) {
  g.fillStyle = '#8f7c6b';
  g.fillRect(0, 0, W, H);
  // Kabuk levhaları: boyuna uzun, aralarında koyu çatlaklar; döşenmesi için iki eksende sarılır.
  for (let i = 0; i < 340; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const w = 10 + rng() * 20;
    const h = 40 + rng() * 120;
    const v = 105 + rng() * 75;
    for (const ox of [-W, 0, W]) {
      for (const oy of [-H, 0, H]) {
        if (x + ox > W + 30 || x + ox < -30) continue;
        g.save();
        g.beginPath();
        g.rect(0, 0, W, H);
        g.clip();
        g.translate(x + ox, y + oy);
        g.beginPath();
        g.moveTo(0, -h / 2);
        g.quadraticCurveTo(w * 0.7, -h * 0.2, w * 0.45, h * 0.1);
        g.quadraticCurveTo(w * 0.3, h * 0.4, 0, h / 2);
        g.quadraticCurveTo(-w * 0.6, h * 0.15, -w * 0.4, -h * 0.1);
        g.quadraticCurveTo(-w * 0.3, -h * 0.4, 0, -h / 2);
        g.fillStyle = `rgba(${v},${v * 0.9},${v * 0.79},0.75)`;
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = 'rgba(38,26,18,0.55)';
        g.stroke();
        g.restore();
      }
    }
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(${96 + rng() * 40},${118 + rng() * 40},${70 + rng() * 20},${0.1 + rng() * 0.2})`;
    g.beginPath();
    g.ellipse(rng() * W, rng() * H, 4 + rng() * 14, 4 + rng() * 22, rng() * 3, 0, 7);
    g.save();
    g.clip();
    g.fillRect(0, 0, W, H);
    g.restore();
  }
}

/** Yatay bir çam dalı: soldan (gövde) sağa uzanır; yan sürgünler ve iğneler. */
function drawPine(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, W: number, H: number) {
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  const cy = y0 + H / 2;
  const needles = (ax: number, ay: number, bx: number, by: number, len: number) => {
    const L = Math.hypot(bx - ax, by - ay);
    const a = Math.atan2(by - ay, bx - ax);
    const n = Math.floor(L / 1.7);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const px = ax + (bx - ax) * t;
      const py = ay + (by - ay) * t;
      const l = len * (1 - t * 0.55) * (0.7 + rng() * 0.5);
      for (const s of [-1, 1]) {
        const na = a + s * (0.55 + rng() * 0.5);
        const v = rng();
        g.strokeStyle = `rgb(${84 + v * 74},${112 + v * 74},${66 + v * 48})`;
        g.lineWidth = 1.5 + rng() * 1.1;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(na) * l, py + Math.sin(na) * l);
        g.stroke();
      }
    }
  };
  const twig = (ax: number, ay: number, bx: number, by: number, w: number) => {
    g.strokeStyle = '#6a5340';
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  };
  const tip = x0 + W * 0.97;
  // Yan sürgünler gövdeye yakın uzun, uca doğru kısa: dal bir mızrak ucu gibi daralır.
  for (let i = 0; i < 13; i++) {
    const t = 0.05 + (i / 13) * 0.86;
    const px = x0 + W * t;
    for (const s of [-1, 1]) {
      const l = H * 0.46 * (1 - t * 0.78) * (0.78 + rng() * 0.3);
      const a = s * (0.72 + rng() * 0.25);
      const bx = px + Math.cos(a) * l;
      const by = cy + Math.sin(a) * l;
      twig(px, cy, bx, by, 2.4);
      needles(px, cy, bx, by, 20);
    }
  }
  twig(x0, cy, tip, cy, 5);
  needles(x0 + W * 0.1, cy, tip, cy, 24);
  g.restore();
}

/** Yaprak kümesi: ortadan dışa yayılan ince dallar ve üstlerinde damarlı yapraklar. */
function drawLeaves(g: CanvasRenderingContext2D, rng: Rng, x0: number, y0: number, W: number, H: number) {
  g.save();
  g.beginPath();
  g.rect(x0, y0, W, H);
  g.clip();
  const cx = x0 + W / 2;
  const cy = y0 + H / 2;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 6.28 + rng() * 0.4;
    const l = W * (0.26 + rng() * 0.16);
    g.strokeStyle = '#5b4836';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.quadraticCurveTo(cx + Math.cos(a) * l * 0.5 + (rng() - 0.5) * 20, cy + Math.sin(a) * l * 0.5 + (rng() - 0.5) * 20, cx + Math.cos(a) * l, cy + Math.sin(a) * l);
    g.stroke();
  }
  const N = 270;
  for (let i = 0; i < N; i++) {
    // Dıştaki yapraklar önce çizilir; ortadakiler üste gelir ve daha açıktır.
    const depth = 1 - i / N;
    const a = rng() * 6.28;
    const wob = 0.8 + 0.2 * Math.sin(a * 5 + x0) + 0.08 * Math.sin(a * 11);
    const r = W * 0.45 * Math.sqrt(depth * 0.92 + rng() * 0.08) * wob;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    const len = 13 + rng() * 11;
    const dir = a + (rng() - 0.5) * 1.8;
    const v = 0.35 + (1 - depth) * 0.35 + rng() * 0.3;
    g.save();
    g.translate(px, py);
    g.rotate(dir);
    g.beginPath();
    g.moveTo(-len, 0);
    g.quadraticCurveTo(-len * 0.1, -len * 0.62, len, 0);
    g.quadraticCurveTo(-len * 0.1, len * 0.62, -len, 0);
    g.fillStyle = `rgb(${92 + v * 106},${132 + v * 92},${56 + v * 52})`;
    g.fill();
    g.strokeStyle = 'rgba(40,62,24,0.4)';
    g.lineWidth = 1.2;
    g.stroke();
    g.strokeStyle = 'rgba(235,245,190,0.35)';
    g.beginPath();
    g.moveTo(-len * 0.8, 0);
    g.lineTo(len * 0.8, 0);
    g.stroke();
    g.restore();
  }
  g.restore();
}

let atlas: THREE.DataTexture | null = null;
export function treeAtlas() {
  if (atlas) return atlas;
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const rng = mulberry32(5150);
  drawBark(g, rng, 252, S);
  drawPine(g, rng, 258, 4, 380, 504);
  drawPine(g, rng, 258, 516, 380, 504);
  drawLeaves(g, rng, 644, 4, 376, 504);
  drawLeaves(g, rng, 644, 516, 376, 504);
  atlas = cutout(c, [104, 138, 74]);
  return atlas;
}

/** Ot atlası: yan yana dört öbek (kısa çayır, uzun başaklı ot, çiçekli ot, geniş yapraklı ot). */
export const TUFTS = 4;
let tufts: THREE.DataTexture | null = null;
export function tuftAtlas() {
  if (tufts) return tufts;
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S * TUFTS;
  c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const rng = mulberry32(1818);
  const blade = (ox: number, x: number, h: number, w: number, lean: number, v: number, dry: number) => {
    const grad = g.createLinearGradient(0, S, 0, S - h);
    const r = 96 + v * 70 + dry * 60;
    const gr = 128 + v * 74 + dry * 14;
    const b = 48 + v * 34 + dry * 24;
    grad.addColorStop(0, `rgb(${r * 0.62},${gr * 0.64},${b * 0.6})`);
    grad.addColorStop(1, `rgb(${r * 1.12},${gr * 1.1},${b * 1.1})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(ox + x - w, S);
    g.quadraticCurveTo(ox + x + lean * 0.25 - w * 0.6, S - h * 0.6, ox + x + lean, S - h);
    g.quadraticCurveTo(ox + x + lean * 0.4 + w * 0.7, S - h * 0.5, ox + x + w, S);
    g.fill();
  };
  for (let t = 0; t < TUFTS; t++) {
    const ox = t * S;
    g.save();
    g.beginPath();
    g.rect(ox + 3, 4, S - 6, S);
    g.clip();
    const n = t === 1 ? 26 : t === 3 ? 20 : 46;
    for (let i = 0; i < n; i++) {
      const x = 34 + rng() * (S - 68);
      const mid = 1 - Math.abs(x / S - 0.5) * 1.3;
      const h = (t === 1 ? 150 + rng() * 90 : t === 3 ? 80 + rng() * 70 : 80 + rng() * 120) * mid;
      const lean = (rng() - 0.5) * 70 + (x / S - 0.5) * 60;
      blade(ox, x, h, t === 3 ? 7 + rng() * 5 : 2.6 + rng() * 2.6, lean, rng(), t === 1 ? 0.25 + rng() * 0.4 : rng() * 0.2);
      if (t === 1) {
        // Başak
        g.fillStyle = `rgb(${150 + rng() * 40},${140 + rng() * 30},${84 + rng() * 20})`;
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.ellipse(ox + x + lean * (1 - k * 0.03) + (k % 2 ? 1.6 : -1.6), S - h + k * 5, 1.5, 4, 0.2, 0, 7);
          g.fill();
        }
      } else if (t === 2 && i % 7 === 0) {
        // Çiçek: beş taç yaprak ve sarı göbek.
        const fx = ox + x + lean;
        const fy = S - h;
        g.fillStyle = i % 2 === 0 ? '#f4f0e6' : '#e9c94e';
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * 6.28;
          g.beginPath();
          g.ellipse(fx + Math.cos(a) * 6, fy + Math.sin(a) * 6, 5, 3.4, a, 0, 7);
          g.fill();
        }
        g.fillStyle = '#d99a2e';
        g.beginPath();
        g.arc(fx, fy, 3.6, 0, 7);
        g.fill();
      }
    }
    g.restore();
  }
  tufts = cutout(c, [112, 142, 62]);
  tufts.wrapT = THREE.ClampToEdgeWrapping;
  return tufts;
}

/**
 * Yaprak ve ot malzemesinin ortak parlaması: kart normali yüzeyin hangi yanından bakıldığına göre dönmez,
 * güneşe karşı bakınca ışık yaprağın içinden sızar, uzakta küçülen yapraklar seyrelip kaybolmaz.
 */
export function leafShading(shader: { fragmentShader: string }, texels: number, glow: number) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\n\tvec3 normal = normalize( vNormal + vec3( 0.0, 0.0002, 0.0 ) );\n\tvec3 nonPerturbedNormal = normal;')
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
	{
		vec2 tdx = dFdx( vMapUv ) * ${texels.toFixed(1)};
		vec2 tdy = dFdy( vMapUv ) * ${texels.toFixed(1)};
		float mip = max( 0.0, 0.5 * log2( max( dot( tdx, tdx ), dot( tdy, tdy ) ) ) );
		diffuseColor.a = min( 1.0, diffuseColor.a * ( 1.0 + mip * 0.28 ) );
	}`,
    )
    .replace(
      '#include <opaque_fragment>',
      `{
		vec3 toEye = normalize( vViewPosition );
		vec3 sunV = normalize( ( viewMatrix * vec4( ${SUN_DIR.x.toFixed(4)}, ${SUN_DIR.y.toFixed(4)}, ${SUN_DIR.z.toFixed(4)}, 0.0 ) ).xyz );
		float through = pow( max( dot( - toEye, sunV ), 0.0 ), 3.0 );
		outgoingLight += diffuseColor.rgb * vec3( 1.0, 1.05, 0.5 ) * through * ${glow.toFixed(3)} * step( 0.26, vLeaf );
		// Yaprakların arasında dolaşan yumuşak ışık: gölgede kalan taç simsiyah olmaz.
		outgoingLight += diffuseColor.rgb * vec3( 0.07, 0.085, 0.06 );
	}
	#include <opaque_fragment>`,
    )
    .replace('#include <common>', '#include <common>\nvarying float vLeaf;');
}

/** Ağaç malzemesi: atlas dokusu, rüzgâr ve yaprak ışığı. Gövde aynı malzemeyi kullanır (atlasın sol şeridi). */
export function treeMaterial(windAmp: number, windMaxH: number) {
  const mat = new THREE.MeshLambertMaterial({ map: treeAtlas(), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide });
  mat.alphaToCoverage = true;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindGust = windUniforms.uWindGust;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf;\nuniform float uWindTime;\nuniform float uWindGust;')
      .replace(
        '#include <project_vertex>',
        `
        vLeaf = uv.x;
        vec4 wPos = vec4(transformed, 1.0);
        float wScale = 1.0;
        #ifdef USE_INSTANCING
          wPos = instanceMatrix * wPos;
          wScale = length(instanceMatrix[1].xyz);
        #endif
        wPos = modelMatrix * wPos;
        {
          float hgt = clamp(transformed.y, 0.0, 1.2);
          float ph = wPos.x * 0.045 + wPos.z * 0.037;
          float sway = sin(uWindTime * 1.25 + ph) * (0.55 + 0.45 * uWindGust) + sin(uWindTime * 2.9 + ph * 1.9) * 0.22 * uWindGust;
          float bend = hgt * hgt * min(wScale, ${windMaxH.toFixed(1)}) * ${windAmp.toFixed(4)} * (0.35 + uWindGust);
          wPos.x += (sway * 0.8 + 0.5 * uWindGust) * bend;
          wPos.z += sway * 0.45 * bend;
          // Yapraklar dalın sallanışına ek olarak kendi hızlı titreşimlerini yapar.
          float leaf = step(0.26, uv.x);
          float fl = sin(uWindTime * 5.3 + wPos.x * 1.7 + wPos.y * 1.3) + sin(uWindTime * 7.9 + wPos.z * 2.1);
          wPos.y += leaf * fl * 0.05 * (0.4 + uWindGust);
          wPos.x += leaf * fl * 0.035 * (0.4 + uWindGust);
        }
        vec4 mvPosition = viewMatrix * wPos;
        gl_Position = projectionMatrix * mvPosition;
        `,
      );
    leafShading(shader, 1024, 0.26);
  };
  mat.customProgramCacheKey = () => `tree-${windAmp}-${windMaxH}`;
  return mat;
}
