import * as THREE from 'three';

interface Arc {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  t: number;
  life: number;
  size: number;
  dir: THREE.Vector3;
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const M = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/** Uçları sivrilen hilal: kılıcın havada bıraktığı iz. Kabarık yanı yerel +X'e bakar; `uv` yay boyunca ve içten dışa. */
function crescent() {
  const N = 36;
  const pos = new Float32Array((N + 1) * 2 * 3);
  const uv = new Float32Array((N + 1) * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const a = (u - 0.5) * 2.7;
    const w = 0.5 * Math.sin(u * Math.PI) ** 0.9;
    pos.set([Math.cos(a), Math.sin(a), 0], i * 6);
    pos.set([Math.cos(a) * (1 - w), Math.sin(a) * (1 - w), 0], i * 6 + 3);
    uv.set([u, 1, u, 0], i * 4);
    if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Kesik izleri: bir uçtan öbürüne süpüren, dış kenarı akkor, içe doğru liflere ayrılıp sönen hilaller. */
export class SlashFx {
  private readonly arcs: Arc[] = [];
  private next = 0;

  constructor(scene: THREE.Scene, count = 10) {
    const geo = crescent();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color() }, u: { value: 0 }, seed: { value: i * 1.7 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 color; uniform float u; uniform float seed; varying vec2 vUv;
          float h(float x){ return fract(sin(x * 91.7 + seed) * 43758.5453); }
          float n(float x){ float i = floor(x), f = fract(x); return mix(h(i), h(i + 1.0), f * f * (3.0 - 2.0 * f)); }
          void main(){
            // Kesik ilk anda bir uçtan öbürüne süpürür; geçtiği yer arkadan sönmeye başlar.
            float head = min(1.15, u * 4.6);
            float swept = smoothstep(head, head - 0.12, vUv.x);
            float tail = exp(-max(0.0, head - vUv.x) * (0.6 + u * 3.4));
            float fiber = 0.35 + 0.65 * n(vUv.y * 17.0 + n(vUv.x * 5.0) * 1.5);
            float body = pow(max(0.0, vUv.y), 2.4) * fiber;
            float e = (vUv.y - 0.95) * 17.0;
            float edge = exp(-e * e);
            float ends = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
            float a = swept * tail * ends * pow(max(0.0, 1.0 - u), 1.2);
            gl_FragColor = vec4((color * body * 1.3 + mix(color, vec3(1.0), 0.75) * edge * 2.8) * a, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      this.arcs.push({ mesh, mat, t: 0, life: 0, size: 1, dir: new THREE.Vector3() });
    }
  }

  /**
   * `at` noktasında, `dir` yönünde savrulan bir kesik izi. `roll` hilalin o yön çevresindeki
   * eğimidir (rad): iki kılıç için ters eğimli iki iz çapraz bir kesik oluşturur.
   */
  spawn(at: THREE.Vector3, dir: THREE.Vector3, size: number, color: number, roll: number, life = 0.3) {
    const a = this.arcs[this.next];
    this.next = (this.next + 1) % this.arcs.length;
    X.copy(dir);
    if (X.lengthSq() < 1e-6) X.set(0, 0, 1);
    X.normalize();
    Y.crossVectors(UP, X);
    if (Y.lengthSq() < 1e-4) Y.set(1, 0, 0);
    Y.normalize().applyAxisAngle(X, roll);
    Z.crossVectors(X, Y);
    a.mesh.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    a.mesh.position.copy(at).addScaledVector(X, -size * 0.75);
    a.dir.copy(X);
    a.size = size;
    a.t = 0;
    a.life = life;
    a.mat.uniforms.color.value.setHex(color);
    a.mat.uniforms.u.value = 0;
    a.mesh.visible = true;
  }

  update(dt: number) {
    for (const a of this.arcs) {
      if (!a.mesh.visible) continue;
      a.t += dt;
      const u = a.t / a.life;
      if (u >= 1) {
        a.mesh.visible = false;
        continue;
      }
      // Hızla açılır, sonra ileri doğru kayarak söner.
      const grow = 0.85 + 0.45 * (1 - (1 - u) ** 3);
      a.mesh.scale.setScalar(a.size * grow);
      a.mesh.position.addScaledVector(a.dir, a.size * 0.9 * dt);
      a.mat.uniforms.u.value = u;
    }
  }
}
