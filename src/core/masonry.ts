import * as THREE from 'three';
import { painted } from './textures';

/**
 * Yapı yüzeyleri: taş, sıva, kiremit, kaldırım, tahta ve kaya. Her biri bir renk ve bir kabartı (normal) dokusudur;
 * ikisi de aynı yükseklik haritasından çıkar, oyuklar kendiliğinden koyulaşır (çizimleri `paint.ts` içinde).
 */
export interface Surface {
  map: THREE.Texture;
  normal: THREE.Texture;
}

const surfaceOf = (id: 'stone' | 'cobble' | 'roof' | 'plank' | 'facade', rx: number, ry: number): Surface => ({ map: painted(id, 'map', rx, ry), normal: painted(id, 'normal', rx, ry) });

/** Kesme taş: bir karo 8 m, taş sıraları 1 m. */
export const stoneSurface = (rx = 1, ry = 1) => surfaceOf('stone', rx, ry);
export const cobbleSurface = (rx = 1, ry = 1) => surfaceOf('cobble', rx, ry);
export const roofSurface = (rx = 1, ry = 1) => surfaceOf('roof', rx, ry);
export const plankSurface = (rx = 1, ry = 1) => surfaceOf('plank', rx, ry);
/** Yarı ahşap cephe: bir karo 8 m × 6,4 m. */
export const facadeSurface = () => surfaceOf('facade', 0.5, 0.5);

let rockTex: THREE.Texture | null = null;
const rockTexture = () => (rockTex ??= painted('rock'));

const NOISE = `
  float mh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  float mn( vec2 p ) {
    vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( mh( i ), mh( i + vec2( 1, 0 ) ), f.x ), mix( mh( i + vec2( 0, 1 ) ), mh( i + 1.0 ), f.x ), f.y );
  }`;
const WORLD = `
  vec4 mw = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    mw = instanceMatrix * mw;
  #endif
  vMw = ( modelMatrix * mw ).xyz;`;

/**
 * Döşenen yüzeyi eskitir: geniş ton farkları karoların yinelenmesini gizler; dipte çamur, yukarıdan inen yağmur izleri.
 * `wash`: dokunun rengi bu oranda griye çekilir (yosunsuz kesme taş, arduvaz), `gain`: ardından parlaklık katı.
 * `mud`: çamurun yüksekliği (m), `streaks`: yağmur izlerinin koyuluğu. `tile` verilirse yükseklik dokunun v'sinden (bir birim = `tile` m), yoksa dünya yüksekliğinden ölçülür.
 */
export function weathered(m: THREE.MeshLambertMaterial, o: { mud?: number; tile?: number; streaks?: number; wash?: number; gain?: number } = {}) {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMw;').replace('#include <project_vertex>', `#include <project_vertex>${WORLD}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMw;${NOISE}`).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        ${o.wash ? `diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) ) ), ${o.wash.toFixed(2)} ) * ${(o.gain ?? 1).toFixed(2)};` : ''}
        vec2 side = vec2( vMw.x + vMw.z, vMw.y );
        float big = mn( vMw.xz * 0.045 + vMw.y * 0.05 ) * 0.6 + mn( vMw.xz * 0.21 + vMw.y * 0.17 ) * 0.4;
        diffuseColor.rgb *= 0.8 + big * 0.4;
        ${o.streaks ? `float st = mn( vec2( side.x * 0.55, side.y * 0.035 ) ) * 0.6 + mn( vec2( side.x * 1.7, side.y * 0.06 ) ) * 0.4;
        diffuseColor.rgb *= 1.0 - smoothstep( 0.5, 0.78, st ) * ${o.streaks.toFixed(2)};` : ''}
        ${o.mud ? `float up = ${o.tile ? `vMapUv.y * ${o.tile.toFixed(2)}` : 'vMw.y'};
        float mud = 1.0 - smoothstep( 0.0, ${o.mud.toFixed(2)}, up + ( mn( side * vec2( 0.9, 0.5 ) ) - 0.5 ) * ${(o.mud * 0.9).toFixed(2)} );
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.6, 0.55, 0.45 ), mud );` : ''}
      }`,
    );
  };
  const key = `weather${o.mud ?? 0}|${o.tile ?? 0}|${o.streaks ?? 0}|${o.wash ?? 0}|${o.gain ?? 1}`;
  m.customProgramCacheKey = () => key;
  return m;
}

/** Yüzeyi ışığa duyarlı bir malzemeye çevirir. */
export function masonryMaterial(s: { map: THREE.Texture; normal: THREE.Texture | null }, o: THREE.MeshLambertMaterialParameters & { bump?: number; mud?: number; tile?: number; streaks?: number; wash?: number; gain?: number } = {}) {
  const { bump = 1, mud, tile, streaks, wash, gain, ...rest } = o;
  return weathered(new THREE.MeshLambertMaterial({ map: s.map, normalMap: s.normal, normalScale: new THREE.Vector2(bump, bump), ...rest }), { mud, tile, streaks, wash, gain });
}

/** Tahta eşya (kasa, tezgâh, kapı): kutunun her yüzünde kalaslar. */
export const woodMaterial = (color: number) => {
  const s = plankSurface();
  // Doku ortalaması beyazdan koyudur; renk o kadar açılır ki tahtanın tonu değişmesin.
  return new THREE.MeshLambertMaterial({ map: s.map, normalMap: s.normal, color: new THREE.Color(color).multiplyScalar(1.6) });
};

/** Kaya malzemesi: doku üç yönden giydirilir, üstte yosun tutar. `freq`: birim uzunlukta kaç karo. */
export function rockMaterial(o: THREE.MeshLambertMaterialParameters, freq: number, moss = 0.6) {
  const m = new THREE.MeshLambertMaterial(o);
  m.onBeforeCompile = (s) => {
    s.uniforms.rTex = { value: rockTexture() };
    s.uniforms.rSet = { value: new THREE.Vector2(freq, moss) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRp; varying vec3 vRn; varying float vUp;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRp = position; vRn = normal;
        vec3 un = normal;
        #ifdef USE_INSTANCING
          un = mat3( instanceMatrix ) * un;
        #endif
        vUp = normalize( mat3( modelMatrix ) * un ).y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rTex; uniform vec2 rSet; varying vec3 vRp; varying vec3 vRn; varying float vUp; float rH;')
      .replace('#include <map_fragment>', `{
          vec3 tw = pow( abs( vRn ), vec3( 4.0 ) ); tw /= max( 1e-4, tw.x + tw.y + tw.z );
          vec3 p = vRp * rSet.x;
          vec3 t = texture2D( rTex, p.zy ).rgb * tw.x + texture2D( rTex, p.xz ).rgb * tw.y + texture2D( rTex, p.xy ).rgb * tw.z;
          rH = t.g;
          diffuseColor.rgb *= t * 1.12;
          float mo = smoothstep( 0.35, 0.85, vUp + ( t.r - 0.75 ) * 0.9 ) * rSet.y;
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.115, 0.15, 0.05 ) * ( 0.5 + t.r ), mo * 0.75 );
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
          vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
          float det = dot( sx, r1 ) * faceDirection;
          vec3 gr = sign( det ) * ( dFdx( rH ) * r1 + dFdy( rH ) * r2 ) * ( 0.09 / rSet.x );
          normal = normalize( abs( det ) * normal - gr );
        }`);
  };
  m.customProgramCacheKey = () => 'rock';
  return m;
}
