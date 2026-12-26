import * as THREE from 'three';
import { SUN_DIR } from './atmosphere';

const time = { value: 0 };
/** Su saatini ilerletir (her karede bir kez). */
export function tickWater(dt: number) {
  time.value += dt;
}

/**
 * Su: üst üste kayan dalgacıklar ışığı kırar; bakış yatıklaştıkça gökyüzünü yansıtır, güneş yönünde pırıldar,
 * yakında dibi seçilir. `shore`: kıyı köpüğü için yüzeyin (yarıçapı 1 olan disk) kenarı çizilsin mi.
 */
export function waterMaterial(shallow: number, deep: number, sky: number, shore = false) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.wTime = time;
    s.uniforms.wShallow = { value: new THREE.Color(shallow) };
    s.uniforms.wDeep = { value: new THREE.Color(deep) };
    s.uniforms.wSky = { value: new THREE.Color(sky) };
    s.uniforms.wSun = { value: SUN_DIR };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec2 vDisc;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n\tvWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vDisc = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float wTime; uniform vec3 wShallow; uniform vec3 wDeep; uniform vec3 wSky; uniform vec3 wSun;
        varying vec3 vWp; varying vec2 vDisc;
        float wh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        // Gürültünün değeri ve eğimi birlikte: dalganın yönü buradan okunur.
        vec3 wn( vec2 p ) {
          vec2 i = floor( p ), f = fract( p );
          vec2 u = f * f * ( 3.0 - 2.0 * f ), du = 6.0 * f * ( 1.0 - f );
          float a = wh( i ), b = wh( i + vec2( 1, 0 ) ), c = wh( i + vec2( 0, 1 ) ), d = wh( i + 1.0 );
          return vec3( a + ( b - a ) * u.x + ( c - a ) * u.y + ( a - b - c + d ) * u.x * u.y, du * ( vec2( b - a, c - a ) + ( a - b - c + d ) * u.yx ) );
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 eye = cameraPosition - vWp;
          float dist = length( eye );
          eye /= dist;
          vec2 p = vWp.xz;
          float calm = 1.0 / ( 1.0 + dist * 0.012 );
          vec3 a = wn( p * 0.16 + wTime * vec2( 0.22, 0.13 ) ), b = wn( p * 0.47 + wTime * vec2( -0.31, 0.24 ) ), c = wn( p * 1.35 + wTime * vec2( 0.5, -0.62 ) );
          vec2 sl = ( a.yz * 0.16 + b.yz * 0.2 + c.yz * 0.16 * calm ) * ( 0.35 + 0.65 * calm );
          vec3 n = normalize( vec3( - sl.x, 1.0, - sl.y ) );
          float fres = 0.03 + 0.97 * pow( 1.0 - max( dot( n, eye ), 0.0 ), 5.0 );
          vec3 body = mix( wShallow, wDeep, smoothstep( 0.0, 0.75, ( 1.0 - length( vDisc ) * ${shore ? '1.0' : '0.0'} ) * ${shore ? '2.2' : '0.5'} ) );
          // Işık alan yüzün aydınlığı gölgeyi de taşır.
          float lit = clamp( dot( outgoingLight, vec3( 0.333 ) ) * 0.9, 0.0, 1.4 );
          vec3 r = reflect( - eye, n );
          float sunK = pow( max( dot( r, wSun ), 0.0 ), 260.0 ) * 3.0 + pow( max( dot( r, wSun ), 0.0 ), 28.0 ) * 0.16;
          vec3 skyC = mix( wSky * 1.12, wSky * vec3( 0.52, 0.66, 0.9 ), clamp( r.y * 1.3, 0.0, 1.0 ) );
          outgoingLight = body * ( 0.35 + 0.75 * lit ) * ( 0.9 + 0.2 * b.x );
          outgoingLight = mix( outgoingLight, skyC, fres ) + vec3( 1.0, 0.9, 0.7 ) * sunK * min( 1.0, lit );
          diffuseColor.a = mix( 0.8, 1.0, fres );
          ${shore ? `float rim = 1.0 - length( vDisc );
          float foam = smoothstep( 0.018, 0.0, rim + ( b.x - 0.5 ) * 0.02 + sin( wTime * 0.8 + a.x * 6.0 ) * 0.003 );
          outgoingLight = mix( outgoingLight, vec3( 0.86, 0.92, 0.92 ), foam * 0.55 );
          diffuseColor.a *= smoothstep( -0.002, 0.012, rim );` : ''}
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `water${shore ? 1 : 0}`;
  return m;
}
