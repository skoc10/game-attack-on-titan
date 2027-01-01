import * as THREE from 'three';
import type { Game } from '../../game';
import { cobbleSurface, masonryMaterial, stoneSurface, woodMaterial } from '../../core/masonry';
import { mulberry32 } from '../../core/rng';
import { KIND } from '../../systems/fxRules';
import { frame, offset, sampledTrack, type Frame, type Track } from './track';

/** Tünelin ölçüleri (m): yarı genişlik, kemerin başladığı yükseklik. */
export const TUNNEL = { half: 3.3, spring: 2.1, y: 2600 } as const;
const DS = 0.55;
const BACK = 16;
const TAIL = 14;
const TORCH_EVERY = 12.5;

const p = new THREE.Vector3();
const q = new THREE.Vector3();

interface Torch {
  at: THREE.Vector3;
  s: number;
}

/** Kesit: sol dipten başlayıp kemerin üstünden sağ dibe; her noktada yer (sağ, yukarı) ve içe bakan normal. */
function profile() {
  const out: { x: number; y: number; nx: number; ny: number; v: number }[] = [];
  const { half, spring } = TUNNEL;
  for (let i = 0; i <= 3; i++) out.push({ x: -half, y: (spring * i) / 3, nx: 1, ny: 0, v: 0 });
  for (let i = 1; i < 16; i++) {
    const a = Math.PI - (i / 16) * Math.PI;
    out.push({ x: Math.cos(a) * half, y: spring + Math.sin(a) * half, nx: -Math.cos(a), ny: -Math.sin(a), v: 0 });
  }
  for (let i = 3; i >= 0; i--) out.push({ x: half, y: (spring * i) / 3, nx: -1, ny: 0, v: 0 });
  for (let i = 1; i < out.length; i++) out[i].v = out[i - 1].v + Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y);
  return out;
}

/** Yapı parçalarını tek yüzeyde toplar: köşe, normal, doku ve meşale ışığı. */
class Mason {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly uv: number[] = [];
  private readonly glow: number[] = [];
  private readonly idx: number[] = [];

  constructor(private readonly light: (at: THREE.Vector3, n: THREE.Vector3, out: number[]) => void) {}

  get count() {
    return this.pos.length / 3;
  }

  vert(at: THREE.Vector3, n: THREE.Vector3, u: number, v: number) {
    this.pos.push(at.x, at.y, at.z);
    this.nor.push(n.x, n.y, n.z);
    this.uv.push(u, v);
    this.light(at, n, this.glow);
  }

  /** `rows`×`cols` köşelik örgüyü üçgenler; yüzü normale bakar. */
  grid(base: number, rows: number, cols: number, flip = false) {
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols - 1; c++) {
        const a = base + r * cols + c;
        const b = a + cols;
        if (flip) this.idx.push(a, a + 1, b, a + 1, b + 1, b);
        else this.idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
  }

  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.glow, 3));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.frustumCulled = false;
    return m;
  }
}

/** Meşale ışığını yüzeye işleyen malzeme eki: tek ve çift sıradaki meşaleler ayrı titrer, üçüncü kanal çıkıştan sızan gündür. */
function torchLit(m: THREE.MeshLambertMaterial, flick: { value: THREE.Vector2 }, key: string) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    before.call(m, sh, r);
    sh.uniforms.uFlick = flick;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aGlow;\nvarying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec2 uFlick;\nvarying vec3 vGlow;')
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 tv = normalize( vViewPosition );
          float facing = 0.55 + 0.45 * abs( dot( normal, tv ) );
          outgoingLight += diffuseColor.rgb * ( vec3( 1.0, 0.5, 0.19 ) * dot( vGlow.xy, uFlick ) * facing + vec3( 0.75, 0.88, 1.0 ) * vGlow.z );
        }
        #include <opaque_fragment>`,
      );
  };
  const old = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${old}|torch${key}`;
  return m;
}

/**
 * Eski Sarnıç: şehrin altındaki kaçış tüneli. Dünyanın çok üstünde, kimsenin görmediği bir yerde kurulur;
 * meşale ışığı yüzeylere işlenir, böylece sahneye yeni ışık eklenmez.
 */
export class Tunnel {
  readonly group = new THREE.Group();
  readonly track: Track;
  private readonly torches: Torch[] = [];
  private readonly flick = { value: new THREE.Vector2(1, 1) };
  private readonly door: THREE.Mesh;
  private t = 0;

  constructor(private readonly game: Game, x: number, z: number, len: number) {
    const rnd = mulberry32(Math.floor(Math.random() * 1e9));
    const ph = rnd() * 6;
    const pts: Frame[] = [];
    const at = { x, y: TUNNEL.y, z };
    const n = Math.ceil((BACK + len + TAIL) / DS);
    for (let i = 0; i <= n; i++) {
      const s = -BACK + i * DS;
      const yaw = Math.sin(s * 0.036 + ph) * 0.42 + Math.sin(s * 0.081 + ph * 2) * 0.17;
      pts.push({ ...at, yaw });
      at.x += Math.sin(yaw) * DS;
      at.z += Math.cos(yaw) * DS;
      // Girişte aşağı iner, çıkışta yükselir.
      at.y += (s < 0 ? -0.24 : s > len - 16 ? 0.1 : -0.012) * DS;
    }
    this.track = sampledTrack(pts, -BACK, DS, len);
    const f = frame();
    for (let s = -8, i = 0; s < len + 6; s += TORCH_EVERY, i++) {
      this.track.at(s, f);
      this.torches.push({ at: offset(f, (i % 2 ? 1 : -1) * (TUNNEL.half - 0.34), 2.35, 0, new THREE.Vector3()), s });
    }
    const end = this.track.at(len + TAIL - 1.2, frame());
    const day = offset(end, 0, 2.4, 0, new THREE.Vector3());
    const light = (a: THREE.Vector3, nn: THREE.Vector3, out: number[]) => {
      const sum = [0, 0];
      this.torches.forEach((t, i) => {
        const d2 = a.distanceToSquared(t.at);
        if (d2 > 300) return;
        const d = Math.sqrt(d2);
        const nl = ((t.at.x - a.x) * nn.x + (t.at.y - a.y) * nn.y + (t.at.z - a.z) * nn.z) / Math.max(0.05, d);
        // Duvara çok yakın meşale duvarı yakmasın diye pay yumuşatılır.
        sum[i % 2] += (Math.max(0, nl * 0.82 + 0.18) * 15) / (1.5 + d2 * 0.5);
      });
      const dd = a.distanceTo(day);
      out.push(sum[0], sum[1], dd < 28 ? 4 * (1 - dd / 28) ** 2 : 0);
    };

    // Duvar ve kemer.
    const wall = new Mason(light);
    const prof = profile();
    const nv = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      const fr = pts[i];
      const c = Math.cos(fr.yaw);
      const sn = Math.sin(fr.yaw);
      for (const r of prof) {
        // Taşlar yerinden oynamış: yüzey hafifçe dalgalıdır.
        const bump = Math.sin(i * 0.9 + r.v * 2.3) * 0.03 + Math.sin(i * 0.37 - r.v * 1.1) * 0.05;
        offset(fr, r.x - r.nx * bump, r.y - r.ny * bump, 0, p);
        nv.set(-c * r.nx, r.ny, sn * r.nx);
        wall.vert(p, nv, (i * DS) / 3.2, r.v / 3.2);
      }
    }
    wall.grid(0, n + 1, prof.length);
    // Kemer kaburgaları: her 6 metrede bir, duvardan taşan taş kuşak.
    for (let s = -BACK + 3; s < len + TAIL - 2; s += 6) {
      for (const [inset0, inset1, ds0, ds1, nx] of [
        [0.02, 0.3, -0.34, -0.34, -1],
        [0.3, 0.3, -0.34, 0.34, 0],
        [0.3, 0.02, 0.34, 0.34, 1],
      ] as const) {
        const base = wall.count;
        for (const [inset, ds, v] of [[inset0, ds0, 0], [inset1, ds1, 0.25]] as const) {
          this.track.at(s, f);
          const c = Math.cos(f.yaw);
          const sn = Math.sin(f.yaw);
          for (const r of prof) {
            offset(f, r.x + r.nx * inset, r.y + r.ny * inset, ds, p);
            if (nx === 0) nv.set(-c * r.nx, r.ny, sn * r.nx);
            else nv.set(sn * nx, 0, c * nx);
            wall.vert(p, nv, v + s * 0.13, r.v / 2.2);
          }
        }
        wall.grid(base, 2, prof.length);
      }
    }
    const stone = torchLit(masonryMaterial(stoneSurface(), { color: new THREE.Color(0.44, 0.42, 0.4), bump: 1.7, mud: 0, streaks: 0.75, wash: 0.55, gain: 0.95 }), this.flick, 'w');
    stone.side = THREE.DoubleSide;
    this.group.add(wall.mesh(stone));

    // Zemin: ıslak kaldırım, ortasında su oluğu.
    const floor = new Mason(light);
    const W = [-1, -0.62, -0.24, -0.16, 0, 0.16, 0.24, 0.62, 1];
    const D = [0.05, 0.02, 0, -0.1, -0.12, -0.1, 0, 0.02, 0.05];
    nv.set(0, 1, 0);
    for (let i = 0; i <= n; i++) W.forEach((w, k) => floor.vert(offset(pts[i], w * (TUNNEL.half + 0.05), D[k], 0, p), nv, (w * TUNNEL.half) / 2.6, (i * DS) / 2.6));
    floor.grid(0, n + 1, W.length, true);
    const ground = torchLit(masonryMaterial(cobbleSurface(), { color: new THREE.Color(0.3, 0.29, 0.28), bump: 1.6, mud: 0, wash: 0.5 }), this.flick, 'f');
    ground.side = THREE.DoubleSide;
    this.group.add(floor.mesh(ground));
    const water = new Mason(light);
    for (let i = 0; i <= n; i++) for (const w of [-0.6, 0.6]) water.vert(offset(pts[i], w, -0.07, 0, p), nv, w, (i * DS) / 2);
    water.grid(0, n + 1, 2, true);
    const wet = new THREE.MeshPhongMaterial({ color: 0x07090a, specular: 0x6a5238, shininess: 90, side: THREE.DoubleSide });
    this.group.add(water.mesh(wet));

    // Yan borular: duvarların dibindeki karanlık ağızlar. Ellerin nereden çıkacağı belli olmaz.
    const dark = new THREE.MeshBasicMaterial({ color: 0x010101 });
    const lip = torchLit(masonryMaterial(stoneSurface(0.6, 0.2), { color: new THREE.Color(0.8, 0.76, 0.7), bump: 1.4 }), this.flick, 'l');
    for (let s = 6; s < len; s += 7 + rnd() * 6) {
      const side = rnd() < 0.5 ? -1 : 1;
      const r = 0.62 + rnd() * 0.28;
      this.track.at(s, f);
      const ring = new THREE.TorusGeometry(r, 0.13, 6, 20);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(r, 20), dark);
      offset(f, side * (TUNNEL.half - 0.07), 0.35 + r, 0, p);
      // Ağız tünelin içine bakar.
      const yaw = f.yaw + (side * Math.PI) / 2;
      hole.position.copy(p);
      hole.rotation.y = yaw;
      this.group.add(hole);
      const g: number[] = [];
      const e = new THREE.Euler(0, yaw, 0);
      const P = ring.attributes.position;
      const N = ring.attributes.normal;
      for (let i = 0; i < P.count; i++) light(q.fromBufferAttribute(P, i).applyEuler(e).add(p), nv.fromBufferAttribute(N, i).applyEuler(e), g);
      ring.setAttribute('aGlow', new THREE.Float32BufferAttribute(g, 3));
      const m = new THREE.Mesh(ring, lip);
      m.position.copy(p);
      m.rotation.y = yaw;
      this.group.add(m);
    }

    // Meşaleler.
    const iron = new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.3 });
    const wood = woodMaterial(0x4a3018);
    const halo = new THREE.SpriteMaterial({ map: haloTexture(), color: 0xff8a34, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55, fog: false });
    for (const t of this.torches) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.62, 7), wood);
      stick.position.copy(t.at).y -= 0.36;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.06, 0.14, 9, 1, true), iron);
      cup.position.copy(t.at).y -= 0.06;
      const sp = new THREE.Sprite(halo);
      sp.position.copy(t.at).y += 0.1;
      sp.scale.setScalar(2.5);
      this.group.add(stick, cup, sp);
    }

    // Çıkış: gün ışığı.
    this.door = new THREE.Mesh(new THREE.CircleGeometry(TUNNEL.half * 1.5, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.7, 2.8), fog: false, side: THREE.DoubleSide }));
    this.door.position.copy(offset(end, 0, 2.2, 0, new THREE.Vector3()));
    this.door.rotation.y = end.yaw;
    const back = new THREE.Mesh(new THREE.CircleGeometry(TUNNEL.half * 1.5, 20), dark);
    const b0 = this.track.at(-BACK + 0.3, frame());
    back.position.copy(offset(b0, 0, 2.2, 0, new THREE.Vector3()));
    back.rotation.y = b0.yaw;
    this.group.add(this.door, back);
    game.scene.add(this.group);
  }

  /** Meşaleler titrer, yakındakilerden alev çıkar, kemerden su damlar. */
  update(dt: number, s: number) {
    this.t += dt;
    const t = this.t;
    this.flick.value.set(1 + Math.sin(t * 11.3) * 0.07 + Math.sin(t * 23.1) * 0.06, 1 + Math.sin(t * 9.1 + 2) * 0.08 + Math.sin(t * 27.7) * 0.05);
    const fx = this.game.particles;
    for (const o of this.torches) {
      const d = o.s - s;
      if (d < -9 || d > 44) continue;
      if (Math.random() < dt * 26) fx.emit(o.at.x + (Math.random() - 0.5) * 0.08, o.at.y, o.at.z + (Math.random() - 0.5) * 0.08, (Math.random() - 0.5) * 0.2, 0.9, (Math.random() - 0.5) * 0.2, 0.34 + Math.random() * 0.2, 0xffa040, 1.4, 0.26, 0.5, KIND.flame);
      if (Math.random() < dt * 1.6) fx.emit(o.at.x, o.at.y + 0.1, o.at.z, (Math.random() - 0.5) * 0.6, 1.2, (Math.random() - 0.5) * 0.6, 0.8, 0xffb060, 0.6, 0.035, 0, KIND.spark);
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.geometry) return;
      m.geometry.dispose();
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) x.dispose();
    });
  }
}

let halo: THREE.CanvasTexture | null = null;
function haloTexture() {
  if (halo) return halo;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (halo = new THREE.CanvasTexture(c));
}

/** Sarnıcın şehirdeki girişi: taş bir kapı evi, içi zifiri karanlık. Ön yüzü +Z'ye bakar. */
export function cisternGate() {
  const g = new THREE.Group();
  const stone = masonryMaterial(stoneSurface(0.5, 0.5), { color: new THREE.Color(1.2, 1.14, 1.05), bump: 1.3, streaks: 0.5 });
  const shape = new THREE.Shape();
  shape.moveTo(-2.9, 0);
  shape.lineTo(-2.9, 3.7);
  shape.quadraticCurveTo(0, 5.5, 2.9, 3.7);
  shape.lineTo(2.9, 0);
  shape.lineTo(1.55, 0);
  shape.lineTo(1.55, 2.1);
  shape.absarc(0, 2.1, 1.55, 0, Math.PI, false);
  shape.lineTo(-1.55, 0);
  shape.closePath();
  const front = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.8, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 18 }), stone);
  const body = new THREE.Shape();
  body.moveTo(-2.7, 0);
  body.lineTo(-2.7, 3.5);
  body.quadraticCurveTo(0, 5.2, 2.7, 3.5);
  body.lineTo(2.7, 0);
  body.closePath();
  const house = new THREE.Mesh(new THREE.ExtrudeGeometry(body, { depth: 4.2, bevelEnabled: false, curveSegments: 14 }), stone);
  house.position.z = -4.25;
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 3.9), new THREE.MeshBasicMaterial({ color: 0x020202 }));
  mouth.position.set(0, 1.9, 0.02);
  // Basamaklar karanlığa iner.
  const step = masonryMaterial(stoneSurface(0.5, 0.2), { color: 0x8a8478, bump: 1.2 });
  for (let i = 0; i < 2; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(3.06, 0.16, 0.5), step);
    s.position.set(0, 0.08 - i * 0.04, 1.02 + i * 0.5);
    g.add(s);
  }
  g.add(front, house, mouth);
  g.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  return g;
}
