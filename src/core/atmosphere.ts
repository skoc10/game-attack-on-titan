import * as THREE from 'three';

/** Güneşin yönü: öğleden sonra ışığı, gölgeler uzun ve ışık sıcaktır. */
export const SUN_DIR = new THREE.Vector3(0.54, 0.5, 0.42).normalize();

const f = (n: number) => n.toFixed(4);
const SUN_GLSL = `vec3(${f(SUN_DIR.x)}, ${f(SUN_DIR.y)}, ${f(SUN_DIR.z)})`;

/**
 * Hava derinliği: three'nin sis parçaları burada değiştirilir, böylece bütün malzemeler aynı havayı görür.
 * Uzaklıkla üstel artar, yerde daha yoğundur (yüksek yerler sisten çıkar) ve güneşe bakarken sıcak bir tona döner.
 * `fogNear` ve `fogFar` eski anlamlarını korur: sis yakında başlar, uzakta görüşü kapatır.
 */
export function installAtmosphere() {
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogView;
#endif`;
  C.fog_vertex = `
#ifdef USE_FOG
  vFogView = mvPosition.xyz;
#endif`;
  C.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogView;
  uniform float fogNear;
  uniform float fogFar;
#endif`;
  C.fog_fragment = `
#ifdef USE_FOG
  float fogDist = length( vFogView );
  vec3 fogRay = ( vFogView * mat3( viewMatrix ) ) / max( fogDist, 0.001 );
  float fogT = max( 0.0, fogDist - fogNear ) / ( fogFar - fogNear );
  float fogY = max( 0.0, cameraPosition.y + fogRay.y * fogDist );
  float fogFactor = 1.0 - exp( - 3.2 * pow( fogT, 1.25 ) * ( 0.62 + 0.38 * exp( - fogY * 0.012 ) ) );
  float fogSun = pow( max( dot( fogRay, ${SUN_GLSL} ), 0.0 ), 6.0 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor * mix( vec3( 1.0 ), vec3( 1.34, 1.14, 0.86 ), fogSun ), fogFactor );
#endif`;
}

installAtmosphere();
