import * as THREE from 'three';

interface Wave {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  t: number;
  life: number;
  radius: number;
}

/** Yere yatık halka bandı (yarıçap 1); `uv.x` açı, `uv.y` içten dışa. */
function band() {
  const N = 72;
  const pos = new Float32Array((N + 1) * 2 * 3);
  const uv = new Float32Array((N + 1) * 2 * 2);
  const idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    pos.set([Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45, Math.cos(a), 0, Math.sin(a)], i * 6);
    uv.set([i / N, 0, i / N, 1], i * 4);
    const b = i * 2;
    if (i < N) idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Şok dalgaları: zeminde yayılan, kenarı kırık ışık halkası; ardında dışa savrulan toz çizgileri kalır. */
export class Shockwaves {
  private readonly waves: Wave[] = [];
  private next = 0;

  constructor(scene: THREE.Scene, count = 14) {
    const geo = band();
    for (let i = 0; i < count; i++) {
      const mat = new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color() }, u: { value: 0 }, seed: { value: i * 3.7 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 color; uniform float u; uniform float seed; varying vec2 vUv;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)) + seed) * 43758.5453); }
          float n(vec2 p, float w){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            float a = mod(i.x, w), b = mod(i.x + 1.0, w);
            return mix(mix(h(vec2(a, i.y)), h(vec2(b, i.y)), f.x), mix(h(vec2(a, i.y + 1.0)), h(vec2(b, i.y + 1.0)), f.x), f.y); }
          void main(){
            float rag = n(vec2(vUv.x * 46.0, 1.0), 46.0) * 0.6 + n(vec2(vUv.x * 130.0, 4.0), 130.0) * 0.4;
            // İnce, parlak ön kenar ve arkasında ışınsal çizgilere ayrılan iz.
            float e = (vUv.y - (0.95 - rag * 0.07)) * 24.0;
            float front = exp(-e * e);
            float streak = pow(n(vec2(vUv.x * 170.0, vUv.y * 3.0 - u * 2.0), 170.0), 2.0) * smoothstep(0.1, 0.93, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
            float fade = min(1.0, u * 12.0) * pow(max(0.0, 1.0 - u), 1.7);
            gl_FragColor = vec4(color * (front * 1.25 + streak * 0.8) * fade, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      this.waves.push({ mesh, mat, t: 0, life: 0, radius: 1 });
    }
  }

  /** (x, y, z) merkezli, `radius` yarıçapına kadar genişleyen halka. */
  spawn(x: number, y: number, z: number, radius: number, color: number, life = 0.6) {
    const w = this.waves[this.next];
    this.next = (this.next + 1) % this.waves.length;
    w.mesh.position.set(x, y + 0.35, z);
    w.radius = radius;
    w.t = 0;
    w.life = life;
    w.mat.uniforms.color.value.setHex(color);
    w.mat.uniforms.u.value = 0;
    w.mesh.scale.setScalar(0.01);
    w.mesh.visible = true;
  }

  update(dt: number) {
    for (const w of this.waves) {
      if (!w.mesh.visible) continue;
      w.t += dt;
      const u = w.t / w.life;
      if (u >= 1) {
        w.mesh.visible = false;
        continue;
      }
      // Hızlı açılır, yavaşlayarak yayılır.
      const r = w.radius * (1 - (1 - u) ** 2.6);
      w.mesh.scale.set(r, 1, r);
      w.mat.uniforms.u.value = u;
    }
  }
}
