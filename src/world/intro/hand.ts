import * as THREE from 'three';
import { Clay, SKIN_AO, cached } from '../../enemies/anatomy';
import { Rig } from '../../enemies/humanoid';
import { sculptLater, whenSculpted } from '../../core/sdf';

/**
 * Duvardan, tavandan çıkan dev eli: dirseğe kadar kol, el ve beş parmak. Her boğum ayrı bükülür.
 * Ölçüler devin boyuna göredir (boy = 1). Kol +Z'ye uzanır, avuç −Y'ye bakar, başparmak +X yanındadır.
 */
const FORE = 0.205;
const PALM = 0.05;
/** Parmakların avuçtaki yeri (x), boyu, kalınlığı ve yontulurkenki açıklığı: işaret, orta, yüzük, serçe. */
const FINGERS = [
  { x: 0.0182, l: 0.97, r: 0.0064, a: 0.2 },
  { x: 0.006, l: 1.08, r: 0.0067, a: 0.05 },
  { x: -0.0062, l: 1.0, r: 0.0063, a: -0.11 },
  { x: -0.0176, l: 0.8, r: 0.0055, a: -0.29 },
];
/** Üç boğumun boyu. */
const BONE = [0.031, 0.021, 0.017];
const THUMB = [0.03, 0.024];
/** Kolun dirsekten parmak ucuna boyu. */
export const HAND_LEN = FORE + PALM + 0.069;

const PALM_Z = FORE + PALM;
const THUMB_AT = new THREE.Vector3(0.0165, -0.005, FORE + 0.014);
const THUMB_DIR = new THREE.Vector3(0.66, -0.2, 0.72).normalize();

function handSkin() {
  return cached('intro-hand', () => {
    const c = new Clay().on(0, 1);
    // Ön kol: dirseğe doğru kalınlaşan kaslar, bileğe doğru incelen kirişler.
    c.limb([0, 0, -0.03], [0, 0, FORE * 0.55], 0.032, 0.027, 0.02);
    c.limb([0, 0, FORE * 0.5], [0, 0, FORE - 0.008], 0.026, 0.0175, 0.016);
    c.limb([0.014, 0.008, 0.0], [0.006, 0.004, FORE * 0.72], 0.02, 0.011, 0.014);
    c.limb([-0.015, 0.004, 0.0], [-0.008, 0.002, FORE * 0.66], 0.019, 0.01, 0.014);
    c.limb([0.002, -0.015, 0.01], [0.002, -0.006, FORE * 0.8], 0.017, 0.007, 0.012);
    for (const x of [-0.007, 0.001, 0.008]) c.limb([x, 0.013, FORE * 0.55], [x * 0.9, 0.0135, FORE - 0.012], 0.0042, 0.003, 0.005);
    c.on(1, 0);
    c.limb([0, 0, FORE - 0.016], [0, 0, FORE + 0.008], 0.0172, 0.0185, 0.01);
    c.ball(-0.0165, 0.007, FORE - 0.006, 0.0062, 0.0062, 0.0075, 0.007); // bilek kemiği
    c.box(0.0006, 0.001, FORE + PALM * 0.52, 0.0225, 0.0088, 0.027, 0.011);
    c.ball(0.0135, -0.006, FORE + 0.02, 0.0115, 0.0088, 0.018, 0.009); // başparmak yastığı
    c.ball(-0.015, -0.0055, FORE + 0.022, 0.0085, 0.008, 0.02, 0.009);
    c.ball(0.001, -0.016, FORE + 0.031, 0.012, 0.006, 0.014, 0.008, { sub: true }); // avuç çukuru
    for (const f of FINGERS) {
      // Elin sırtındaki kirişler ve yumruk kemikleri.
      c.limb([f.x * 0.5, 0.0088, FORE + 0.006], [f.x, 0.0096, PALM_Z - 0.003], 0.0022, 0.0028, 0.004);
      c.ball(f.x, 0.006, PALM_Z - 0.001, f.r * 1.12, f.r * 0.95, f.r * 1.2, 0.005);
    }
    FINGERS.forEach((f, i) => {
      // Parmak kendi ekseninde yontulur: kökünden `a` kadar yana açıktır ki komşusuna kaynamasın.
      const own = new THREE.Matrix4().makeTranslation(f.x, 0, PALM_Z).multiply(new THREE.Matrix4().makeRotationY(f.a));
      let z = 0;
      BONE.forEach((b, j) => {
        const L = b * f.l;
        const r0 = f.r * (1 - j * 0.09);
        c.on(2 + i * 3 + j, 0, own);
        c.limb([0, 0, z + 0.001], [0, 0, z + L], r0 * 0.97, r0 * (j === 2 ? 0.78 : 0.9), 0.003);
        // Boğumlar kemikli, araları etli.
        if (j < 2) c.ball(0, 0.0009, z + L, r0 * 0.96, r0 * 0.9, r0 * 1.15, 0.004);
        c.ball(0, -r0 * 0.42, z + L * 0.5, r0 * 0.74, r0 * 0.6, L * 0.4, 0.004);
        z += L;
      });
      c.on(1, 0);
    });
    const a = THUMB_AT.clone();
    THUMB.forEach((L, j) => {
      const b = a.clone().addScaledVector(THUMB_DIR, L);
      const r = 0.0088 - j * 0.0012;
      c.on(14 + j, 0);
      c.limb([a.x, a.y, a.z], [b.x, b.y, b.z], r, r * 0.84, 0.005);
      c.ball(b.x, b.y, b.z, r * 0.86, r * 0.86, r * 0.86, 0.003);
      a.copy(b);
    });
    return sculptLater(c.prims, { cell: 0.0022, joints: 0.003, ao: 0.85, aoSize: 0.008, aoTint: SKIN_AO });
  });
}

export interface HandPose {
  /** Parmakların kapanışı: 0 gergin açık, 1 yumruk. */
  curl: number;
  /** Parmak aralığı. */
  spread: number;
  /** Bileğin avuca doğru bükülmesi (radyan). */
  wrist: number;
  /** Bileğin yana kırılması. */
  yaw?: number;
}

/** Bükülebilen dev eli. `root`un +Z'si kolun uzandığı yöndür. */
export class GiantHand {
  readonly root = new THREE.Group();
  private readonly bones: THREE.Object3D[] = [];
  private readonly rig: Rig;
  private readonly skeleton: THREE.Skeleton;
  private readonly tremor = Math.random() * 9;
  private horn: THREE.Material | null = null;

  /** `scale`: elin sahibi devin boyu (m). `muscle` verilirse ön kol derisizdir. */
  constructor(scene: THREE.Object3D, readonly scale: number, skin: number, muscle?: number) {
    this.rig = new Rig(scale);
    const at = (parent: THREE.Object3D, x: number, y: number, z: number) => {
      const o = new THREE.Object3D();
      o.position.set(x, y, z);
      parent.add(o);
      this.bones.push(o);
      return o;
    };
    const fore = at(this.root, 0, 0, 0);
    const palm = at(fore, 0, 0, FORE);
    for (const f of FINGERS) {
      let p = at(palm, f.x, 0, PALM);
      p.rotation.y = f.a;
      p = at(p, 0, 0, BONE[0] * f.l);
      p = at(p, 0, 0, BONE[1] * f.l);
      this.nail(p, f.r * 0.5, f.r * 0.6, BONE[2] * f.l * 0.62, BONE[2] * f.l * 0.36);
    }
    const t = at(palm, THUMB_AT.x, THUMB_AT.y, THUMB_AT.z - FORE);
    const tip = at(t, THUMB_DIR.x * THUMB[0], THUMB_DIR.y * THUMB[0], THUMB_DIR.z * THUMB[0]);
    const nail = this.nail(tip, 0.0046, 0.0058, 0, 0.0066);
    nail.position.copy(THUMB_DIR).multiplyScalar(THUMB[1] * 0.78).add(new THREE.Vector3(0.0022, 0.0052, 0));
    nail.rotation.set(0.12, Math.atan2(THUMB_DIR.x, THUMB_DIR.z), -0.35, 'YXZ');
    const mats = [this.rig.surf(skin, 0.56, { flesh: 1 }), muscle === undefined ? this.rig.surf(skin, 0.58, { flesh: 1 }) : this.rig.fiber(muscle)];
    const mesh = new THREE.SkinnedMesh(handSkin(), mats);
    // Yontma duruşu: kemiklerin köke göre yerleri ve açıklıkları.
    this.root.updateMatrixWorld(true);
    const rest = this.bones.map((b) => b.matrixWorld.clone().invert());
    this.root.scale.setScalar(scale);
    this.skeleton = new THREE.Skeleton(this.bones as THREE.Bone[], rest);
    mesh.bind(this.skeleton, new THREE.Matrix4());
    mesh.frustumCulled = false;
    // Yüzey yontulmadan çizilmez: boş geometri çizilemez.
    mesh.visible = false;
    whenSculpted(mesh.geometry, () => (mesh.visible = true));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    this.root.add(mesh);
    scene.add(this.root);
  }

  /** Tırnak: parmak ucunun sırtında hafif bombeli, parlak bir levha. */
  private nail(bone: THREE.Object3D, y: number, half: number, z: number, len: number) {
    if (!this.horn) {
      // Düz malzeme: ten dokusu, levhada olmayan yontu verisini ister.
      this.horn = new THREE.MeshStandardMaterial({ color: 0xc79f8a, roughness: 0.34, metalness: 0, envMapIntensity: 0.6 });
      this.rig.mats.push(this.horn as never);
    }
    const m = new THREE.Mesh(nailGeo, this.horn);
    m.scale.set(half, 0.0019, len);
    m.position.set(0, y, z);
    m.rotation.x = 0.1;
    m.castShadow = true;
    bone.add(m);
    return m;
  }

  /** Kolun boyu (m). */
  get length() {
    return HAND_LEN * this.scale;
  }

  /** `t`: titreme için geçen süre. Parmaklar aynı anda değil, serçeden işarete doğru dalga dalga kapanır. */
  pose(p: HandPose, t: number) {
    const q = this.bones;
    q[1].rotation.set(p.wrist, p.yaw ?? 0, 0);
    for (let i = 0; i < 4; i++) {
      const w = Math.sin(t * 7 + i * 1.7 + this.tremor) * 0.05 * (1 - p.curl);
      const c = Math.max(0, Math.min(1, p.curl * 1.24 - (3 - i) * -0.02 - i * 0.07)) + w;
      q[2 + i * 3].rotation.set(-0.16 * (1 - p.curl) + c * 1.35, FINGERS[i].a * p.spread, 0);
      q[3 + i * 3].rotation.x = 0.22 + c * 1.5;
      q[4 + i * 3].rotation.x = 0.14 + c * 0.95;
    }
    q[14].rotation.set(0.1 + p.curl * 0.55, 0.28 * p.spread - p.curl * 0.95, 0);
    q[15].rotation.set(p.curl * 0.3, -0.08 - p.curl * 0.85, 0);
  }

  /** Kolu `tip` noktasına `axis` yönünde uzatır; elin sırtı `back` yönüne bakar. */
  aim(tip: THREE.Vector3, axis: THREE.Vector3, back: THREE.Vector3) {
    Z.copy(axis).normalize();
    X.crossVectors(back, Z).normalize();
    Y.crossVectors(Z, X);
    this.root.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    this.root.position.copy(tip).addScaledVector(Z, -this.length);
  }

  dispose() {
    this.root.removeFromParent();
    for (const m of this.rig.mats) m.dispose();
    this.skeleton.dispose();
  }
}

const nailGeo = new THREE.SphereGeometry(1, 12, 8);
const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const M = new THREE.Matrix4();
