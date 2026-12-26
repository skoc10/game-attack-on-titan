import * as THREE from 'three';
import { later } from './jobs';
import type { Painted, PaintId } from './paint';

export { canvas } from './paint';

export function finish(c: HTMLCanvasElement, repeatX = 1, repeatY = 1) {
  return tiled(new THREE.CanvasTexture(c), repeatX, repeatY, true);
}

function tiled<T extends THREE.Texture>(t: T, rx: number, ry: number, color: boolean) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Çizim bitene dek görünen düz renk: dokunun ortalaması (efektler saydam başlar). */
const FLAT: Record<PaintId, [number, number, number, number]> = {
  grass: [172, 181, 127, 255],
  dirt: [131, 110, 79, 255],
  skin: [241, 236, 234, 255],
  muscle: [226, 186, 182, 255],
  stone: [134, 129, 114, 255],
  cobble: [119, 112, 96, 255],
  roof: [162, 95, 66, 255],
  plank: [178, 171, 160, 255],
  facade: [155, 144, 129, 255],
  rock: [218, 220, 211, 255],
  sprites: [128, 128, 0, 0],
  decals: [128, 128, 0, 0],
};
/** Renk değil veri taşıyan dokular; görünen dünyadan sonra çizilirler. */
const DATA: PaintId[] = ['sprites', 'decals'];

type Kind = 'map' | 'normal';
interface Sheet {
  map: THREE.Source<unknown>;
  normal: THREE.Source<unknown>;
  /** Çizim bitince yenilenecek dokular (bitince null). */
  wait: [THREE.Texture, Kind][] | null;
}
const sheets = new Map<PaintId, Sheet>();

function source(id: PaintId, data: Uint8ClampedArray, w: number, h: number): THREE.Source<unknown> {
  // Efekt dokularında renk değil veri vardır: tarayıcı saydam piksellere dokunmasın diye ham dizi olarak yüklenir.
  if (DATA.includes(id)) return new THREE.Source({ data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: w, height: h });
  return new THREE.Source(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, w, h));
}

function sheet(id: PaintId) {
  let s = sheets.get(id);
  if (s) return s;
  const made: Sheet = { map: source(id, new Uint8ClampedArray(FLAT[id]), 1, 1), normal: source(id, new Uint8ClampedArray([128, 128, 255, 255]), 1, 1), wait: [] };
  sheets.set(id, (s = made));
  later(
    { paint: id },
    (p: Painted) => {
      made.map = source(id, p.map, p.w, p.h);
      if (p.normal) made.normal = source(id, p.normal, p.w, p.h);
      for (const [t, kind] of made.wait ?? []) {
        // Boyut değiştiği için ekran kartındaki eski kopya bırakılır.
        t.dispose();
        t.source = made[kind] as typeof t.source;
        t.needsUpdate = true;
      }
      made.wait = null;
    },
    // Dünya dokuları en öndedir; efektler gövdelerle aynı sırayı bekler.
    DATA.includes(id) ? 1 : 0,
  );
  return s;
}

function attach<T extends THREE.Texture>(t: T, id: PaintId, kind: Kind) {
  const s = sheet(id);
  t.source = s[kind] as typeof t.source;
  t.needsUpdate = true;
  s.wait?.push([t, kind]);
  return t;
}

/** Arka planda çizilen döşenen doku: hemen düz renkle döner, çizim bitince kendiliğinden dolar. Görüntü paylaşılır. */
export const painted = (id: PaintId, kind: Kind = 'map', rx = 1, ry = 1) => attach(tiled(new THREE.Texture(), rx, ry, kind === 'map'), id, kind);

export const grassTexture = () => painted('grass');
export const dirtTexture = () => painted('dirt');

let skinTex: THREE.Texture | null = null;
/** Deri dokusu (tek, paylaşılan): malzeme rengiyle çarpılır; kabartma haritası olarak da kullanılır. */
export const skinTexture = () => (skinTex ??= painted('skin'));
let muscleTex: THREE.Texture | null = null;
/** Çıplak kas dokusu (tek, paylaşılan). */
export const muscleTexture = () => (muscleTex ??= painted('muscle'));

function atlas(id: 'sprites' | 'decals') {
  const t = new THREE.DataTexture(null, 1, 1, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return attach(t, id, 'map');
}
let sprites: THREE.DataTexture | null = null;
/** 4×2 hücre: dört duman öbeği, kan damlası, taş parçası, yaprak, alev. */
export const spriteAtlas = () => (sprites ??= atlas('sprites'));
let decals: THREE.DataTexture | null = null;
/** Zemin izleri, 4 hücre: iki kan sıçraması, yanık izi, çatlak. B: iç ton, A: saydamlık. */
export const decalAtlas = () => (decals ??= atlas('decals'));
