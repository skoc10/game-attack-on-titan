import * as THREE from 'three';
import { whenSculpted } from '../core/sdf';
import { JOINT } from './anatomy';

/** Kürkün kat sayısı: gövde yüzeyi bu kadar kez, her seferinde biraz daha dışarıdan çizilir. */
const LAYERS = 11;
const cache = new Map<string, THREE.BufferGeometry>();
const step = (a: number, b: number, x: number) => {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Gövdede kürkün uzunluğu (0..1): sırt, omuz ve kollarda gür; göğsün ve karnın önünde seyrek. */
export function bodyFur(x: number, y: number, z: number, joint: (j: number) => number) {
  const front = step(-0.02, 0.05, z) * (1 - step(0.7, 0.79, y)) * (1 - step(0.09, 0.15, Math.abs(x)));
  const arms = joint(JOINT.armL) + joint(JOINT.armR);
  const fores = joint(JOINT.foreL) + joint(JOINT.foreR);
  const legs = joint(JOINT.legL) + joint(JOINT.legR);
  const shins = joint(JOINT.shinL) + joint(JOINT.shinR);
  const trunk = Math.max(0, 1 - arms - fores - legs - shins);
  return trunk * (0.75 + 0.25 * step(0.6, 0.8, y)) * (1 - front * 0.82) + arms * 0.95 + fores * 0.8 + legs * 0.5 + shins * 0.55;
}

/** Başta kürk: tepe, ense, yanaklar ve çeneden sarkan sakal; yüzün önü çıplak. */
export function headFur(x: number, y: number, z: number, joint: (j: number) => number) {
  const beard = joint(1) * (1 - step(0.012, 0.03, y)) * 1.15;
  const face = step(0.012, 0.034, z) * step(-0.05, 0.03, y) * (1 - step(0.112, 0.13, y)) * (1 - step(0.05, 0.066, Math.abs(x)));
  return Math.max(beard, 0.8 * (1 - face));
}

/** Yüzeyin üst üste binen katlarını tek geometride toplar; `aFur` = (kat yüksekliği, uzunluk). Çıplak yerler atılır. */
function shells(geo: THREE.BufferGeometry, mask: typeof bodyFur) {
  const key = geo.uuid + mask.name;
  const hit = cache.get(key);
  if (hit) return hit;
  const P = geo.attributes.position;
  const si = geo.attributes.skinIndex;
  const sw = geo.attributes.skinWeight;
  const len = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    len[i] = mask(P.getX(i), P.getY(i), P.getZ(i), (j) => {
      let w = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === j) w += sw.getComponent(i, k);
      return w;
    });
  }
  const src = geo.index!;
  const tri: number[] = [];
  for (let t = 0; t < src.count; t += 3) {
    const [a, b, c] = [src.getX(t), src.getX(t + 1), src.getX(t + 2)];
    if (len[a] + len[b] + len[c] > 0.12) tri.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  const n = P.count;
  for (const name of ['position', 'normal', 'skinIndex', 'skinWeight']) {
    const a = geo.attributes[name] as THREE.BufferAttribute;
    const arr = new (a.array.constructor as Float32ArrayConstructor)(a.array.length * LAYERS);
    for (let l = 0; l < LAYERS; l++) arr.set(a.array as Float32Array, l * a.array.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  const fur = new Float32Array(n * LAYERS * 2);
  const idx = new Uint32Array(tri.length * LAYERS);
  for (let l = 0; l < LAYERS; l++) {
    for (let i = 0; i < n; i++) {
      fur[(l * n + i) * 2] = l / (LAYERS - 1);
      fur[(l * n + i) * 2 + 1] = len[i];
    }
    for (let t = 0; t < tri.length; t++) idx[l * tri.length + t] = tri[t] + l * n;
  }
  out.setAttribute('aFur', new THREE.BufferAttribute(fur, 2));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  cache.set(key, out);
  return out;
}

/** Kürk malzemesi: her katta yalnızca o yüksekliğe ulaşan teller çizilir; dipler koyu, uçlar açık. */
export function furMaterial(color: number, tip: number, length: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, envMapIntensity: 0.5 });
  m.onBeforeCompile = (s) => {
    s.uniforms.fTip = { value: new THREE.Color(tip) };
    s.uniforms.fLen = { value: length };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFur;\nuniform float fLen;\nvarying vec3 vRest;\nvarying vec2 vFur;')
      .replace('#include <begin_vertex>', `vRest = position; vFur = aFur;
        // Teller yüzeyden dışarı çıkar, ağırlıkla aşağı kıvrılır.
        vec3 transformed = position + ( normal * aFur.x + vec3( 0.0, -0.85, 0.0 ) * aFur.x * aFur.x ) * fLen * aFur.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec3 fTip; varying vec3 vRest; varying vec2 vFur;
        float fh( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
        float fn( vec3 p ) {
          vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mix( fh( i ), fh( i + vec3( 1, 0, 0 ) ), f.x ), mix( fh( i + vec3( 0, 1, 0 ) ), fh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
            mix( mix( fh( i + vec3( 0, 0, 1 ) ), fh( i + vec3( 1, 0, 1 ) ), f.x ), mix( fh( i + vec3( 0, 1, 1 ) ), fh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
        }`)
      .replace('#include <map_fragment>', `{
          float h = vFur.x;
          // Tellerin yeri düzensizdir: ızgara hem bükülür hem de her telin kökü hücresinde kayar.
          vec3 q = vRest * 200.0 + 5.0 * vec3( fn( vRest * 34.0 ), fn( vRest * 34.0 + 9.0 ), fn( vRest * 34.0 + 21.0 ) );
          vec3 cell = floor( q );
          float r = fh( cell );
          vec3 root = 0.5 + 0.44 * ( vec3( fh( cell + 3.1 ), fh( cell + 7.7 ), fh( cell + 11.3 ) ) - 0.5 );
          // Teller öbek öbek uzar; aynı öbektekiler aynı boydadır.
          float clump = 0.4 + 0.75 * fn( vRest * vec3( 46.0, 26.0, 46.0 ) );
          float top = clump * ( 0.6 + 0.4 * r );
          float wide = min( 1.0, length( fwidth( q ) ) * 0.45 );
          float d = length( fract( q ) - root ) * ( 1.0 - 0.75 * wide );
          if ( h > 0.01 && ( vFur.y < 0.06 || h > top || d > 0.78 * ( 1.0 - h / top ) + 0.1 ) ) discard;
          r = mix( r, 0.5, wide );
          float k = h / max( top, 0.05 );
          diffuseColor.rgb = mix( diffuseColor.rgb, fTip, smoothstep( 0.25, 1.0, k ) * ( 0.45 + 0.55 * r ) ) * ( 0.32 + 0.8 * k ) * ( 0.8 + 0.4 * clump );
        }`);
  };
  m.customProgramCacheKey = () => 'fur';
  return m;
}

/** `skin`in üstüne kürk giydirir; aynı iskeletle birlikte hareket eder. */
export function growFur(skin: THREE.SkinnedMesh, mask: typeof bodyFur, mat: THREE.Material) {
  const m = new THREE.SkinnedMesh(new THREE.BufferGeometry(), mat);
  whenSculpted(skin.geometry, () => (m.geometry = shells(skin.geometry, mask)));
  m.bind(skin.skeleton, skin.bindMatrix);
  m.boundingSphere = skin.boundingSphere;
  m.receiveShadow = true;
  m.raycast = () => {};
  skin.parent!.add(m);
  return m;
}
