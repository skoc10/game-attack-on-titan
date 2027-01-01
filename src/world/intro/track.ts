import * as THREE from 'three';

/** Koşu yolunun bir noktası: yer ve gidiş yönü. */
export interface Frame {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/** Kaçış yolu: `s` metrede bir nokta verir; başın gerisine ve sonun ötesine de uzanır. */
export interface Track {
  len: number;
  at(s: number, out: Frame): Frame;
}

export const frame = (): Frame => ({ x: 0, y: 0, z: 0, yaw: 0 });

/** Yolun noktasından `side` m sağa, `up` m yukarı, `ahead` m ileri. Sağ yön: (−cos, sin). */
export function offset(f: Frame, side: number, up: number, ahead: number, out: THREE.Vector3) {
  const s = Math.sin(f.yaw);
  const c = Math.cos(f.yaw);
  return out.set(f.x - c * side + s * ahead, f.y + up, f.z + s * side + c * ahead);
}

/** Arazide düz giden, hafifçe kıvrılan yol: (x, z)'de biter ve `yaw` yönünde koşulur. */
export function fieldTrack(x: number, z: number, yaw: number, len: number, height: (x: number, z: number) => number, sway = 1.6): Track {
  const s0 = Math.sin(yaw);
  const c0 = Math.cos(yaw);
  return {
    len,
    at(s, out) {
      const d = s - len;
      // Sonda sapma sıfırdır: koşu tam savunulan yerde biter.
      const w = Math.sin(d * 0.045) * sway;
      const dw = Math.cos(d * 0.045) * 0.045 * sway;
      out.x = x + s0 * d - c0 * w;
      out.z = z + c0 * d + s0 * w;
      out.y = height(out.x, out.z);
      out.yaw = yaw - Math.atan(dw);
      return out;
    },
  };
}

/** Surun tepesinde koşulan yay: `end` açısında biter; `dir` 1 açı artarak, −1 azalarak. */
export function wallTrack(r: number, end: number, y: number, dir: 1 | -1, len: number): Track {
  return {
    len,
    at(s, out) {
      const a = end + (dir * (s - len)) / r;
      out.x = Math.sin(a) * r;
      out.z = Math.cos(a) * r;
      out.y = y;
      out.yaw = a + (dir * Math.PI) / 2;
      return out;
    },
  };
}

/** Önceden çizilmiş noktalardan geçen yol (tünel). `s0`: ilk noktanın metresi, `ds`: noktaların arası. */
export function sampledTrack(pts: Frame[], s0: number, ds: number, len: number): Track {
  return {
    len,
    at(s, out) {
      const k = Math.max(0, Math.min(pts.length - 1.001, (s - s0) / ds));
      const i = Math.floor(k);
      const u = k - i;
      const a = pts[i];
      const b = pts[i + 1];
      out.x = a.x + (b.x - a.x) * u;
      out.y = a.y + (b.y - a.y) * u;
      out.z = a.z + (b.z - a.z) * u;
      out.yaw = a.yaw + (b.yaw - a.yaw) * u;
      return out;
    },
  };
}

/**
 * Engelsiz bir koşu yönü arar: (x, z)'de biten `len` metrelik yolun gerisini döner. `cost` bir noktanın
 * ne kadar kapalı olduğunu söyler. Engel sayısı eşitse `prefer` yönüne en yakını seçilir.
 */
export function clearHeading(x: number, z: number, len: number, prefer: number, cost: (x: number, z: number) => number) {
  let best = prefer;
  let bc = Infinity;
  for (let k = 0; k < 72; k++) {
    const yaw = prefer + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 36);
    let c = (k / 72) * 0.9;
    for (let d = 4; d < len + 12 && c < bc; d += 3) {
      for (const side of [-3.4, 0, 3.4]) c += cost(x - Math.sin(yaw) * d - Math.cos(yaw) * side, z - Math.cos(yaw) * d + Math.sin(yaw) * side);
    }
    // Kovalayanlar başın gerisinden gelir: orası da olabildiğince açık olsun.
    for (let d = len + 14; d < len + 64 && c < bc; d += 5) c += 0.3 * cost(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d);
    if (c < bc) {
      bc = c;
      best = yaw;
    }
  }
  return { yaw: best, cost: bc };
}
