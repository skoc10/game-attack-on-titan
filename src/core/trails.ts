import * as THREE from 'three';

const N = 18;
const a = new THREE.Vector3();
const b = new THREE.Vector3();

/** Kılıç izi: namlunun havada süpürdüğü, ucu parlak ve arkaya doğru sönen ince perde. */
export class BladeTrail {
  private readonly pos = new Float32Array((N + 1) * 2 * 3);
  private readonly age = new Float32Array(N + 1).fill(1);
  private readonly pts = Array.from({ length: N + 1 }, () => [new THREE.Vector3(), new THREE.Vector3()] as const);
  private readonly geo = new THREE.BufferGeometry();
  private readonly mesh: THREE.Mesh;
  private readonly fade: Float32Array;
  private primed = false;

  constructor(scene: THREE.Scene, color = 0xcfe6ff) {
    const uv = new Float32Array((N + 1) * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      uv.set([i / N, 0, i / N, 1], i * 4);
      if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    this.fade = new Float32Array((N + 1) * 2);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setAttribute('fade', new THREE.BufferAttribute(this.fade, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: 'attribute float fade; varying vec2 vUv; varying float vF; void main(){ vUv = uv; vF = fade; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 color; varying vec2 vUv; varying float vF;
        void main(){
          float e = (vUv.y - 0.97) * 26.0;
          float edge = pow(max(0.0, vUv.y), 2.2) * 0.75 + exp(-e * e) * 1.6;
          gl_FragColor = vec4(color * edge * vF * 1.5, 1.0);
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }

  /** `blade` yerel ekseninde dipten (`from`) uca (`to`) uzanan namlu; `on` iken iz bırakır. */
  update(dt: number, blade: THREE.Object3D | null, from: THREE.Vector3, to: THREE.Vector3, on: boolean) {
    for (let i = 0; i <= N; i++) this.age[i] += dt / 0.16;
    if (on && blade) {
      blade.updateWorldMatrix(true, false);
      a.copy(from).applyMatrix4(blade.matrixWorld);
      b.copy(to).applyMatrix4(blade.matrixWorld);
      if (!this.primed || this.pts[0][1].distanceTo(b) > 12) {
        for (let i = 0; i <= N; i++) {
          this.pts[i][0].copy(a);
          this.pts[i][1].copy(b);
          this.age[i] = 1;
        }
        this.primed = true;
      }
      for (let i = N; i > 0; i--) {
        this.pts[i][0].copy(this.pts[i - 1][0]);
        this.pts[i][1].copy(this.pts[i - 1][1]);
        this.age[i] = this.age[i - 1];
      }
      this.pts[0][0].copy(a);
      this.pts[0][1].copy(b);
      this.age[0] = 0;
    } else this.primed = false;
    let any = false;
    for (let i = 0; i <= N; i++) {
      const f = Math.max(0, 1 - this.age[i]) * (1 - i / N);
      if (f > 0) any = true;
      this.fade[i * 2] = this.fade[i * 2 + 1] = f;
      this.pts[i][0].toArray(this.pos, i * 6);
      this.pts[i][1].toArray(this.pos, i * 6 + 3);
    }
    this.mesh.visible = any;
    if (!any) return;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.fade.needsUpdate = true;
  }
}
