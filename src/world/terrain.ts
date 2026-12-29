import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../data/config';
import { SUN_DIR } from '../core/atmosphere';
import { angDiff, mulberry32, smooth } from '../core/rng';
import { cobbleSurface, masonryMaterial, type Surface } from '../core/masonry';
import { dirtTexture, grassTexture } from '../core/textures';
import { DIRS, DISTRICTS, GIANT_FOREST, ROAD_END, ROAD_HALF, districtGap, districtHalf, wallDist } from './layout';

/** Şehrin çevresindeki düz alan: surun biraz dışında biter, arazi buradan sonra yumuşakça yükselir. */
const FLAT = CFG.world.walls[0].r + 40;

/** Analitik arazi yüksekliği. Sur diplerinde, şehirde, kasabalarda ve ana yollarda düz. */
export function heightAt(x: number, z: number) {
  const r = Math.hypot(x, z);
  if (r < FLAT) return 0;
  let a = smooth(FLAT, FLAT + 130, r);
  if (r < ROAD_END) a *= smooth(14, 70, Math.min(Math.abs(x), Math.abs(z)));
  if (a <= 0) return 0;
  a *= smooth(0, 90, districtGap(x, z));
  if (a <= 0) return 0;
  a *= smooth(30, 150, wallDist(x, z));
  if (a <= 0) return 0;
  const n =
    Math.sin(x * 0.011 + 1.3) * Math.cos(z * 0.013 - 0.7) * 0.55 +
    Math.sin(x * 0.023 + z * 0.017) * 0.3 +
    Math.sin(x * 0.034 - z * 0.029 + 2.1) * 0.15;
  return a * 9 * n;
}

/**
 * Çayır malzemesi: aynı doku iki ayrı ölçek ve açıda karıştırılır (tekrar eden desen görünmez), üstüne geniş
 * renk lekeleri, kuru ve çıplak toprak bölgeleri biner; uzakta doku yerine yalnızca renk lekeleri kalır.
 */
function groundMaterial(map: THREE.Texture, repeat: number) {
  const mat = new THREE.MeshLambertMaterial({ map, vertexColors: true });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        float gHash( vec2 p ) { p = fract( p * vec2( 123.34, 345.45 ) ); p += dot( p, p + 34.345 ); return fract( p.x * p.y ); }
        float gNoise( vec2 p ) {
          vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( gHash( i ), gHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gHash( i + vec2( 0.0, 1.0 ) ), gHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `
        vec2 gw = ( vMapUv - ${(repeat / 2).toFixed(1)} ) * 9.0; // dünya metresi
        vec3 ga = texture2D( map, vMapUv * 1.6 ).rgb;
        vec3 gb = texture2D( map, mat2( 0.8, 0.6, -0.6, 0.8 ) * vMapUv * 0.37 ).rgb;
        float g1 = gNoise( gw * 0.045 ) * 0.6 + gNoise( gw * 0.17 + 9.0 ) * 0.4;
        float g2 = gNoise( gw * 0.013 + 31.0 ) * 0.65 + gNoise( gw * 0.052 + 5.0 ) * 0.35;
        float g3 = gNoise( gw * 0.6 );
        vec3 gtex = mix( ga, gb, 0.3 + 0.3 * g1 );
        // Uzakta doku deseni kaybolur, ortalama rengi kalır: küçülen desen kum gibi titreşmez.
        gtex = mix( gtex, vec3( 0.36, 0.4, 0.2 ), smoothstep( 60.0, 420.0, length( vViewPosition ) ) * 0.85 );
        diffuseColor.rgb *= gtex * mix( 0.86, 1.18, g1 );
        // Kuru çayır: sarıya çalan geniş bölgeler.
        diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 1.26, 1.04, 0.74 ), smoothstep( 0.5, 0.78, g2 ) );
        // Seyrek yerlerde çıplak toprak.
        float bare = smoothstep( 0.72, 0.86, g1 * 0.62 + g3 * 0.2 + ( 1.0 - g2 ) * 0.22 );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.2, 0.145, 0.088 ) * ( 0.5 + gtex.g * 1.15 ), bare * 0.7 );
        `,
      );
  };
  mat.customProgramCacheKey = () => 'ground';
  return mat;
}

export function buildTerrain() {
  const group = new THREE.Group();
  const size = CFG.world.size;
  // Bir karo yaklaşık 27 m: dünya büyüdükçe karo sayısı da artar.
  const seg = Math.round(size / 27);
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);
    // Geniş ölçekli renk lekeleri: kuru, canlı ve gölgeli çayır bölgeleri.
    const big = Math.sin(x * 0.0031 + 0.7) * Math.cos(z * 0.0027 - 1.1);
    const mid = Math.sin(x * 0.019 + z * 0.013) * Math.cos(z * 0.023 - x * 0.007);
    c.setHSL(0.225 + big * 0.035 + mid * 0.012, 0.34 + big * 0.08, 0.3 + mid * 0.045 + h * 0.005);
    // Dev ağaçlar ormanının tabanı: gölgede kalan koyu, yosunlu toprak.
    const fd = Math.hypot(x - GIANT_FOREST.x, z - GIANT_FOREST.z);
    if (fd < GIANT_FOREST.r + 120) {
      const k = smooth(GIANT_FOREST.r + 120, GIANT_FOREST.r - 80, fd);
      c.lerp(new THREE.Color().setHSL(0.24 + mid * 0.02, 0.42, 0.17 + mid * 0.03), k);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const grass = grassTexture();
  grass.repeat.set(size / 9, size / 9);
  const ground = new THREE.Mesh(geo, groundMaterial(grass, size / 9));
  ground.receiveShadow = true;
  group.add(ground);

  // Dört kapıdan geçip birbirini kesen toprak yollar (şehrin dışından başlar).
  const from = CFG.world.walls[0].r - 5;
  const len = ROAD_END - from;
  const dirt = dirtTexture();
  dirt.repeat.set(1, len / 26);
  const roadMat = new THREE.MeshLambertMaterial({ map: dirt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  // Yolun kıyısı düz bir çizgi değil: toprak, düzensiz bir kenarla çayıra karışır.
  roadMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      {
        float side = min( vMapUv.x, 1.0 - vMapUv.x );
        float rag = texture2D( map, vec2( 0.5 + vMapUv.x * 0.2, vMapUv.y * 0.71 ) ).g + sin( vMapUv.y * 9.0 ) * 0.06;
        diffuseColor.a = smoothstep( 0.0, 0.16, side - 0.1 * rag );
      }`,
    );
  };
  for (const ang of DIRS) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_HALF * 2, len), roadMat);
    road.rotation.set(-Math.PI / 2, 0, ang, 'YXZ');
    const mid = from + len / 2;
    road.position.set(Math.sin(ang) * mid, 0.08, Math.cos(ang) * mid);
    road.receiveShadow = true;
    group.add(road);
  }

  // Şehir zemini: arnavut kaldırımı.
  const townR = CFG.world.walls[0].r - 5;
  const cobble = cobbleSurface((townR * 2) / 5, (townR * 2) / 5);
  const cobbleMat = (s: Surface) =>
    masonryMaterial(s, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const town = new THREE.Mesh(new THREE.CircleGeometry(townR, 96), cobbleMat(cobble));
  town.rotation.x = -Math.PI / 2;
  town.position.y = 0.05;
  town.receiveShadow = true;
  group.add(town);

  // Kapı kasabalarının zemini: dairenin surun dışında kalan bölümü.
  const lens: THREE.BufferGeometry[] = [];
  for (const d of DISTRICTS) {
    const R = CFG.world.walls[d.ring].r;
    const half = districtHalf(d);
    const shape = new THREE.Shape();
    const pt = (x: number, z: number, first = false) => (first ? shape.moveTo(x, -z) : shape.lineTo(x, -z));
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const a = d.ang - half + (half * 2 * i) / N;
      pt(d.x + Math.sin(a) * d.r, d.z + Math.cos(a) * d.r, i === 0);
    }
    // Sur boyunca geri dön: kasaba yayının iki ucu surun üstündedir.
    const end = d.ang + half;
    const beta = angDiff(Math.atan2(d.x + Math.sin(end) * d.r, d.z + Math.cos(end) * d.r), d.ang);
    for (let i = 1; i < N; i++) {
      const a = d.ang + beta - (beta * 2 * i) / N;
      pt(Math.sin(a) * R, Math.cos(a) * R);
    }
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    lens.push(geo);
  }
  const districtCobble = cobbleSurface(1 / 5, 1 / 5);
  const districts = new THREE.Mesh(mergeGeometries(lens, false)!, cobbleMat(districtCobble));
  districts.position.y = 0.05;
  districts.receiveShadow = true;
  group.add(districts);
  return group;
}

/**
 * Yansıma ortamı: gökyüzü mavisi, ufuk ışığı ve toprak tonundan oluşan basit bir küre, bir kez önceden süzülür.
 * Yalnızca fiziksel malzemeleri (dev derisi, zırh) etkiler; onlara gökten gelen yumuşak bir parıltı verir.
 */
export function buildEnvironment(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: { sun: { value: SUN_DIR.clone() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 sun; varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        vec3 sky = mix(vec3(0.82, 0.86, 0.9), vec3(0.26, 0.45, 0.78), smoothstep(0.0, 0.7, d.y));
        vec3 ground = mix(vec3(0.46, 0.42, 0.3), vec3(0.27, 0.31, 0.17), smoothstep(0.0, -0.5, d.y));
        vec3 col = mix(ground, sky, smoothstep(-0.05, 0.05, d.y));
        float s = max(dot(d, sun), 0.0);
        col += vec3(1.0, 0.88, 0.66) * (pow(s, 24.0) * 1.8 + pow(s, 400.0) * 18.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(scene, 0.02).texture;
  pmrem.dispose();
  mat.dispose();
  return env;
}

/** Güneşli gökyüzü kubbesi: hacimli, kendi gölgesini taşıyan kümülüsler ve üstlerinde ince tüy bulutları. Kamerayı izler. */
export function buildSky(fogColor: THREE.Color) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x2f66b4) },
      mid: { value: new THREE.Color(0x7fa9d8) },
      horizon: { value: fogColor.clone() },
      sunDir: { value: SUN_DIR.clone() },
      sunCol: { value: new THREE.Color(0xffe6b8) },
      time: { value: 0 },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float time;
      varying vec3 vDir;
      float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float noise(vec2 p){
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      const mat2 R = mat2(0.8, 0.6, -0.6, 0.8);
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = R * p * 2.04; a *= 0.5; } return v; }
      float fbm3(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * noise(p); p = R * p * 2.04; a *= 0.5; } return v / 0.875; }
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        float s = max(dot(d, sunDir), 0.0);
        // Ufukta süt gibi hava, yukarı doğru derinleşen mavi; güneş yönünde sıcak bir hale.
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.22, h));
        col = mix(col, top, smoothstep(0.12, 0.85, h));
        col = mix(col, horizon * vec3(1.3, 1.12, 0.86), pow(s, 5.0) * 0.5 * (1.0 - 0.55 * h));
        col += sunCol * (pow(s, 1800.0) * 14.0 + pow(s, 180.0) * 0.55 + pow(s, 18.0) * 0.16);
        if (d.y > 0.0) {
          float fade = smoothstep(0.015, 0.2, d.y);
          vec2 flow = vec2(time * 0.005, time * 0.0017);
          // Tüy bulutları: yüksekte, rüzgâr yönünde uzamış ince lifler.
          vec2 cu = d.xz / (d.y + 0.22);
          float cir = fbm3(vec2(cu.x * 0.9 + cu.y * 0.35, cu.y * 3.4) + flow * 1.6 + 11.0);
          col = mix(col, vec3(1.0, 0.985, 0.96), smoothstep(0.5, 0.92, cir) * 0.3 * fade);
          // Kümülüsler: yoğunluk, güneş yönünde bir adım ötedeki yoğunlukla kendi gölgesini alır.
          vec2 uv = d.xz / (d.y + 0.16) * 1.05 + flow;
          uv += (vec2(fbm3(uv * 1.3), fbm3(uv * 1.3 + 7.7)) - 0.5) * 0.35;
          float n = fbm(uv);
          float cover = fbm3(uv * 0.32 + 3.1);
          float edge = mix(0.62, 0.44, cover);
          float dens = smoothstep(edge, edge + 0.2, n);
          if (dens > 0.0) {
            float toward = fbm3(uv + normalize(sunDir.xz) * 0.16);
            float shade = clamp(0.5 + (n - toward) * 2.6, 0.0, 1.0);
            float core = smoothstep(edge + 0.08, edge + 0.42, n);
            vec3 lit = vec3(1.08, 1.03, 0.95);
            vec3 dark = mix(vec3(0.56, 0.63, 0.74), horizon * 0.86, 0.4);
            vec3 cloud = mix(dark, lit, clamp(shade * (1.0 - core * 0.45) + (1.0 - core) * 0.28, 0.0, 1.0));
            // İnce kenarlar güneşe karşı gümüş gibi parlar.
            cloud += sunCol * pow(s, 9.0) * (1.0 - core) * 0.55;
            col = mix(col, mix(horizon, cloud, smoothstep(0.0, 0.32, d.y) * 0.75 + 0.25), dens * fade * 0.96);
          }
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8800, 48, 24), mat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  return sky;
}

/** Bir boyutlu, döşenen sırt gürültüsü (0..1): `n` tam turdaki dönem sayısı. */
function ridge(seed: number, u: number, n: number) {
  const h = (i: number) => {
    const s = Math.sin((((i % n) + n) % n) * 127.1 + seed * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const x = u * n;
  const i = Math.floor(x);
  const t = x - i;
  const k = t * t * (3 - 2 * t);
  return h(i) * (1 - k) + h(i + 1) * k;
}

/**
 * Ufukta üç sıra dağ: dünyanın sonsuz düzlük gibi görünmesini önler. Her sıra uzaklaştıkça havaya karışır;
 * yamaçlar güneşe göre gölgelenir, yüksek doruklarda kar vardır, etekler ufuk rengine erir.
 */
export function buildMountains(fogColor: THREE.Color) {
  const group = new THREE.Group();
  const ring = (seed: number, radius: number, minH: number, maxH: number, haze: number, rock: number) => {
    const N = 420;
    const ROWS = 9;
    const pos = new Float32Array((N + 1) * ROWS * 3);
    const top = new Float32Array((N + 1) * ROWS);
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const a = u * Math.PI * 2;
      const n = ridge(seed, u, 13) * 0.5 + ridge(seed + 1, u, 37) * 0.27 + ridge(seed + 2, u, 97) * 0.15 + ridge(seed + 3, u, 211) * 0.08;
      const peak = minH + (maxH - minH) * Math.pow(n, 1.5) * 1.6;
      for (let r = 0; r < ROWS; r++) {
        const v = r / (ROWS - 1);
        // Yamaç: sırttan aşağı indikçe öne açılır, arada dik dereler oluşur.
        const gully = (ridge(seed + 9, u + v * 0.004, 160) - 0.5) * (1 - v) * v * 4;
        const rr = radius - (1 - v) * peak * 1.5 + gully * peak * 0.5;
        const k = (i * ROWS + r) * 3;
        pos[k] = Math.sin(a) * rr;
        pos[k + 1] = -40 + (peak + 40) * Math.pow(v, 1.25) + gully * peak * 0.12;
        pos[k + 2] = Math.cos(a) * rr;
        top[i * ROWS + r] = (pos[k + 1] - minH) / (maxH - minH);
      }
      if (i < N) {
        for (let r = 0; r < ROWS - 1; r++) {
          const p = i * ROWS + r;
          idx.push(p, p + 1, p + ROWS, p + 1, p + ROWS + 1, p + ROWS);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const col = new Float32Array(nrm.count * 3);
    const base = new THREE.Color(rock);
    const snow = new THREE.Color(0xe8eef6);
    const c = new THREE.Color();
    const nv = new THREE.Vector3();
    for (let i = 0; i < nrm.count; i++) {
      nv.fromBufferAttribute(nrm, i);
      const lit = Math.max(0, nv.dot(SUN_DIR));
      const y = pos[i * 3 + 1];
      c.copy(base).lerp(snow, smooth(0.5, 0.85, top[i]) * smooth(0.25, 0.7, nv.y + 0.25));
      c.multiplyScalar(0.5 + lit * 0.75);
      c.lerp(fogColor, Math.min(1, haze + (1 - haze) * smooth(maxH * 0.42, -20, y)));
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, depthTest: false, depthWrite: false }));
    m.frustumCulled = false;
    // Uzaktan yakına sırayla çizilir: bu uzaklıkta derinlik ölçümü sıraları ayıramaz.
    m.renderOrder = -8 + group.children.length;
    group.add(m);
  };
  // Dağlar kamerayı izler (gökyüzü gibi): dünyanın her yerinden aynı uzaklıkta, ufukta durur.
  ring(3, 8700, 500, 1750, 0.58, 0x5d7390);
  ring(21, 7900, 300, 1050, 0.42, 0x55697c);
  ring(47, 7000, 120, 560, 0.34, 0x4f6358);
  return group;
}
