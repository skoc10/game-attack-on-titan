import * as THREE from 'three';
import { isPuff, KIND, KIND_PHYS, particleKind, type Kind } from '../systems/fxRules';
import { SUN_DIR } from './atmosphere';
import { spriteAtlas } from './textures';

const WHITE = new THREE.Color();

/**
 * Havuzlu parçacık sistemi. Her parçacık kameraya dönük bir karttır; türüne göre kıvılcım gibi uzar, duman gibi
 * güneşten ışık alır, alevden kuruma döner, kan ve moloz gibi yere düşer. Işık saçanlar ile örtenler aynı çizimde
 * birleşir (önceden çarpılmış saydamlık). `smoke`: tür verilmemişse her parçacık dumandır.
 */
export class Particles {
  private readonly n: number;
  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly col: Float32Array;
  /** Boy, dönüş, yaş (0..1), tür. */
  private readonly dat: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly rise: Float32Array;
  private readonly size0: Float32Array;
  private readonly grow: Float32Array;
  private readonly spin: Float32Array;
  /** Doğduğu yerdeki zeminin yüksekliği: duman ve alev yere değdiği yerde yumuşakça silinir. */
  private readonly gnd: Float32Array;
  private next = 0;
  private alive = 0;
  private readonly geo = new THREE.InstancedBufferGeometry();
  readonly points: THREE.Mesh;
  /** Zemin yüksekliği: verilirse kan yerde iz bırakır, moloz seker. */
  ground: ((x: number, z: number) => number) | null = null;
  /** Kan damlası yere değdi (yer, büyüklük). */
  onSplat: ((x: number, y: number, z: number, size: number) => void) | null = null;

  constructor(scene: THREE.Scene, n = 4200, private readonly smoke = false) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.dat = new Float32Array(n * 4);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n).fill(1);
    this.rise = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.gnd = new Float32Array(n);
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iVel', new THREE.InstancedBufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iDat', new THREE.InstancedBufferAttribute(this.dat, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('iGnd', new THREE.InstancedBufferAttribute(this.gnd, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, sun: { value: SUN_DIR.clone() } }]),
      fog: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec3 iPos; attribute vec3 iVel; attribute vec3 iCol; attribute vec4 iDat; attribute float iGnd;
        varying vec2 vUv; varying vec2 vQ; varying vec3 vTint; varying float vAge; varying float vKind; varying float vNear; varying vec2 vRot; varying float vLift;
        #include <fog_pars_vertex>
        void main() {
          float size = iDat.x; float kind = iDat.w;
          vKind = kind; vAge = iDat.z; vTint = iCol; vQ = position.xy * 2.0;
          vec4 mvPosition = viewMatrix * vec4(iPos, 1.0);
          float dist = max(0.1, -mvPosition.z);
          // Kameranın dibindeki dev bir öbek ekranı kaplamasın: ekranda büyüdükçe söner.
          vNear = clamp(1.7 - size / dist * 1.1, 0.0, 1.0) * smoothstep(0.3, 1.2, dist);
          vec2 q = position.xy;
          vec2 ax = vec2(cos(iDat.y), sin(iDat.y));
          vec2 dim = vec2(size);
          if (kind == 1.0 || kind == 4.0) {
            // Kıvılcım ve damla: ekrandaki hızı yönünde uzar.
            vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz;
            float sp = length(vv.xy);
            ax = sp > 0.05 ? vv.xy / sp : ax;
            dim.x = size + min(sp * (kind == 1.0 ? 0.045 : 0.022), size * (kind == 1.0 ? 60.0 : 5.0));
          }
          vRot = ax;
          q *= dim;
          vec2 off = vec2(q.x * ax.x - q.y * ax.y, q.x * ax.y + q.y * ax.x);
          mvPosition.xy += off;
          vLift = (iPos.y + off.y * viewMatrix[1][1] - iGnd) / max(0.2, size);
          gl_Position = projectionMatrix * mvPosition;
          if (kind == 2.0 || kind == 3.0 || kind == 7.0) {
            // Öbek, derinlikte kendi yarıçapı kadar öne alınır: yere ve gövdeye değdiği yerde keskin bir kesik oluşmaz.
            vec4 f = projectionMatrix * vec4(mvPosition.xy, min(-0.6, mvPosition.z + size * 0.45), 1.0);
            gl_Position.z = f.z / f.w * gl_Position.w;
          }
          float cell = kind == 4.0 ? 4.0 : kind == 5.0 ? 5.0 : kind == 6.0 ? 6.0 : kind == 3.0 ? 7.0 : mod(floor(iDat.y * 7.3), 4.0);
          vec2 c = vec2(mod(cell, 4.0), floor(cell / 4.0));
          vUv = (c + clamp(position.xy + 0.5, 0.012, 0.988)) / vec2(4.0, 2.0);
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform sampler2D map; uniform vec3 sun;
        varying vec2 vUv; varying vec2 vQ; varying vec3 vTint; varying float vAge; varying float vKind; varying float vNear; varying vec2 vRot; varying float vLift;
        #include <fog_pars_fragment>
        void main() {
          vec3 col; float a; float glow = 0.0;
          float r2 = dot(vQ, vQ);
          if (vKind < 0.5) {
            // Işıltı: dar bir çekirdek ve geniş, hafif bir hale.
            float g = exp(-r2 * 5.0) + 0.35 * exp(-r2 * 26.0);
            a = max(0.0, g - 0.007) * (1.0 - vAge) * min(1.0, vAge * 14.0 + 0.3);
            col = vTint * 1.5; glow = 1.0;
          } else if (vKind < 1.5) {
            // Kıvılcım: başı akkor, kuyruğu sönük; yaşlandıkça kızarır.
            float body = exp(-vQ.y * vQ.y * 4.5) * smoothstep(-1.0, 0.7, vQ.x) * smoothstep(1.0, 0.82, vQ.x);
            a = body * (1.0 - vAge * vAge);
            col = mix(vTint, vec3(1.0), 0.45 * (1.0 - vAge)) * 3.2 * mix(vec3(1.0), vec3(1.0, 0.5, 0.25), vAge); glow = 1.0;
          } else {
            vec4 t = texture2D(map, vUv);
            vec2 nn = t.rg * 2.0 - 1.0;
            nn = vec2(nn.x * vRot.x - nn.y * vRot.y, nn.x * vRot.y + nn.y * vRot.x);
            vec3 N = normalize(vec3(nn, sqrt(max(0.02, 1.0 - dot(nn, nn)))));
            vec3 L = normalize((viewMatrix * vec4(sun, 0.0)).xyz);
            vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            float ndl = max(0.0, dot(N, L) * 0.6 + 0.4);
            vec3 light = vec3(1.0, 0.86, 0.66) * ndl * 0.95 + mix(vec3(0.24, 0.21, 0.17), vec3(0.32, 0.38, 0.46), dot(N, up) * 0.5 + 0.5);
            if (vKind < 2.5 || vKind > 6.5) {
              // Duman ve toz: yaşlandıkça önce incelen yerlerinden dağılır.
              float thin = smoothstep(vAge * 0.75 - 0.12, vAge * 0.75 + 0.38, t.b);
              a = t.a * mix(1.0, thin, 0.8) * min(1.0, vAge * 7.0 + 0.05) * pow(max(0.0, 1.0 - vAge), 1.1) * (vKind > 6.5 ? 0.3 : 0.8);
              col = vTint * light * (0.86 + t.b * 0.3);
              // Güneşe karşı bakınca ince duman aydınlanır.
              col += vTint * vec3(1.0, 0.85, 0.62) * pow(max(0.0, -L.z), 3.0) * (1.0 - t.a) * 0.6;
            } else if (vKind < 3.5) {
              float heat = clamp(t.b * 1.5 + 0.45 - vAge * 1.9, 0.0, 1.0);
              vec3 fire = mix(vec3(0.9, 0.1, 0.01), vec3(1.0, 0.45, 0.06), smoothstep(0.05, 0.45, heat));
              fire = mix(fire, vec3(1.0, 0.85, 0.5), smoothstep(0.5, 1.0, heat)) * (0.6 + 4.2 * heat * heat);
              float lit = smoothstep(0.02, 0.3, heat);
              col = mix(vec3(0.05, 0.045, 0.04) * light * 1.6, fire, lit);
              a = t.a * min(1.0, vAge * 16.0 + 0.4) * pow(max(0.0, 1.0 - vAge), 0.9); glow = lit * 0.75;
            } else if (vKind < 4.5) {
              float spec = pow(max(0.0, dot(N, normalize(L + vec3(0.0, 0.0, 1.0)))), 40.0);
              col = vTint * light * 0.9 + vec3(1.0, 0.9, 0.85) * spec * 0.7;
              a = t.a * smoothstep(1.0, 0.85, vAge);
            } else {
              col = vTint * light * (0.7 + t.b * 0.5);
              a = smoothstep(0.35, 0.65, t.a) * smoothstep(1.0, 0.86, vAge);
            }
          }
          if ((vKind > 1.5 && vKind < 3.5) || vKind > 6.5) a *= smoothstep(-0.04, 0.24, vLift);
          a *= vNear;
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, 1.0);
          #include <fog_fragment>
          #ifdef USE_FOG
            // Işık saçanlar sisin rengine dönmez, yalnızca kısılır.
            gl_FragColor.rgb = mix(gl_FragColor.rgb, col * (1.0 - fogFactor), glow);
          #endif
          gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - glow));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    mat.uniforms.map.value = spriteAtlas();
    this.points = new THREE.Mesh(this.geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
  }

  /**
   * `rise`: dikey ivme (artı = yükselen buhar, eksi = düşen damla). `size`: başlangıç boyutu.
   * `grow`: ömrü boyunca boyutuna eklenen kat (verilmezse yükselen parçacıklar yayılır, diğerleri hafifçe küçülür).
   * `kind` verilmezse renk ve harekete göre seçilir.
   */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: number, rise = 0, size?: number, grow?: number, kind?: Kind) {
    const k = kind ?? (this.smoke ? KIND.smoke : particleKind(color, rise, size));
    const soft = isPuff(k);
    const s = size ?? (rise > 0 ? 2.1 : 1.7);
    const g = grow ?? (soft ? 1.5 : rise > 0 && k === KIND.glow ? 1 : -0.35);
    if (k === KIND.blood && kind === undefined) {
      // Tek bir damla yerine irili ufaklı iki damla ve arada ince bir kan buğusu. Damlalar fazla uzağa saçılmaz.
      for (let i = 0; i < 2; i++) {
        const j = 0.5 + Math.random() * 0.4;
        const w = Math.hypot(vx, vy, vz) * 0.16;
        this.put(x, y, z, vx * j + (Math.random() - 0.5) * w, vy * j + (Math.random() - 0.5) * w, vz * j + (Math.random() - 0.5) * w, life * 2.4, 0x7a0a08, Math.min(rise, -15), s * (0.35 + Math.random() * Math.random() * 1.5), 0, KIND.blood);
      }
      if (Math.random() < 0.09) this.put(x, y, z, vx * 0.5, vy * 0.5, vz * 0.5, life * 0.6, 0x8a1410, -1, s * 0.4, 1.6, KIND.smoke);
      return;
    }
    this.put(x, y, z, vx, vy, vz, k === KIND.chunk ? life * 2 : life, color, k === KIND.chunk ? Math.min(rise, -14) : rise, s, g, k);
  }

  private put(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, color: number, rise: number, size: number, grow: number, kind: Kind) {
    const i = this.next;
    this.next = (this.next + 1) % this.n;
    if (this.life[i] <= 0) this.alive++;
    const j = i * 3;
    this.pos[j] = x;
    this.pos[j + 1] = y;
    this.pos[j + 2] = z;
    this.vel[j] = vx;
    this.vel[j + 1] = vy;
    this.vel[j + 2] = vz;
    WHITE.setHex(color);
    this.col[j] = WHITE.r;
    this.col[j + 1] = WHITE.g;
    this.col[j + 2] = WHITE.b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.rise[i] = rise;
    this.size0[i] = size * KIND_PHYS[kind].size;
    this.grow[i] = grow;
    this.gnd[i] = this.ground && isPuff(kind) ? this.ground(x, z) : -1e4;
    this.spin[i] = (Math.random() - 0.5) * (kind === KIND.chunk ? 12 : kind === KIND.leaf ? 5 : 0.7);
    const d = i * 4;
    this.dat[d] = this.size0[i];
    this.dat[d + 1] = Math.random() * 6.28;
    this.dat[d + 2] = 0;
    this.dat[d + 3] = kind;
  }

  burst(p: THREE.Vector3, count: number, speed: number, life: number, color: number, spread = 1, rise = 0, size?: number, grow?: number, kind?: Kind) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      const s = Math.sqrt(1 - u * u);
      const sp = speed * (0.3 + Math.random() * 0.7);
      this.emit(
        p.x + (Math.random() - 0.5) * spread,
        p.y + (Math.random() - 0.5) * spread,
        p.z + (Math.random() - 0.5) * spread,
        Math.cos(a) * s * sp,
        u * sp,
        Math.sin(a) * s * sp,
        life * (0.5 + Math.random() * 0.5),
        color,
        rise,
        size === undefined ? undefined : size * (0.7 + Math.random() * 0.6),
        grow,
        kind,
      );
    }
  }

  update(dt: number) {
    this.points.visible = this.alive > 0;
    if (this.alive === 0) return;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      const d = i * 4;
      const kind = this.dat[d + 3] as Kind;
      if (this.life[i] <= 0) {
        this.dat[d] = 0;
        this.alive--;
        continue;
      }
      const phys = KIND_PHYS[kind];
      const damp = Math.exp(-dt * phys.drag);
      this.vel[j] *= damp;
      this.vel[j + 1] = this.vel[j + 1] * damp + this.rise[i] * dt;
      this.vel[j + 2] *= damp;
      if (kind === KIND.leaf) {
        // Yaprak sağa sola süzülerek iner.
        const w = this.life[i] * 2.6 + i;
        this.vel[j] += Math.sin(w) * 3 * dt;
        this.vel[j + 2] += Math.cos(w * 0.8) * 3 * dt;
        if (this.rise[i] === 0) this.vel[j + 1] -= 2.2 * dt;
      }
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = 1 - this.life[i] / this.maxLife[i];
      // Duman hızla açılır, sonra ağır ağır yayılır.
      const g = isPuff(kind) ? 1 - (1 - f) * (1 - f) : f;
      this.dat[d] = this.size0[i] * Math.max(0.2, 1 + this.grow[i] * g);
      this.dat[d + 1] += this.spin[i] * dt;
      this.dat[d + 2] = f;
      if (phys.ground && this.ground && this.vel[j + 1] < 0) {
        const gy = this.ground(this.pos[j], this.pos[j + 2]) + 0.1;
        if (this.pos[j + 1] < gy) {
          if (kind === KIND.blood) {
            this.onSplat?.(this.pos[j], gy, this.pos[j + 2], this.size0[i]);
            this.life[i] = 0.001;
          } else {
            this.pos[j + 1] = gy;
            const hard = this.vel[j + 1] < -3 && kind === KIND.chunk;
            this.vel[j + 1] *= hard ? -0.32 : 0;
            this.vel[j] *= 0.55;
            this.vel[j + 2] *= 0.55;
            if (!hard) {
              this.rise[i] = 0;
              this.spin[i] = 0;
            }
          }
        }
      }
    }
    for (const name of ['iPos', 'iVel', 'iCol', 'iDat', 'iGnd']) (this.geo.attributes[name] as THREE.BufferAttribute).needsUpdate = true;
  }
}
