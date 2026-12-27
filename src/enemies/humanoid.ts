import * as THREE from 'three';
import { lerp, mulberry32 } from '../core/rng';
import { muscleTexture, skinTexture } from '../core/textures';
import { bodyFur, furMaterial, growFur, headFur } from './fur';
import { splitLean, type GaitPose } from '../systems/gait';
import { wingBones, wingSkin } from './wings';
import { bodyGeometry, bones, CHEST_Y, eyeSpot, footGeometry, fuseParts, handGeometry, headGeometry, JAW_AT, jawRestMatrix, restMatrices, roundShape, teethGeometry, type FaceShape, type Shape } from './anatomy';

export type HairStyle = 'none' | 'short' | 'spiky' | 'long' | 'mane' | 'ponytail' | 'bob' | 'wild' | 'neat';
export type BodyStyle = 'human' | 'giant' | 'titan';

export interface Palette {
  skin: number;
  /** Üst giysi; devlerde ten rengiyle aynı verilir. */
  top: number;
  /** Kol rengi; verilmezse kollar çıplaktır (ten). */
  sleeve?: number;
  legs: number;
  boots?: number;
  hair?: number;
  hairStyle?: HairStyle;
  /** Ensedeki zayıf nokta işareti; verilmezse görünmez. */
  nape?: number;
  eye: number;
  /** Gözler ve çatlaklar parlasın (dev formu). */
  glow?: number;
}

export interface HumanoidOpts {
  style?: BodyStyle;
  bulk?: number;
  head?: number;
  arm?: number;
  armor?: boolean;
  /** Zırh plakalarının rengi. */
  plateColor?: number;
  cracks?: boolean;
  /** Eller kabza tutan yumruk (kılıçlı avcı). */
  grip?: boolean;
  /** Yüz ifadesi: 0 sırıtan, 1 ağzı açık, 2 küçük ağızlı iri gözlü, 3 gözleri kısık gülen, 4 sırıtkan, 5 gözsüz, 6 kızgın, 7 öfkeden deliye dönmüş, 8 kederli, 9 alaycı. */
  face?: number;
  /** Sarkık göbek (0 yok, 1 iri): bazı devler şişman, bazıları sıska doğar. */
  belly?: number;
  /** Kadın gövdesi: göğüs ve daha geniş kalça. */
  female?: boolean;
  /** Derisiz, kasları dışarıda gövde: lifli kas dokusu, belirgin kas kütleleri ve kirişler (yüz ve eller ten). */
  muscle?: boolean;
  /** Baştan aşağı metal plaka zırh: ana renk, kenar süsü ve plaka aralarında parlayan ekler. */
  plating?: { color: number; trim: number; glow: number };
  /** Kürk: omuzları, sırtı, kolları ve uylukları örten sarkık tutamlar ve uzun sakal (koyu kök, açık uç). */
  fur?: { color: number; tip: number };
  /** Sakal (renk): çeneyi ve yanakları saran kıllar; `long` ise göğse sarkar. */
  beard?: { color: number; long?: boolean };
  /** Kıvrık koç boynuzları (renk). */
  horns?: number;
  /** Yüzü örten kemik maske: alın, elmacık ve çene kemikleri (renk). */
  boneFace?: number;
  /** Başı ve boynu saran gür aslan yelesi (koyu kök, açık uç). */
  mane?: { color: number; tip: number };
  /** Ellerde uzun, sivri pençeler (renk). */
  claws?: number;
  /** Göğsün iki yanında, ciğerlerin üstünde dışarı çıkmış kaburga kemikleri (renk). */
  ribs?: number;
  /** Kafatasının tepesinde açıkta kalan kemik plaka (renk). */
  skullBone?: number;
  /** Ağzın iki yanına uzanan beyaz çizgiler ve aralarında kızıllık. */
  stripes?: { color: number; accent: number };
  /** Kostüm: iri sivri kulaklar (renk). */
  ears?: number;
  /** Kostüm: üst dudağın üstünde gür bıyık (renk). */
  moustache?: number;
  /** Kostüm: öne uzanan burun/ağız (kurt), ucu kara (renk). */
  snout?: number;
  /** Kostüm: takım elbise — gömlek yakası, kravat ve ceket yakaları. */
  suit?: { shirt: number; tie: number };
  /** Kostüm: fötr şapka (renk). */
  hat?: number;
  /** Ayakların büyüklüğü (1 olağan). */
  feet?: number;
  /** Çene devi: dudakların dışına çıkan sivri köpek dişleri (diş rengi). */
  maw?: number;
  /** Sırtta yarasa kanatları: zarın ve kemiklerin rengi. */
  wings?: { skin: number; bone: number };
  /** İskelet: et yok, yalnızca kemik (renk). Kafatası, omurga, kaburga kafesi, leğen ve uzun kemikler eklemlere bağlıdır. */
  skeleton?: number;
}

export type SkinMat = THREE.MeshStandardMaterial;

export interface Humanoid {
  root: THREE.Group;
  /** Leğen: bütün gövde buna bağlıdır. */
  tilt: THREE.Group;
  /** Göğüs eklemi: belin üstü (göğüs, kollar, baş) bunun çevresinde döner. */
  chest: THREE.Group;
  /** Göğse bağlı eşyanın asılacağı grup; koordinatları gövdeninkiyle aynıdır (0 = taban). */
  torso: THREE.Group;
  head: THREE.Group;
  /** Alt çene: devlerde ağzı açmak için döner. */
  jaw: THREE.Group;
  /** Çenenin dinlenme açısı (ağzı açık yüzlerde 0'dan büyük). */
  jawRest: number;
  armL: THREE.Group;
  armR: THREE.Group;
  foreL: THREE.Group;
  foreR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  shinL: THREE.Group;
  shinR: THREE.Group;
  /** Ayak bilekleri. */
  ankleL: THREE.Group;
  ankleR: THREE.Group;
  nape: THREE.Object3D;
  /** İki gözün ortası (kılıçla göz kesiği için). */
  eyes: THREE.Object3D;
  /** Kesilmiş gözlerin yarası; göz iyileşene dek görünür. */
  eyeWound: THREE.Group;
  footL: THREE.Object3D;
  footR: THREE.Object3D;
  handL: THREE.Object3D;
  handR: THREE.Object3D;
  /** Kaşlar (yoksa boş) ve yüzün dinlenirkenki ifadesi: -1 kederli, 0 sakin, 1 kızgın. */
  brows: THREE.Group[];
  mood: number;
  /** Kanatların omuz eklemleri (kanatsızda boş): [sol, sağ]. */
  wings: THREE.Group[];
  /** At kuyruğunun menteşesi (o saç biçimi yoksa null); hızla savrulması için döndürülür. */
  hairTail: THREE.Group | null;
  /** Saçın tamamı (kapşon giyilince gizlenir). */
  hair: THREE.Group;
  mats: THREE.Material[];
  skeletons: THREE.Skeleton[];
  skinMat: SkinMat;
  armMat: SkinMat;
  height: number;
}

/** Köşe rengi olmayan geometriye beyaz ekler (gövde malzemeleri kuytu gölgesini köşe renginden okur). */
function white<T extends THREE.BufferGeometry>(g: T): T {
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  return g;
}

/** Ortak parça geometrileri (hepsi yarıçap 1 olacak şekilde kurulu). */
export const GEO = {
  sphere: white(new THREE.SphereGeometry(1, 16, 12)),
  /** Yarıçap 1, toplam boy 4. */
  capsule: white(new THREE.CapsuleGeometry(1, 2, 5, 12)),
  /** Üstü geniş, altı dar gövde. */
  taper: white(new THREE.CylinderGeometry(1, 0.74, 1, 18)),
  box: white(new THREE.BoxGeometry(1, 1, 1)),
  cone: white(new THREE.ConeGeometry(1, 1, 9)),
  /** Saç için kafanın üst yarısını örten kabuk. */
  cap: white(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)),
  /** Gözün öne bakan parçası: iris ve gözbebeği. */
  iris: white(new THREE.SphereGeometry(1, 18, 5, 0, Math.PI * 2, 0, 0.6).rotateX(Math.PI / 2)),
};
/** Kaynatılabilen parçaların biçimi. */
const KINDS = new Map<THREE.BufferGeometry, 'ball' | 'capsule' | 'taper' | 'cone' | 'box' | 'cap'>([
  [GEO.sphere, 'ball'], [GEO.capsule, 'capsule'], [GEO.taper, 'taper'], [GEO.cone, 'cone'], [GEO.box, 'box'], [GEO.cap, 'cap'],
]);

interface Look {
  /** Yüzeye üç yönden giydirilen doku, sıklığı (birim boyda kaç kez) ve kabartısı. */
  tex: THREE.Texture;
  freq: number;
  bump: number;
  /** Deri: ince yerlerden ve kenardan sızan kızıl ışık. */
  flesh: number;
  /** Kor rengi çatlaklar. */
  crack?: number;
  /** Saç teli çizgileri. */
  strand?: boolean;
}

/**
 * Gövde yüzeyi: doku, dikişsiz olsun diye duruştan bağımsız üç yönden giydirilir; kabartı ışığı kırar.
 * Deride gölge sınırı ve kenar, ışık derinin altından sızıyormuş gibi kızarır.
 */
function dress(m: THREE.MeshStandardMaterial, look: Look, unit: number) {
  m.vertexColors = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.dTex = { value: look.tex };
    shader.uniforms.dUnit = { value: unit };
    shader.uniforms.dSet = { value: new THREE.Vector3(look.freq, look.bump * unit, look.flesh) };
    shader.uniforms.dCrack = { value: new THREE.Color(look.crack ?? 0) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float dUnit;\nvarying vec3 vRest;\nvarying vec3 vRestN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        // Birim küreden ölçeklenen küçük parçalarda da doku aynı sıklıkta kalsın.
        vRest = position * vec3( length( modelMatrix[0].xyz ), length( modelMatrix[1].xyz ), length( modelMatrix[2].xyz ) ) / dUnit;
        vRestN = normal;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest; varying vec3 vRestN;
        uniform sampler2D dTex; uniform vec3 dSet; uniform vec3 dCrack;
        float dH;
        float h3( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
        float n3( vec3 p ) {
          vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
          return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
            mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
        }`,
      )
      .replace(
        '#include <map_fragment>',
        look.strand
          ? `{
          // Saç telleri: baştan aşağı uzanan ince çizgiler.
          float sa = atan( vRest.x, vRest.z + 0.01 );
          float st = n3( vec3( sa * 26.0, vRest.y * 22.0, 1.0 ) ) * 0.6 + n3( vec3( sa * 70.0, vRest.y * 30.0, 7.0 ) ) * 0.4;
          dH = st;
          diffuseColor.rgb *= 0.55 + 0.75 * st;
        }`
          : `{
          vec3 tw = pow( abs( vRestN ), vec3( 4.0 ) ); tw /= max( 1e-4, tw.x + tw.y + tw.z );
          vec3 tp = vRest * dSet.x;
          vec3 dt = texture2D( dTex, tp.zy ).rgb * tw.x + texture2D( dTex, tp.xz ).rgb * tw.y + texture2D( dTex, tp.xy ).rgb * tw.z;
          dH = dot( dt, vec3( 0.4, 0.4, 0.2 ) );
          diffuseColor.rgb *= dt;
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx( - vViewPosition ), sy = dFdy( - vViewPosition );
          vec3 r1 = cross( sy, normal ), r2 = cross( normal, sx );
          float det = dot( sx, r1 ) * faceDirection;
          vec3 gr = sign( det ) * ( dFdx( dH ) * r1 + dFdy( dH ) * r2 ) * dSet.y;
          normal = normalize( abs( det ) * normal - gr );
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float rimF = 1.0 - saturate( dot( normalize( vViewPosition ), normal ) );
          outgoingLight += diffuseColor.rgb * mix( vec3( 0.5 ), vec3( 1.0, 0.62, 0.48 ), dSet.z ) * smoothstep( 0.45, 1.0, rimF ) * 0.26;
          #if NUM_DIR_LIGHTS > 0
            // Işığın bittiği yerde deri kızarır.
            float ndl = dot( normal, directionalLights[ 0 ].direction );
            outgoingLight += diffuseColor.rgb * vec3( 0.5, 0.12, 0.06 ) * dSet.z * exp( - ndl * ndl * 14.0 ) * 0.5;
          #endif
          ${look.crack === undefined ? '' : `float cr = abs( n3( vRest * vec3( 17.0, 11.0, 17.0 ) ) + n3( vRest * 41.0 ) * 0.35 - 0.67 );
          float cm = smoothstep( 0.45, 0.72, n3( vRest * 6.0 + 3.0 ) );
          outgoingLight += dCrack * ( smoothstep( 0.022, 0.0, cr ) * 2.6 + smoothstep( 0.1, 0.0, cr ) * 0.32 ) * cm;`}
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `dress${look.strand ? 1 : 0}${look.crack === undefined ? 0 : 1}`;
  return m;
}

/** Yumuşak, gerçekçi gölgelenen model kurucu. */
export class Rig {
  readonly mats: THREE.Material[] = [];
  /** Kurulan parçalar: saç, kürk gibi öbekler bittiğinde tek yüzeye kaynatılır. */
  private log: THREE.Mesh[] = [];

  /** `unit`: modelin gerçek boyu (m); kabartı derinliği buna göre ölçeklenir. */
  constructor(readonly unit = 1.8) {}

  /** Mat, boyalı yüzey: kumaş, deri eşya, tahta. */
  toon(color: number, rough = 0.82) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, envMapIntensity: 0.55 });
    this.mats.push(m);
    return m;
  }

  /** Ten ve benzeri yüzey: gözenekli, ışığı içine alan. */
  surf(color: number, rough = 0.62, o: { flesh?: number; crack?: number; bump?: number } = {}): SkinMat {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, envMapIntensity: 0.6 });
    this.mats.push(m);
    return dress(m, { tex: skinTexture(), freq: 6.5, bump: o.bump ?? 0.0035, flesh: o.flesh ?? 0, crack: o.crack }, this.unit);
  }

  /** Dövme metal: parlak, ortamı yansıtan sert yüzey. */
  metal(color: number, rough = 0.32): SkinMat {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.78, envMapIntensity: 1.15 });
    this.mats.push(m);
    return m;
  }

  /** Çıplak kas: lifli doku, derin kabartı ve hafif ıslak parlaklık. */
  fiber(color: number, crack?: number): SkinMat {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0, envMapIntensity: 0.8 });
    this.mats.push(m);
    return dress(m, { tex: muscleTexture(), freq: 7.5, bump: 0.009, flesh: 0.7, crack }, this.unit);
  }

  /** Saç, kürk ve sakal. */
  strands(color: number): SkinMat {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0, envMapIntensity: 0.6 });
    this.mats.push(m);
    return dress(m, { tex: skinTexture(), freq: 1, bump: 0.0022, flesh: 0, strand: true }, this.unit);
  }

  basic(color: number) {
    const m = new THREE.MeshBasicMaterial({ color });
    this.mats.push(m);
    return m;
  }

  part(
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    sx: number,
    sy: number,
    sz: number,
    x: number,
    y: number,
    z: number,
    shadow = true,
  ) {
    const m = new THREE.Mesh(white(geo), mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    parent.add(m);
    this.log.push(m);
    return m;
  }

  /** Buraya dek kurulan parçaları unutur: sonraki `fuse` yalnızca bundan sonrakileri kaynatır. */
  mark() {
    this.log = [];
  }

  /** `mark`tan beri kurulan parçaları, bağlı oldukları gruba göre tek yüzeye kaynatır. Çok ince parçalar olduğu gibi kalır. */
  fuse(cell: number, blend: number) {
    const by = new Map<THREE.Object3D, THREE.Mesh[]>();
    for (const m of this.log) {
      if (!m.parent || m.children.length > 0 || !KINDS.has(m.geometry)) continue;
      if (Math.min(m.scale.x, m.scale.y, m.scale.z) < cell * 0.75) continue;
      const l = by.get(m.parent) ?? [];
      l.push(m);
      by.set(m.parent, l);
    }
    const out: THREE.Mesh[] = [];
    for (const [parent, list] of by) {
      const f = fuseParts(parent, list, KINDS, cell, blend);
      if (f) out.push(f);
    }
    this.log = [];
    return out;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();
const blend = (c: number, to: number, k: number) => new THREE.Color(c).lerp(new THREE.Color(to), k).getHex();

/** Dev yüzleri: göz ve ağız oranları, göz kapağı, kaş eğimi, çenenin dinlenme açısı, kaşların ifadesi (-1 kederli, 1 kızgın). */
const FACES = [
  { eye: 1, mouth: 1, lid: 0.25, brow: 0.2, jaw: 0, mood: 0 },
  { eye: 1.2, mouth: 0.9, lid: 0, brow: -0.16, jaw: 0.5, mood: -0.3 },
  { eye: 1.45, mouth: 0.55, lid: 0, brow: 0, jaw: 0, mood: -0.2 },
  { eye: 0.9, mouth: 1.12, lid: 0.7, brow: -0.22, jaw: 0.12, mood: -0.1 },
  // Sırıtkan: kulaktan kulağa dişler, kısık gözler, kalkık kaşlar.
  { eye: 0.85, mouth: 1.62, lid: 0.62, brow: 0.42, jaw: 0.1, grin: true, mood: -0.25 },
  // Gözsüz: göz çukurlarını deri örtmüş.
  { eye: 1.1, mouth: 0.8, lid: 0, brow: 0, jaw: 0.3, blind: true, mood: 0 },
  // Kızgın: çatık kaşlar, kısılmış çekik gözler, sıkılı dişler.
  { eye: 0.98, mouth: 1.2, lid: 0.45, brow: -0.75, jaw: 0.04, mood: 1 },
  // Öfkeden deliye dönmüş: gözler fal taşı gibi, ağız açık.
  { eye: 1.18, mouth: 1.15, lid: 0.12, brow: -0.95, jaw: 0.42, mood: 1.2 },
  // Kederli: iç kaşlar kalkık, kapaklar düşük.
  { eye: 1.08, mouth: 0.72, lid: 0.45, brow: 0.7, jaw: 0.05, mood: -1 },
  // Alaycı: tek yana sırıtır gibi, kaşlar hafif çatık.
  { eye: 0.9, mouth: 1.36, lid: 0.55, brow: -0.35, jaw: 0, grin: true, mood: 0.45 },
] as { eye: number; mouth: number; lid: number; brow: number; jaw: number; mood: number; blind?: boolean; grin?: boolean }[];
export const FACE_BLIND = 5;
export const FACE_ANGRY = 6;
export const FACE_RAGE = 7;
/** Zarla seçilen yüzler (gözsüz yüz yalnızca kendi türüne verilir): her üç devden biri kızgın doğar. */
const FACE_ROLL = [0, 1, 2, 3, 4, 0, 6, 6, 7, 8, 9, 6];
export const rollFace = (r: number) => FACE_ROLL[Math.min(FACE_ROLL.length - 1, Math.floor(r * FACE_ROLL.length))];
const dirBuf = new THREE.Vector3();

/**
 * Eklemli insansı gövde. Birim boyda kurulur, root ölçeği = boy. İleri yön +Z.
 * Omuz/dirsek ve kalça/diz ayrı eklemlerdir; ense boynun arkasındadır.
 */
export function buildHumanoid(height: number, pal: Palette, o: HumanoidOpts = {}): Humanoid {
  const style = o.style ?? 'human';
  const B = o.bulk ?? 1;
  const hs = o.head ?? 1;
  const armK = o.arm ?? 1;
  const big = style !== 'human';
  // Dev gövdeleri yumuşak gölgeli deriyle ve ince konturla çizilir: daha gerçekçi, daha az çizgi film.
  const rig = new Rig(height);

  const flesh = big && o.muscle === true;
  const crack = o.cracks ? pal.glow : undefined;
  const skinMat = rig.surf(pal.skin, big ? 0.58 : 0.66, { flesh: 1, bump: big ? undefined : 0.0012 });
  // Çıplak devlerde kol, gövde ve bacak ten; insanlarda kumaş; derisiz formlarda lifli kas.
  const cover = (c: number) => (flesh ? rig.fiber(c, crack) : big ? rig.surf(c, 0.6, { flesh: 1, crack }) : rig.surf(c, 0.88, { bump: 0.002 }));
  const armMat = cover(pal.sleeve ?? pal.top);
  const topMat = cover(pal.top);
  const legMat = cover(pal.legs);
  const bootMat = pal.boots !== undefined ? rig.surf(pal.boots, 0.5, { bump: 0.005 }) : legMat;
  const darkMat = rig.toon(0x1a1210, 0.5);
  const whiteMat = rig.toon(0xf1ece2, 0.16);
  const toothMat = rig.toon(style === 'giant' ? 0xe9dfc8 : 0xf0e8d8, 0.3);
  const glowMat = pal.glow !== undefined ? rig.basic(pal.glow) : null;
  const inkMat = rig.toon(shade(pal.skin, 0.5));
  const trimMat = rig.toon(shade(pal.top, 0.62));
  const lipMat = rig.surf(blend(pal.skin, big ? 0x9a3a34 : 0xa8382f, big ? 0.34 : 0.5), big ? 0.42 : 0.5, { flesh: 1, bump: big ? undefined : 0.0012 });

  // Eklemler. Göğüs grubu belin üstünde döner; `torso` onun içinde, koordinatlar gövdeyle aynı kalsın diye kaydırılmıştır.
  const shape: Shape = roundShape({ big, bulk: B, arm: armK, belly: o.belly ?? 0, female: o.female === true, muscle: flesh, feet: o.feet ?? 1 });
  const K = bones(shape);
  const { sb, S, upper: Lu, fore: Lf, thigh: Lt, shin: Ls, ru, rf, rt, rs } = K;
  const root = new THREE.Group();
  root.scale.setScalar(height);
  const joint = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const tilt = joint(root, 0, 0);
  const chest = joint(tilt, 0, CHEST_Y);
  const torso = joint(chest, 0, -CHEST_Y);
  const mkArm = (s: number) => {
    const g = joint(torso, s * K.shoulderX, K.shoulderY);
    const fore = joint(g, 0, -Lu);
    const hand = new THREE.Object3D();
    hand.position.set(0, -Lf - 0.02, 0);
    fore.add(hand);
    return { g, fore, hand, s };
  };
  const mkLeg = (s: number) => {
    const g = joint(tilt, s * K.hipX, K.hipY);
    const shin = joint(g, 0, -Lt);
    const ankle = joint(shin, 0, -Ls);
    const foot = new THREE.Object3D();
    foot.position.set(0, -0.145, 0);
    shin.add(foot);
    return { g, shin, ankle, foot, s };
  };
  const aL = mkArm(-1);
  const aR = mkArm(1);
  const lL = mkLeg(-1);
  const lR = mkLeg(1);

  // ---- Beden: tek parça yüzey, eklemlerin arasında yumuşak ağırlıklarla bükülür.
  const skeletons: THREE.Skeleton[] = [];
  const skinned = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mats: THREE.Material | THREE.Material[], bonesOf: THREE.Object3D[], rest: THREE.Matrix4[], r: number, cy: number) => {
    const m = new THREE.SkinnedMesh(geo, mats);
    const sk = new THREE.Skeleton(bonesOf as THREE.Bone[], rest.map((q) => q.clone().invert()));
    skeletons.push(sk);
    m.bind(sk, new THREE.Matrix4());
    // Duruş değişse de gövdeyi içine alan sabit küre: her karede yeniden ölçülmez.
    m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, cy, 0), r);
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = () => {};
    parent.add(m);
    return m;
  };
  const bodySkin = skinned(root, bodyGeometry(shape), [skinMat, topMat, legMat, armMat, bootMat], [tilt, chest, aL.g, aR.g, aL.fore, aR.fore, lL.g, lR.g, lL.shin, lR.shin], restMatrices(shape), 1.25, 0.55);
  const solid = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, k = 1) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.setScalar(k);
    m.castShadow = true;
    m.receiveShadow = true;
    m.raycast = () => {};
    parent.add(m);
    return m;
  };
  for (const a of [aL, aR]) solid(a.fore, handGeometry(a.s, o.grip === true), pal.sleeve !== undefined && !big ? skinMat : big && !flesh ? armMat : skinMat, 0, -Lf, 0, sb * (big ? 1.06 : 0.98));
  for (const l of [lL, lR]) {
    const k = o.feet ?? 1;
    const f = solid(l.ankle, footGeometry(l.s, !big, k), !big ? [bootMat, darkMat] : [bootMat], 0, 0, 0, k);
    // Genişliği gövdeyle artar; tabanı hep yere değer.
    f.scale.set(k * sb, k, k * sb);
  }
  if (big) {
    // Kancanın ışını eti değil bu basit, görünmez biçimleri yoklar.
    const proxy = (parent: THREE.Object3D, geo: THREE.BufferGeometry, sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
      rig.part(parent, geo, darkMat, sx, sy, sz, x, y, z, false).visible = false;
    };
    proxy(tilt, GEO.sphere, 0.12 * B, 0.075, 0.09 * B, 0, 0.515, 0);
    proxy(torso, GEO.taper, 0.135 * B, 0.27, 0.095 * B, 0, 0.665, 0);
    proxy(torso, GEO.sphere, 0.07, 0.09, 0.08, 0, 0.9, 0);
    for (const a of [aL, aR]) {
      proxy(a.g, GEO.capsule, ru * 1.2, Lu / 4, ru * 1.2, 0, -Lu / 2, 0);
      proxy(a.fore, GEO.capsule, rf * 1.2, Lf / 3.4, rf * 1.2, 0, -Lf * 0.6, 0);
    }
    for (const l of [lL, lR]) {
      proxy(l.g, GEO.capsule, rt * 1.15, Lt / 4, rt * 1.15, 0, -Lt / 2, 0);
      proxy(l.shin, GEO.capsule, rs * 1.15, Ls / 3.6, rs * 1.15, 0, -Ls / 2, 0);
    }
  } else {
    // Giysi ayrıntıları: ön dikiş, düğmeler, cep kapakları, kol ağzı ve çizme koncu.
    for (let i = 0; i < 5; i++) rig.part(torso, GEO.sphere, trimMat, 0.0052, 0.0052, 0.003, 0, 0.765 - i * 0.04, 0.0735 * S, false);
    for (const s of [-1, 1]) {
      const flap = rig.part(torso, GEO.box, trimMat, 0.034, 0.014, 0.005, s * 0.045, 0.722, 0.0715 * S, false);
      flap.rotation.set(-0.1, s * 0.42, 0);
    }
    for (const a of [aL, aR]) rig.part(a.fore, GEO.taper, trimMat, rf * 1.06, 0.03, rf * 1.06, 0, -Lf + 0.016, 0, false);
    for (const l of [lL, lR]) rig.part(l.shin, GEO.taper, bootMat, rs * 1.26, 0.02, rs * 1.26, 0, -0.047, -0.001, false);
  }

  // ---- Baş
  const head = joint(torso, 0, 0.835);
  head.scale.setScalar(hs);
  const jaw = joint(head, JAW_AT.x, JAW_AT.y, JAW_AT.z);
  const F = FACES[Math.max(0, Math.min(FACES.length - 1, Math.floor(o.face ?? 0)))];
  // Dev formlarına da yüz ifadesi verilebilir; verilmezse sert bakışlı olağan yüzleri kalır.
  const lookF = style === 'giant' || (style === 'titan' && o.face !== undefined);
  const jawRest = style === 'giant' ? F.jaw : 0;
  const mood = lookF ? F.mood : style === 'titan' ? 0.45 : 0;
  jaw.rotation.x = jawRest;
  const face: FaceShape = {
    style,
    female: o.female === true,
    eye: style === 'giant' ? F.eye : 1,
    mouth: lookF ? F.mouth : 0.92,
    grin: lookF && F.grin === true,
    blind: style === 'giant' && F.blind === true,
    brow: style === 'giant' ? F.brow : 0,
    lid: style === 'giant' ? F.lid : style === 'titan' ? 0.45 : 0.3,
  };
  const eye = eyeSpot(face);
  let headSkin: THREE.SkinnedMesh | null = null;
  if (big) {
    headSkin = skinned(head, headGeometry(face), [skinMat, lipMat], [head, jaw], [new THREE.Matrix4(), jawRestMatrix()], 0.24, 0.07);
    solid(head, teethGeometry(face.mouth, face.grin, false), toothMat, 0, 0, 0);
    solid(jaw, teethGeometry(face.mouth, face.grin, true), toothMat, 0, 0, 0);
    rig.part(head, GEO.sphere, rig.toon(0x3a0f0e, 0.5), 0.032 * Math.min(1.25, face.mouth), 0.014, 0.022, 0, 0.037, 0.03, false); // ağzın karanlığı
    rig.part(jaw, GEO.sphere, rig.toon(0x9a4040, 0.35), 0.017 * Math.min(1.2, face.mouth), 0.007, 0.03, 0, -0.017, 0.034, false); // dil
  } else solid(head, headGeometry(face), [skinMat, lipMat], 0, 0, 0);

  if (!face.blind) {
    // Göz: ıslak, parlak küre; önünde iris ve gözbebeği. Kapaklar başla birlikte yontulur.
    const irisMat = glowMat ?? rig.toon(style === 'giant' ? blend(pal.eye, 0x5a3a22, 0.55) : pal.eye, 0.12);
    for (const s of [-1, 1]) {
      const g = joint(head, s * eye.x, eye.y, eye.z);
      g.rotation.y = s * 0.12;
      rig.part(g, GEO.sphere, glowMat && style === 'titan' ? glowMat : whiteMat, eye.r, eye.r, eye.r, 0, 0, 0, false);
      const look = -s * 0.1; // iki göz aynı uzak noktaya bakar
      const ik = style === 'giant' ? 0.72 / face.eye : 0.98;
      const iris = rig.part(g, GEO.iris, irisMat, eye.r * ik, eye.r * ik, eye.r * 1.035, 0, 0, 0, false);
      iris.rotation.y = look;
      const pupil = rig.part(g, GEO.iris, darkMat, eye.r * ik * 0.48, eye.r * ik * 0.48, eye.r * 1.06, 0, 0, 0, false);
      pupil.rotation.y = look;
      if (!big) {
        // Kirpik çizgisi ve saç renginde kaş.
        const lash = rig.part(head, GEO.capsule, darkMat, 0.0015, 0.0062, 0.0016, s * (eye.x + 0.001), eye.y + eye.r * 0.6, eye.z + eye.r * 0.93, false);
        lash.rotation.set(0, s * 0.3, Math.PI / 2 - s * 0.1);
        const brow = rig.part(head, GEO.capsule, rig.strands(shade(pal.hair ?? 0x3a2a20, 0.7)), 0.0027, 0.0068, 0.0028, s * 0.0285, eye.y + 0.0215, 0.0665, false);
        brow.rotation.set(0, s * 0.45, Math.PI / 2 - s * 0.14);
      }
    }
  }

  // Kaşlar: ayrı eklemlerde durur, dev kızınca çatılır, canı yanınca iç uçları kalkar.
  const brows: THREE.Group[] = [];
  if (big && !face.blind && o.boneFace === undefined && o.skeleton === undefined && !o.plating) {
    const bm = rig.strands(shade(pal.hair ?? pal.skin, pal.hair !== undefined ? 0.75 : 0.42));
    for (const s of [-1, 1]) {
      const g = joint(head, s * 0.0265, eye.y + 0.0205 + eye.r * 0.3, 0.0655);
      g.userData.y = g.position.y;
      const tilted = new THREE.Group();
      tilted.rotation.y = s * 0.44;
      g.add(tilted);
      const br = rig.part(tilted, GEO.capsule, bm, 0.0042, 0.0082, 0.0036, 0, 0, 0, false);
      br.rotation.z = Math.PI / 2;
      brows.push(g);
    }
  }
  if (o.maw !== undefined) {
    // Çene insan ölçüsündedir; onu belli eden, dudakların dışına çıkan köpek dişleridir.
    jaw.scale.set(1.04, 1.04, 1.07);
    const fang = rig.surf(o.maw, 0.35);
    const tooth = (parent: THREE.Object3D, x: number, y: number, z: number, r: number, len: number, down: boolean) => {
      const t = rig.part(parent, GEO.cone, fang, r, len, r, x, y + (down ? -len / 2 : len / 2), z, false);
      t.rotation.set(down ? Math.PI - 0.12 : 0.16, 0, 0);
    };
    for (const s of [-1, 1]) {
      tooth(head, s * 0.0205, 0.0475, 0.0665, 0.0042, 0.02, true);
      tooth(head, s * 0.0105, 0.0475, 0.0715, 0.0028, 0.011, true);
      tooth(jaw, s * 0.0255, -0.0105, 0.058, 0.004, 0.019, false);
      tooth(jaw, s * 0.0155, -0.0095, 0.0655, 0.003, 0.012, false);
    }
  }
  const wings: THREE.Group[] = [];
  if (o.wings) {
    // Yarasa kanatları: kürek kemiklerinden çıkar, eklemlerinden çırpılır; zar iki yandan da görünür.
    const boneM = rig.surf(o.wings.bone, 0.5, { flesh: 0.6 });
    const skinM = new THREE.MeshStandardMaterial({ color: o.wings.skin, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, vertexColors: true, envMapIntensity: 0.7, emissive: o.wings.skin, emissiveIntensity: 0.08 });
    rig.mats.push(skinM);
    for (const s of [-1, 1]) {
      const g = joint(torso, s * 0.042, 0.765, -0.085 * B * S);
      for (const b of wingBones(s)) {
        const d = b.b.clone().sub(b.a);
        const len = d.length();
        const seg = rig.part(g, GEO.capsule, boneM, b.r, len / 4 + b.r * 0.3, b.r, (b.a.x + b.b.x) / 2, (b.a.y + b.b.y) / 2, (b.a.z + b.b.z) / 2);
        seg.quaternion.setFromUnitVectors(UP, d.normalize());
      }
      solid(g, wingSkin(s), skinM, 0, 0, 0);
      wings.push(g);
    }
  }

  if (o.ears !== undefined) {
    const em = rig.surf(o.ears);
    for (const s of [-1, 1]) {
      // Sivri kulak: dibi geniş ve yassı, ucu yana ve hafif yukarı bakar.
      const ear = rig.part(head, GEO.cone, em, 0.021, 0.1, 0.009, s * 0.108, 0.1, -0.008, false);
      ear.rotation.set(0.12, s * -0.3, s * -1.18);
    }
  }
  if (o.moustache !== undefined) {
    const mm = rig.strands(o.moustache);
    for (const s of [-1, 1]) {
      const m = rig.part(head, GEO.sphere, mm, 0.03, 0.011, 0.014, s * 0.026, 0.062, 0.076, false);
      m.rotation.z = s * -0.35;
      const tip = rig.part(head, GEO.sphere, mm, 0.014, 0.008, 0.01, s * 0.055, 0.052, 0.068, false);
      tip.rotation.z = s * -0.9;
    }
  }
  if (o.snout !== undefined) {
    rig.part(head, GEO.box, rig.surf(o.snout), 0.05, 0.04, 0.07, 0, 0.056, 0.095, false);
    rig.part(head, GEO.sphere, rig.surf(0x0c0c0c, 0.4), 0.016, 0.012, 0.012, 0, 0.074, 0.132, false);
  }
  if (o.hat !== undefined) {
    const hm = rig.surf(o.hat);
    rig.part(head, GEO.sphere, hm, 0.12, 0.008, 0.12, 0, 0.152, 0, false);
    rig.part(head, GEO.taper, hm, 0.074, 0.06, 0.074, 0, 0.182, 0, false);
    rig.part(head, GEO.box, rig.surf(0x8a2a2a), 0.15, 0.012, 0.15, 0, 0.162, 0, false);
  }
  if (o.suit) {
    // Takım elbise: beyaz gömlek üçgeni, kravat, iki ceket yakası ve düğmeler.
    const shirt = rig.surf(o.suit.shirt);
    const tie = rig.surf(o.suit.tie);
    const lapel = rig.surf(shade(pal.top, 0.7));
    rig.part(torso, GEO.box, shirt, 0.07 * B, 0.13, 0.012, 0, 0.73, 0.094 * B, false);
    rig.part(torso, GEO.box, tie, 0.022, 0.12, 0.008, 0, 0.72, 0.103 * B, false);
    rig.part(torso, GEO.box, tie, 0.03, 0.022, 0.012, 0, 0.79, 0.103 * B, false);
    for (const s of [-1, 1]) {
      const l = rig.part(torso, GEO.box, lapel, 0.04 * B, 0.15, 0.012, s * 0.05 * B, 0.725, 0.099 * B, false);
      l.rotation.z = s * 0.3;
    }
    for (const by of [0.63, 0.59]) rig.part(torso, GEO.sphere, rig.surf(0x0c0c0c, 0.4), 0.008, 0.008, 0.006, 0, by, 0.1 * B, false);
  }
  if (o.beard) {
    // Sakal: çeneyle birlikte oynar; yanaklarda favori, çenenin altında tutam.
    const bm = rig.strands(o.beard.color);
    rig.mark();
    rig.part(jaw, GEO.sphere, bm, 0.05, 0.026, 0.037, 0, -0.014, 0.032, false);
    for (const sd of [-1, 1]) rig.part(jaw, GEO.box, bm, 0.012, 0.05, 0.03, sd * 0.057, 0.02, 0.02, false);
    const tuft = rig.part(jaw, GEO.cone, bm, 0.04, o.beard.long ? 0.13 : 0.06, 0.03, 0, o.beard.long ? -0.09 : -0.055, 0.04, false);
    tuft.rotation.x = Math.PI;
    rig.fuse(0.0046, 0.008);
    for (const sd of [-1, 1]) {
      const mo = rig.part(head, GEO.capsule, bm, 0.0055, 0.009, 0.0055, sd * 0.015, 0.0565, 0.0735, false); // bıyık
      mo.rotation.z = Math.PI / 2 - sd * 0.3;
    }
  }
  // ---- Gözler: kılıç hedefi ve kesilince görünen yara (kızıl, buharı tüten göz kapakları).
  const giantEyes = style === 'giant';
  const eyeY = eye.y;
  const eyeZ = eye.z + eye.r;
  const eyes = new THREE.Object3D();
  eyes.position.set(0, eyeY, eyeZ);
  head.add(eyes);
  const wound = new THREE.Group();
  wound.visible = false;
  head.add(wound);
  {
    const ew = giantEyes ? F.eye : 0.8;
    const raw = new THREE.MeshBasicMaterial({ color: 0x8a1612 });
    const cut = new THREE.MeshBasicMaterial({ color: 0xff4a32 });
    rig.mats.push(raw, cut);
    for (const s of [-1, 1]) {
      const ex = s * eye.x;
      rig.part(wound, GEO.sphere, raw, 0.02 * ew, 0.017 * ew, 0.01, ex, eyeY, eyeZ + 0.003, false);
      const slit = rig.part(wound, GEO.box, cut, 0.05 * ew, 0.0045, 0.006, ex, eyeY, eyeZ + 0.011, false);
      slit.rotation.z = s * 0.35;
    }
  }

  // ---- Saç
  const hairStyle = pal.hair !== undefined ? (pal.hairStyle ?? 'short') : 'none';
  let hairTail: THREE.Group | null = null;
  // Saçın tüm parçaları tek grupta: kapşon takılınca birlikte gizlenir.
  const hairRoot = new THREE.Group();
  head.add(hairRoot);
  if (hairStyle !== 'none' && pal.hair !== undefined) {
    const hairMat = rig.strands(pal.hair);
    rig.mark();
    const cap = rig.part(hairRoot, GEO.cap, hairMat, 0.076, 0.088, 0.084, 0, 0.08, -0.004);
    cap.rotation.x = -0.66;
    // Arka hacim ve favoriler: saç kafaya yapışık bir kabuk gibi görünmesin.
    rig.part(hairRoot, GEO.sphere, hairMat, 0.071, 0.066, 0.05, 0, 0.082, -0.036, false);
    for (const s of [-1, 1]) rig.part(hairRoot, GEO.box, hairMat, 0.009, 0.04, 0.024, s * 0.069, 0.074, 0.018, false);
    if (style !== 'giant') {
      // Perçem
      for (const [bx, len] of [[-0.036, 0.05], [-0.012, 0.062], [0.014, 0.055], [0.038, 0.046]]) {
        const bang = rig.part(hairRoot, GEO.cone, hairMat, 0.018, len, 0.011, bx, 0.128 - len / 2, 0.066, false);
        bang.rotation.x = Math.PI - 0.12;
        bang.rotation.z = bx * 3;
      }
    }
    if (hairStyle === 'spiky') {
      // Dağınık kısa saç: tepeden arkaya ve yanlara yatan, uçları hafifçe kalkan yassı tutamlar.
      const rnd = mulberry32(3307);
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996; // altın açı: tutamlar tepeye eşit dağılır
        const q = Math.sqrt((i + 0.5) / 30);
        const nx = Math.sin(a) * q;
        const nz = Math.cos(a) * q * 0.95 - 0.2;
        const ny = Math.sqrt(Math.max(0.05, 1 - nx * nx - nz * nz));
        dirBuf.set(nx * 0.75 + (rnd() - 0.5) * 0.5, ny * 0.42 - q * 0.25, nz * 0.5 - 0.75 + (rnd() - 0.5) * 0.4).normalize();
        const len = 0.05 + rnd() * 0.03;
        const w = 0.019 + rnd() * 0.007;
        const lock = rig.part(hairRoot, GEO.cone, hairMat, w, len, w * 0.62, nx * 0.07 + dirBuf.x * len * 0.35, 0.086 + ny * 0.074 + dirBuf.y * len * 0.35, -0.006 + nz * 0.074 + dirBuf.z * len * 0.35, false);
        lock.quaternion.setFromUnitVectors(UP, dirBuf);
      }
    } else if (hairStyle === 'long') {
      rig.part(hairRoot, GEO.capsule, hairMat, 0.066, 0.044, 0.026, 0, 0.0, -0.058);
      rig.part(hairRoot, GEO.capsule, hairMat, 0.05, 0.03, 0.02, 0, -0.07, -0.062, false); // uca doğru incelir
      for (const s of [-1, 1]) {
        const lock = rig.part(hairRoot, GEO.cone, hairMat, 0.016, 0.09, 0.014, s * 0.066, 0.03, 0.03, false);
        lock.rotation.x = Math.PI;
      }
    } else if (hairStyle === 'mane') {
      // Yele: ensede toplanıp sırtın dışından bele kadar dökülen çok uzun saç. Alt bölümü gövdeye bağlıdır,
      // sırtın biraz gerisinde durur; baş eğilse de sırtın içine girmez.
      rig.part(hairRoot, GEO.capsule, hairMat, 0.07, 0.04, 0.03, 0, 0.01, -0.066);
      for (const s of [-1, 1]) {
        const lock = rig.part(hairRoot, GEO.cone, hairMat, 0.017, 0.12, 0.015, s * 0.068, 0.015, 0.028, false);
        lock.rotation.x = Math.PI;
      }
      const back = -(0.088 * B * S + 0.016);
      const w = B * S;
      const fall: [number, number, number, number][] = [
        // genişlik, yarı boy, y, z — omuzda dar başlar, sırtta biraz açılır, bele doğru incelir.
        [0.05, 0.05, 0.795, back * 0.72],
        [0.058, 0.055, 0.7, back],
        [0.056, 0.055, 0.61, back * 1.03],
        [0.048, 0.055, 0.52, back * 1.02],
        [0.038, 0.05, 0.44, back],
      ];
      fall.forEach(([fw, fh, fy, fz], i) => rig.part(torso, GEO.capsule, hairMat, fw * w, fh, 0.02, 0, fy, fz, i === 0));
      // Uçlar: kalçaya doğru incelen üç tutam.
      for (const [tx, len] of [[-0.022, 0.09], [0, 0.13], [0.022, 0.09]] as const) {
        const tip = rig.part(torso, GEO.cone, hairMat, 0.018 * w, len, 0.014, tx * w, 0.4 - len / 2, back, false);
        tip.rotation.x = Math.PI;
      }
    } else if (hairStyle === 'ponytail') {
      // At kuyruğu: tepede bağ, ondan sarkan ve uca doğru incelen iki boğum. Menteşeli: koşarken savrulur.
      const tieMat = rig.toon(shade(pal.top, 1.25));
      rig.part(hairRoot, GEO.sphere, tieMat, 0.019, 0.016, 0.019, 0, 0.118, -0.07, false);
      hairTail = new THREE.Group();
      hairTail.position.set(0, 0.116, -0.076);
      hairRoot.add(hairTail);
      rig.part(hairTail, GEO.capsule, hairMat, 0.027, 0.03, 0.024, 0, -0.058, -0.012);
      const tip = rig.part(hairTail, GEO.cone, hairMat, 0.024, 0.11, 0.021, 0, -0.165, -0.016, false);
      tip.rotation.x = Math.PI;
      for (const s of [-1, 1]) {
        const lock = rig.part(hairRoot, GEO.cone, hairMat, 0.012, 0.07, 0.011, s * 0.067, 0.045, 0.034, false);
        lock.rotation.x = Math.PI;
      }
    } else if (hairStyle === 'wild') {
      // Dağınık, birbirine girmiş uzun saç: kabarık bir kütle, omuza inen boyları ve yönleri farklı tutamlar,
      // tepede ve yanlarda fırlamış uçlar, alnına düşen düzensiz perçemler. Her seferinde aynı biçim.
      let sd = 4271;
      const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      rig.part(hairRoot, GEO.capsule, hairMat, 0.074, 0.046, 0.036, 0, 0.012, -0.056);
      rig.part(hairRoot, GEO.sphere, hairMat, 0.08, 0.06, 0.06, 0, 0.1, -0.03, false);
      const lock = (x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, w: number) => {
        dirBuf.set(dx, dy, dz).normalize();
        const m = rig.part(hairRoot, GEO.cone, hairMat, w, len, w * 0.8, x + dirBuf.x * len * 0.45, y + dirBuf.y * len * 0.45, z + dirBuf.z * len * 0.45, false);
        m.quaternion.setFromUnitVectors(UP, dirBuf);
      };
      // Arkaya ve yanlara sarkan, uçları kıvrılıp ayrılan tutamlar.
      for (let i = 0; i < 26; i++) {
        const a = -2.5 + (i / 25) * 5 + (rnd() - 0.5) * 0.25;
        const sx = Math.sin(a);
        const sz = -Math.cos(a);
        const y = 0.03 + rnd() * 0.09;
        lock(sx * 0.068, y, -0.02 + sz * 0.066, sx * (0.25 + rnd() * 0.6) + (rnd() - 0.5) * 0.5, -1 + rnd() * 0.55, sz * (0.2 + rnd() * 0.5) + (rnd() - 0.5) * 0.3, 0.07 + rnd() * 0.11, 0.016 + rnd() * 0.012);
      }
      // Tepede ve yanlarda fırlamış, kabarık uçlar.
      for (let i = 0; i < 12; i++) {
        const a = rnd() * Math.PI * 2;
        lock(Math.sin(a) * 0.05, 0.13 + rnd() * 0.02, -0.02 + Math.cos(a) * 0.05, Math.sin(a) * (0.6 + rnd()), 0.4 + rnd() * 0.8, Math.cos(a) * (0.6 + rnd()) - 0.3, 0.04 + rnd() * 0.04, 0.014 + rnd() * 0.01);
      }
      // Yüzün önüne düşen düzensiz perçemler.
      for (let i = 0; i < 5; i++) {
        const x = -0.045 + i * 0.0225 + (rnd() - 0.5) * 0.01;
        lock(x, 0.125, 0.058, (rnd() - 0.5) * 0.9, -1, 0.25 + rnd() * 0.35, 0.05 + rnd() * 0.05, 0.012 + rnd() * 0.006);
      }
    } else if (hairStyle === 'neat') {
      // Düzgün, taranmış saç: başı saran pürüzsüz bir kütle, enseye kadar inen düz bir arka,
      // kulakların üstünden geriye taranmış yanlar ve tek yana yatırılmış kısa perçem. Dağınık uç yok.
      rig.part(hairRoot, GEO.capsule, hairMat, 0.068, 0.028, 0.03, 0, 0.044, -0.052);
      for (const s of [-1, 1]) {
        const side = rig.part(hairRoot, GEO.capsule, hairMat, 0.016, 0.018, 0.04, s * 0.066, 0.07, -0.006, false);
        side.rotation.x = 0.35;
      }
      const sweep = rig.part(hairRoot, GEO.capsule, hairMat, 0.05, 0.012, 0.018, 0.012, 0.13, 0.05, false);
      sweep.rotation.z = -0.32;
    } else if (hairStyle === 'bob') {
      // Küt kesim: ense hizasında biten arka perde ve çene hizasına inen yan tutamlar.
      rig.part(hairRoot, GEO.capsule, hairMat, 0.07, 0.026, 0.03, 0, 0.034, -0.05);
      for (const s of [-1, 1]) {
        rig.part(hairRoot, GEO.capsule, hairMat, 0.017, 0.022, 0.034, s * 0.066, 0.046, 0.004, false);
        const tipLock = rig.part(hairRoot, GEO.cone, hairMat, 0.015, 0.04, 0.02, s * 0.064, -0.002, 0.03, false);
        tipLock.rotation.x = Math.PI;
      }
    }
  }

  if (hairStyle !== 'none') rig.fuse(0.0046, 0.007);

  // ---- Ense (zayıf nokta)
  let nape: THREE.Object3D;
  if (pal.nape !== undefined) {
    nape = rig.part(torso, GEO.sphere, rig.surf(pal.nape, 0.35), 0.034, 0.028, 0.012, 0, 0.812, -0.043 * sb - 0.006, false);
  } else {
    nape = new THREE.Object3D();
    nape.position.set(0, 0.803, -0.04);
    torso.add(nape);
  }

  if (o.armor) {
    // Zırh: kemik gibi sert, hafif parlak plakalar (yumuşak kipte deriden daha pürüzsüz).
    const plate = rig.surf(o.plateColor ?? 0x8f8a80, 0.36, { bump: 0.01 });
    rig.mark();
    rig.part(torso, GEO.box, plate, 0.13, 0.1, 0.03, 0, 0.803, -0.05 - 0.012 * B);
    rig.part(torso, GEO.sphere, plate, 0.11 * B, 0.1, 0.03, 0, 0.68, 0.078 * B);
    for (const a of [aL, aR]) {
      rig.part(a.g, GEO.sphere, plate, 0.062 * sb, 0.04, 0.062 * sb, 0, 0.008, 0);
      rig.part(a.fore, GEO.capsule, plate, rf * 1.3, Lf / 6, rf * 1.3, 0, -Lf / 2, 0);
    }
    for (const l of [lL, lR]) rig.part(l.shin, GEO.capsule, plate, rs * 1.3, Ls / 6, rs * 1.3, 0, -Ls / 2, 0.006);
    rig.fuse(0.0075, 0.006);
  }

  if (o.plating) {
    // Plaka zırh: gövdeyi, kolları, bacakları ve başı kaplayan üst üste binmiş metal plakalar.
    const P = o.plating;
    const plate = rig.metal(P.color);
    const trim = rig.metal(P.trim, 0.26);
    const seam = rig.basic(P.glow);
    rig.mark();
    // Göğüs: iki büyük plaka, ortada parlayan dikiş; altında bölümlü karın bantları.
    for (const s of [-1, 1]) {
      const pec = rig.part(torso, GEO.box, plate, 0.09 * B, 0.1, 0.034, s * 0.052 * B, 0.722, 0.08 * B);
      pec.rotation.y = s * 0.28;
    }
    rig.part(torso, GEO.box, seam, 0.006, 0.11, 0.01, 0, 0.722, 0.1 * B, false);
    for (let i = 0; i < 3; i++) {
      rig.part(torso, GEO.box, i === 1 ? trim : plate, (0.15 - i * 0.012) * B, 0.03, 0.03, 0, 0.635 - i * 0.036, 0.08 * B);
      rig.part(torso, GEO.box, seam, (0.13 - i * 0.012) * B, 0.003, 0.012, 0, 0.618 - i * 0.036, 0.094 * B, false);
    }
    rig.part(torso, GEO.box, plate, 0.21 * B, 0.2, 0.03, 0, 0.68, -0.082 * B); // sırt plakası
    rig.part(torso, GEO.box, trim, 0.012, 0.2, 0.012, 0, 0.68, -0.1 * B, false); // omurga sırtı
    rig.part(torso, GEO.taper, trim, 0.052, 0.04, 0.05, 0, 0.8, 0); // boyunluk
    rig.part(tilt, GEO.box, plate, 0.2 * B, 0.05, 0.12 * B, 0, 0.5, 0); // kalça plakası
    for (const a of [aL, aR]) {
      // İki katlı iri omuzluk, pazı plakası, eldiven ve dirseklik.
      rig.part(a.g, GEO.sphere, plate, 0.078 * sb, 0.05, 0.078 * sb, 0, 0.014, 0);
      rig.part(a.g, GEO.sphere, trim, 0.068 * sb, 0.036, 0.07 * sb, 0, -0.022, 0, false);
      rig.part(a.g, GEO.capsule, plate, ru * 1.22, Lu / 6, ru * 1.22, 0, -Lu * 0.55, 0);
      rig.part(a.fore, GEO.sphere, trim, rf * 1.35, rf * 1.2, rf * 1.35, 0, 0, 0, false);
      rig.part(a.fore, GEO.capsule, plate, rf * 1.32, Lf / 5, rf * 1.32, 0, -Lf * 0.55, 0);
      rig.part(a.fore, GEO.box, seam, rf * 0.25, Lf * 0.5, rf * 0.3, 0, -Lf * 0.55, rf * 1.3, false);
    }
    for (const l of [lL, lR]) {
      // Uyluk plakası, dizlik, baldırlık ve ayak zırhı.
      rig.part(l.g, GEO.capsule, plate, rt * 1.18, Lt / 6, rt * 1.18, 0, -Lt * 0.45, 0.004);
      rig.part(l.shin, GEO.sphere, trim, rs * 1.4, rs * 1.3, rs * 1.4, 0, 0, rs * 0.3, false);
      rig.part(l.shin, GEO.capsule, plate, rs * 1.3, Ls / 5, rs * 1.3, 0, -Ls * 0.5, 0.006);
      rig.part(l.shin, GEO.box, seam, rs * 0.25, Ls * 0.5, rs * 0.3, 0, -Ls * 0.5, rs * 1.32, false);
      rig.part(l.shin, GEO.sphere, plate, 0.046 * sb, 0.026, 0.078 * sb, 0, -Ls - 0.01, 0.026);
    }
    // Baş: miğfer, tepesinde sırt; yüzü kapatan siper ve göz yarıkları.
    // Tepesi açık miğfer: alın bandı, şakak ve ense plakaları; saç tepeden görünür.
    rig.part(head, GEO.box, plate, 0.15, 0.03, 0.03, 0, 0.118, 0.066);
    rig.part(head, GEO.box, trim, 0.154, 0.007, 0.034, 0, 0.134, 0.066, false);
    for (const s of [-1, 1]) {
      const side = rig.part(head, GEO.box, plate, 0.022, 0.1, 0.12, s * 0.073, 0.085, 0);
      side.rotation.z = s * -0.08;
      rig.part(head, GEO.box, trim, 0.024, 0.007, 0.124, s * 0.076, 0.134, 0, false);
      // Perçinler ve yanak koruyucusu.
      for (const pz of [-0.04, 0, 0.04]) rig.part(head, GEO.sphere, trim, 0.006, 0.006, 0.006, s * 0.086, 0.1, pz, false);
      const cheek = rig.part(head, GEO.box, plate, 0.03, 0.05, 0.03, s * 0.055, 0.038, 0.062);
      cheek.rotation.y = s * 0.5;
    }
    rig.part(head, GEO.box, plate, 0.14, 0.11, 0.022, 0, 0.08, -0.074);
    rig.part(head, GEO.box, trim, 0.144, 0.007, 0.026, 0, 0.134, -0.074, false);
    // Yüz siperi ve çene plakası; aralarında nefes yarıkları.
    rig.part(head, GEO.box, plate, 0.13, 0.062, 0.03, 0, 0.068, 0.07);
    rig.part(head, GEO.taper, plate, 0.062, 0.03, 0.05, 0, 0.022, 0.04);
    for (const vx of [-0.03, -0.01, 0.01, 0.03]) rig.part(head, GEO.box, seam, 0.004, 0.022, 0.006, vx, 0.05, 0.087, false);
    for (const s of [-1, 1]) rig.part(head, GEO.box, seam, 0.034, 0.008, 0.01, s * 0.03, 0.09, 0.087, false);
    rig.fuse(0.0062, 0.0015);
  }

  if (o.fur) {
    // Kürk: gövdenin ve başın üstünde kat kat teller; sırtta, omuzlarda ve kollarda gür, yüzde ve göğüste seyrek.
    const mat = furMaterial(o.fur.color, o.fur.tip, 0.05);
    rig.mats.push(mat);
    growFur(bodySkin, bodyFur, mat);
    if (headSkin) growFur(headSkin, headFur, mat);
  }

  if (o.boneFace !== undefined) {
    // Kemik maske: alnı, burnu, elmacıkları ve çeneyi örten sert plakalar; göz çukurları karanlıkta kalır.
    const bone = rig.surf(o.boneFace, 0.5);
    rig.mark();
    const ink = rig.surf(shade(o.boneFace, 0.45), 0.6);
    rig.part(head, GEO.sphere, bone, 0.054, 0.024, 0.02, 0, 0.118, 0.054, false); // alın
    rig.part(head, GEO.capsule, bone, 0.0062, 0.017, 0.006, 0, 0.086, 0.069, false).rotation.x = -0.35; // burun sırtı
    for (const s of [-1, 1]) {
      rig.part(head, GEO.sphere, bone, 0.0175, 0.0085, 0.019, s * 0.042, 0.0635, 0.044, false).rotation.z = s * 0.35; // elmacık
      rig.part(head, GEO.capsule, ink, 0.0035, 0.013, 0.004, s * 0.029, 0.1035, 0.0655, false).rotation.z = Math.PI / 2 + s * 0.25; // kaş yarığı
    }
    rig.part(jaw, GEO.sphere, bone, 0.044, 0.0125, 0.046, 0, -0.0275, 0.02, false); // çene kemiği
    for (const tx of [-0.02, -0.007, 0.007, 0.02]) rig.part(jaw, GEO.cone, bone, 0.0036, 0.01, 0.0036, tx, -0.007, 0.066 - Math.abs(tx) * 0.35, false); // sivri dişler
    rig.fuse(0.0045, 0.005);
  }

  if (o.mane) {
    // Aslan yelesi: başın çevresinde ve boynun üstünde gür, dışa kabaran tutamlar.
    const M = o.mane;
    rig.mark();
    const mA = rig.strands(M.color);
    const mB = rig.strands(M.tip);
    let seed = 991;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) {
      // Yele yüzü örtmez: önde yalnızca alnın üstünden, yanlarda kulakların ardından çıkar.
      const a = 1.2 + rnd() * (Math.PI * 2 - 2.4);
      const up = rnd();
      const t = rig.part(head, GEO.sphere, rnd() < 0.5 ? mA : mB, 0.03 + rnd() * 0.015, 0.05 + rnd() * 0.035, 0.022, Math.sin(a) * 0.08, 0.04 + up * 0.11, Math.cos(a) * 0.07 - 0.02, false);
      t.rotation.set(Math.cos(a) * 0.6, a, Math.sin(a) * 0.6);
    }
    for (let i = 0; i < 24; i++) {
      const a = Math.PI * (0.2 + rnd() * 1.6);
      const t = rig.part(torso, GEO.sphere, rnd() < 0.5 ? mA : mB, 0.035, 0.06 + rnd() * 0.03, 0.025, Math.sin(a) * 0.07, 0.8 + rnd() * 0.05, Math.cos(a) * 0.06, false);
      t.rotation.set(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5);
    }
    rig.fuse(0.0068, 0.008);
  }

  if (o.claws !== undefined) {
    // Uzun pençeler: parmakların ucundan öne ve aşağı kıvrılan sivri tırnaklar.
    const claw = rig.surf(o.claws, 0.4);
    for (const a of [aL, aR]) {
      for (const fx of [-0.016, -0.005, 0.006, 0.017]) {
        const c = rig.part(a.fore, GEO.cone, claw, 0.006, 0.06, 0.006, fx * sb, -Lf - 0.085 * sb, 0.02, false);
        c.rotation.x = Math.PI * 0.85;
      }
    }
  }

  if (o.ribs !== undefined) {
    // Dışarı çıkmış kaburgalar: göğsün iki yanında, ciğerlerin üstünde kavisli kemik çubukları.
    const bone = rig.surf(o.ribs, 0.5);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const r = rig.part(torso, GEO.capsule, bone, 0.009, 0.022, 0.009, s * 0.105 * B, 0.74 - i * 0.03, 0.035 * B, false);
        r.rotation.z = s * (1.15 - i * 0.05);
        r.rotation.y = s * 0.4;
      }
    }
  }

  if (o.skullBone !== undefined) {
    // Kafatası: tepeden alna doğru açıkta kalan kemik ve yanlara inen iki kemik şerit.
    const bone = rig.surf(o.skullBone, 0.5);
    rig.part(head, GEO.sphere, bone, 0.06, 0.03, 0.065, 0, 0.152, -0.01, false);
    for (const s of [-1, 1]) {
      const b = rig.part(head, GEO.box, bone, 0.012, 0.05, 0.05, s * 0.06, 0.12, 0, false);
      b.rotation.z = s * 0.35;
    }
  }

  if (o.stripes) {
    // Çizgili ağız: dudak köşelerinden yanaklara uzanan beyaz çizgiler, aralarında kızıllık.
    const white = rig.surf(o.stripes.color, 0.5);
    const red = rig.surf(o.stripes.accent, 0.6);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const y = 0.03 + i * 0.008;
        const st = rig.part(head, GEO.box, i % 2 ? red : white, 0.03, 0.0035, 0.004, s * 0.035, y, 0.07 - Math.abs(s) * 0.004, false);
        st.rotation.y = -s * 0.5;
      }
    }
  }

  if (o.horns !== undefined) {
    // Kıvrık boynuzlar: başın iki yanından geriye ve aşağı dolanan, uca doğru incelen bir sarmal (kapsül parçaları).
    const horn = rig.surf(o.horns, 0.55);
    rig.mark();
    const ring = rig.surf(shade(o.horns, 0.78), 0.6);
    const UP = new THREE.Vector3(0, 1, 0);
    const N = 8;
    for (const s of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const ang = t * Math.PI * 1.35;
        // Yana doğru açılarak geriye ve aşağı kıvrılır: önden bakınca da kıvrım görünür.
        pts.push(new THREE.Vector3(s * (0.06 + 0.075 * t + 0.02 * Math.sin(ang)), 0.145 + 0.045 * Math.cos(ang) - 0.035 * t, -0.01 - 0.045 * (1 - Math.cos(ang))));
      }
      for (let i = 0; i < N; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const d = b.clone().sub(a);
        const len = d.length();
        const r = 0.021 * (1 - 0.65 * (i / N));
        const seg = rig.part(head, GEO.capsule, i % 2 ? ring : horn, r, (len + r) / 4, r, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, false);
        seg.quaternion.setFromUnitVectors(UP, d.normalize());
      }
    }
    rig.fuse(0.0048, 0.006);
  }

  if (o.skeleton !== undefined) {
    // İskelet: kurulan etin tamamı gizlenir, eklemlere kemikler takılır; böylece aynı iskelet aynı hareketlerle yürür.
    root.traverse((n) => {
      if ((n as THREE.Mesh).isMesh) n.visible = false;
    });
    const bone = rig.surf(o.skeleton, 0.62);
    const shadeBone = rig.surf(shade(o.skeleton, 0.72), 0.7);
    const hollow = rig.surf(0x0c0a09, 0.9);
    // İki ucu topuzlu uzun kemik: eklemden aşağı `len` kadar uzanır.
    const long = (parent: THREE.Object3D, len: number, r: number, x = 0, z = 0) => {
      rig.part(parent, GEO.capsule, bone, r, len / 4, r, x, -len / 2, z);
      rig.part(parent, GEO.sphere, bone, r * 1.9, r * 1.6, r * 1.9, x, -r * 0.4, z, false);
      rig.part(parent, GEO.sphere, bone, r * 1.8, r * 1.5, r * 1.8, x, -len + r * 0.4, z, false);
    };
    // Omurga: leğenden boyna dizili omurlar; her birinin arkasında diken çıkıntı.
    for (let i = 0; i < 13; i++) {
      const y = 0.515 + i * 0.0235;
      rig.part(torso, GEO.sphere, bone, 0.017, 0.0105, 0.016, 0, y, -0.03, i % 3 === 0);
      rig.part(torso, GEO.box, shadeBone, 0.006, 0.008, 0.024, 0, y, -0.052, false);
    }
    // Leğen: iki kanat, kuyruk sokumu ve önde birleşen kemik.
    for (const s of [-1, 1]) {
      const wing = rig.part(tilt, GEO.sphere, bone, 0.05, 0.045, 0.02, s * 0.052, 0.525, -0.012);
      wing.rotation.set(0.25, s * -0.5, s * 0.3);
      rig.part(tilt, GEO.sphere, hollow, 0.022, 0.02, 0.022, s * 0.045, 0.512, 0.004, false);
    }
    rig.part(tilt, GEO.box, bone, 0.03, 0.05, 0.02, 0, 0.5, -0.03, false);
    rig.part(tilt, GEO.box, bone, 0.05, 0.016, 0.016, 0, 0.482, 0.024, false);
    // Kaburga kafesi: omurgadan çıkıp öne kıvrılan on çift kaburga; üsttekiler göğüs kemiğine bağlanır.
    const ribGeo = new THREE.TorusGeometry(1, 0.085, 6, 18, Math.PI * 1.02);
    for (let i = 0; i < 10; i++) {
      const y = 0.778 - i * 0.0185;
      const w = 0.088 + Math.sin(((i + 1) / 10) * Math.PI) * 0.034; // ortada en geniş
      const depth = 0.058 + Math.sin(((i + 0.5) / 10) * Math.PI) * 0.02;
      for (const s of [-1, 1]) {
        const rib = rig.part(torso, ribGeo, i % 2 ? shadeBone : bone, w, w, depth, 0, y, 0.006, false);
        // Yarım halka yatay düzleme yatırılır ve bir yana bakar; uçlar hafifçe aşağı eğilir.
        rib.rotation.set(Math.PI / 2 + 0.22, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2, 'ZXY');
        rib.castShadow = true;
      }
    }
    rig.part(torso, GEO.box, bone, 0.022, 0.12, 0.012, 0, 0.71, 0.07, false); // göğüs kemiği
    for (const s of [-1, 1]) {
      const clav = rig.part(torso, GEO.capsule, bone, 0.0085, 0.036, 0.0085, s * 0.075, 0.782, 0.04, false); // köprücük
      clav.rotation.set(0.3, 0, s * 1.35);
      const blade = rig.part(torso, GEO.cone, shadeBone, 0.045, 0.08, 0.008, s * 0.085, 0.72, -0.058, false); // kürek kemiği
      blade.rotation.set(Math.PI, 0, s * -0.25);
    }
    // Kollar: pazı kemiği, ön kolda yan yana iki kemik, uzun parmaklı el.
    for (const [a, s] of [
      [aL, -1],
      [aR, 1],
    ] as const) {
      long(a.g, Lu, 0.0125);
      long(a.fore, Lf, 0.008, s * 0.009, 0);
      long(a.fore, Lf, 0.0065, s * -0.009, 0.004);
      rig.part(a.fore, GEO.box, bone, 0.03, 0.022, 0.014, 0, -Lf - 0.012, 0, false);
      for (let f = 0; f < 4; f++) {
        const fin = rig.part(a.fore, GEO.capsule, bone, 0.0036, 0.0125, 0.0036, (f - 1.5) * 0.0085, -Lf - 0.05, 0.004, false);
        fin.rotation.x = 0.25;
      }
      const thumb = rig.part(a.fore, GEO.capsule, bone, 0.0036, 0.009, 0.0036, s * -0.02, -Lf - 0.03, 0.012, false);
      thumb.rotation.set(-0.5, 0, s * -0.5);
    }
    // Bacaklar: uyluk kemiği, diz kapağı, kaval ve baldır kemiği, ayak tarağı ve parmaklar.
    for (const l of [lL, lR]) {
      long(l.g, Lt, 0.0155);
      rig.part(l.shin, GEO.sphere, bone, 0.016, 0.016, 0.012, 0, 0.004, 0.02, false);
      long(l.shin, Ls, 0.011, 0.006, 0);
      long(l.shin, Ls, 0.006, -0.014, -0.006);
      rig.part(l.shin, GEO.box, bone, 0.034, 0.018, 0.05, 0, -Ls - 0.012, 0.012, false);
      for (let t = 0; t < 4; t++) rig.part(l.shin, GEO.capsule, bone, 0.0045, 0.012, 0.0045, (t - 1.5) * 0.0095, -Ls - 0.018, 0.062, false).rotation.x = Math.PI / 2;
    }
    // Kafatası: kubbe, elmacıklar, karanlık göz ve burun çukurları, dişli üst çene; alt çene ayrı döner.
    rig.part(head, GEO.sphere, bone, 0.07, 0.078, 0.078, 0, 0.088, -0.006);
    rig.part(head, GEO.box, bone, 0.092, 0.03, 0.05, 0, 0.05, 0.036, false);
    for (const s of [-1, 1]) {
      rig.part(head, GEO.sphere, hollow, 0.021, 0.022, 0.014, s * 0.03, 0.084, 0.062, false);
      rig.part(head, GEO.sphere, bone, 0.02, 0.012, 0.014, s * 0.05, 0.058, 0.05, false); // elmacık
      if (glowMat) rig.part(head, GEO.sphere, glowMat, 0.007, 0.007, 0.004, s * 0.03, 0.084, 0.064, false);
    }
    rig.part(head, GEO.cone, hollow, 0.011, 0.024, 0.008, 0, 0.056, 0.072, false);
    for (let t = 0; t < 7; t++) rig.part(head, GEO.box, bone, 0.0085, 0.016, 0.006, (t - 3) * 0.011, 0.027, 0.064 - Math.abs(t - 3) * 0.004, false);
    rig.part(jaw, GEO.box, bone, 0.082, 0.02, 0.07, 0, -0.045, 0.036, false);
    for (const s of [-1, 1]) rig.part(jaw, GEO.box, bone, 0.012, 0.05, 0.022, s * 0.041, -0.02, 0.006, false);
    for (let t = 0; t < 7; t++) rig.part(jaw, GEO.box, bone, 0.0085, 0.014, 0.006, (t - 3) * 0.011, -0.03, 0.066 - Math.abs(t - 3) * 0.004, false);
    // Boyun omurları.
    for (let i = 0; i < 3; i++) rig.part(torso, GEO.sphere, bone, 0.014, 0.01, 0.014, 0, 0.822 + i * 0.016, -0.02, false);
  }

  return {
    root,
    tilt,
    chest,
    torso,
    head,
    jaw,
    jawRest,
    armL: aL.g,
    armR: aR.g,
    foreL: aL.fore,
    foreR: aR.fore,
    legL: lL.g,
    legR: lR.g,
    shinL: lL.shin,
    shinR: lR.shin,
    ankleL: lL.ankle,
    ankleR: lR.ankle,
    nape,
    eyes,
    eyeWound: wound,
    footL: lL.foot,
    footR: lR.foot,
    handL: aL.hand,
    handR: aR.hand,
    brows,
    mood,
    wings,
    hairTail,
    hair: hairRoot,
    mats: rig.mats,
    skeletons,
    skinMat,
    armMat,
    height,
  };
}

/** Yüz ifadesi: kaşlar kızınca (`m` > 0) içe doğru çatılır, canı yanınca ya da kederlenince (`m` < 0) iç uçları kalkar. */
export function setMood(h: Humanoid, m: number, k: number) {
  h.brows.forEach((b, i) => {
    const s = i === 0 ? -1 : 1;
    b.rotation.z = lerp(b.rotation.z, s * 0.5 * m, k);
    b.position.y = lerp(b.position.y, (b.userData.y as number) - 0.0062 * Math.max(-0.6, m), k);
    b.position.x = lerp(b.position.x, s * (0.0265 - 0.0035 * Math.max(0, m)), k);
  });
}

/** Kanatlar: `open` 0 sırtta katlı, 1 iki yana açık; `flap` -1..1 çırpış. */
export function setWings(h: Humanoid, open: number, flap: number, k: number) {
  h.wings.forEach((w, i) => {
    const s = i === 0 ? -1 : 1;
    w.rotation.y = lerp(w.rotation.y, s * lerp(1.22, 0.12, open), k);
    w.rotation.z = lerp(w.rotation.z, s * (lerp(-0.62, 0.05, open) + flap * 0.62 * open), k);
    w.rotation.x = lerp(w.rotation.x, lerp(0.1, -0.12, open) - flap * 0.18 * open, k);
    w.scale.setScalar(lerp(w.scale.x, lerp(0.72, 1, open), k));
  });
}

export interface BendOverride {
  elbowL?: number;
  elbowR?: number;
  kneeL?: number;
  kneeR?: number;
  ankleL?: number;
  ankleR?: number;
}

/**
 * Dirsek ve dizleri, omuz/kalça açılarından doğal görünecek şekilde büker.
 * Bacak geriye giderken diz kırılır; kol kalktıkça dirsek hafifçe bükülür.
 */
export function autoBend(h: Humanoid, k: number, o: BendOverride = {}) {
  const knee = (r: number) => 0.06 + Math.max(0, r) * 1.1 + Math.max(0, -r) * 0.3;
  const elbow = (r: number) => -(0.18 + Math.min(1.2, Math.abs(r)) * 0.35);
  h.shinL.rotation.x = lerp(h.shinL.rotation.x, o.kneeL ?? knee(h.legL.rotation.x), k);
  h.shinR.rotation.x = lerp(h.shinR.rotation.x, o.kneeR ?? knee(h.legR.rotation.x), k);
  h.foreL.rotation.x = lerp(h.foreL.rotation.x, o.elbowL ?? elbow(h.armL.rotation.x), k);
  h.foreR.rotation.x = lerp(h.foreR.rotation.x, o.elbowR ?? elbow(h.armR.rotation.x), k);
  // Ayak bileği, bacağın eğimini dengeler: taban yere yakın açıda kalır, havadaki ayağın ucu sarkar.
  const ankle = (leg: number, shin: number) => Math.max(-0.55, Math.min(0.5, -(leg + shin) * 0.6));
  h.ankleL.rotation.x = lerp(h.ankleL.rotation.x, o.ankleL ?? ankle(h.legL.rotation.x, h.shinL.rotation.x), k);
  h.ankleR.rotation.x = lerp(h.ankleR.rotation.x, o.ankleR ?? ankle(h.legR.rotation.x, h.shinR.rotation.x), k);
}

/** Gövdeyi öne (artı) ya da geriye eğer: hafif eğilmede sırt bükülür, yatarken bütün gövde döner. */
export function setLean(h: Humanoid, x: number, k: number) {
  const q = splitLean(x);
  h.tilt.rotation.x = lerp(h.tilt.rotation.x, q.hip, k);
  h.chest.rotation.x = lerp(h.chest.rotation.x, q.chest, k);
}

/** Yürüyüşün bıraktığı leğen kaymasını ve bacak yatıklığını sıfırlar (`y`: istenen leğen yüksekliği). */
export function settleHips(h: Humanoid, k: number, y = 0) {
  h.tilt.position.y = lerp(h.tilt.position.y, y, k);
  h.tilt.position.x = lerp(h.tilt.position.x, 0, k);
  h.legL.rotation.z = lerp(h.legL.rotation.z, 0, k);
  h.legR.rotation.z = lerp(h.legR.rotation.z, 0, k);
}

/** Omuz çizgisini kalçaya göre döndürür (`twist`) ve gövdeyi yana yatırır (`bank`): dönüş kalçadan omza doğru büyür. */
export function setTwist(h: Humanoid, twist: number, bank: number, k: number) {
  h.tilt.rotation.y = lerp(h.tilt.rotation.y, twist * 0.35, k);
  h.chest.rotation.y = lerp(h.chest.rotation.y, twist * 0.72, k);
  h.tilt.rotation.z = lerp(h.tilt.rotation.z, bank, k);
  h.chest.rotation.z = lerp(h.chest.rotation.z, -bank * 0.35, k);
}

/**
 * Yürüyüş/koşu pozunu gövdeye uygular: bacaklar, bilekler, leğen, omurga ve (istenirse) kollar.
 * `lean` ek öne eğilme, `bank` dönüşün içine yatma. Baş, gövdenin dönüşünü dengeleyip ileri bakar.
 */
export function applyGait(h: Humanoid, g: GaitPose, k: number, o: { arms?: boolean; lean?: number; bank?: number } = {}) {
  const q = splitLean(g.lean + (o.lean ?? 0));
  const bank = o.bank ?? 0;
  h.tilt.position.y = lerp(h.tilt.position.y, g.y, k);
  // Gövde yerden (iki ayağın arasından) yatar; leğenin yana yatması kalçayı savurmasın diye geri alınır.
  h.tilt.position.x = lerp(h.tilt.position.x, g.x + g.roll * 0.5, k);
  h.tilt.rotation.x = lerp(h.tilt.rotation.x, q.hip, k);
  h.tilt.rotation.y = lerp(h.tilt.rotation.y, g.yaw, k);
  h.tilt.rotation.z = lerp(h.tilt.rotation.z, g.roll + bank, k);
  h.chest.rotation.x = lerp(h.chest.rotation.x, q.chest, k);
  h.chest.rotation.y = lerp(h.chest.rotation.y, g.chestYaw, k);
  h.chest.rotation.z = lerp(h.chest.rotation.z, g.chestRoll - bank * 0.3, k);
  // Bacak açıları yere göredir: leğenin eğimi geri alınır, yoksa ayak yere gömülür.
  h.legL.rotation.x = lerp(h.legL.rotation.x, g.legL - q.hip, k);
  h.legR.rotation.x = lerp(h.legR.rotation.x, g.legR - q.hip, k);
  h.legL.rotation.z = lerp(h.legL.rotation.z, -g.roll, k);
  h.legR.rotation.z = lerp(h.legR.rotation.z, -g.roll, k);
  h.shinL.rotation.x = lerp(h.shinL.rotation.x, g.kneeL, k);
  h.shinR.rotation.x = lerp(h.shinR.rotation.x, g.kneeR, k);
  h.ankleL.rotation.x = lerp(h.ankleL.rotation.x, g.ankleL, k);
  h.ankleR.rotation.x = lerp(h.ankleR.rotation.x, g.ankleR, k);
  if (o.arms === false) return;
  h.armL.rotation.x = lerp(h.armL.rotation.x, g.armL, k);
  h.armR.rotation.x = lerp(h.armR.rotation.x, g.armR, k);
  h.armL.rotation.z = lerp(h.armL.rotation.z, -0.09, k);
  h.armR.rotation.z = lerp(h.armR.rotation.z, 0.09, k);
  h.foreL.rotation.x = lerp(h.foreL.rotation.x, g.elbowL, k);
  h.foreR.rotation.x = lerp(h.foreR.rotation.x, g.elbowR, k);
}

export function disposeHumanoid(h: Humanoid) {
  for (const m of h.mats) m.dispose();
  for (const k of h.skeletons) k.dispose();
}
