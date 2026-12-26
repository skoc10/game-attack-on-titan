import * as THREE from 'three';

/** Gökten yere inen, zikzaklı ve dallanan yıldırım. Birkaç kez titreyip söner. */
export class Lightning {
  readonly mesh: THREE.Mesh;
  private readonly mat: THREE.ShaderMaterial;
  private readonly at = new THREE.Vector3();
  private height = 260;
  private t = 0;
  private dur = 0;
  private flickers: number[] = [];

  constructor(scene: THREE.Scene, color = 0xfff2a8) {
    // Akkor bir çekirdek ve çevresinde havayı aydınlatan geniş bir hale.
    this.mat = new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(color) }, power: { value: 1 } },
      vertexShader: 'varying float vX; void main(){ vX = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 color; uniform float power; varying float vX;
        void main(){
          float core = exp(-vX * vX * 260.0) * 9.0;
          float halo = pow(1.0 - abs(vX), 3.0) * 0.5;
          gl_FragColor = vec4((mix(color, vec3(1.0), 0.6) * core + color * halo) * power, 1.0);
        }`,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** (x, y, z) zemin noktasına düşer; `flickers` saniyelerinde yeni bir çatallanmayla yeniden çakar. */
  strike(x: number, y: number, z: number, height = 260, flickers = [0.09, 0.2, 0.34], dur = 0.6) {
    this.at.set(x, y, z);
    this.height = height;
    this.t = 0;
    this.dur = dur;
    this.flickers = [...flickers];
    this.mesh.visible = true;
    this.build();
  }

  /** Ana kol ve birkaç dal: her biri iki dik şeritten oluşur, her yönden görünür. */
  private build() {
    const pos: number[] = [];
    const uv: number[] = [];
    const ribbon = (pts: THREE.Vector3[], w0: number, w1: number) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        // Şerit, halenin sığması için çekirdekten çok daha geniştir.
        const wa = THREE.MathUtils.lerp(w0, w1, i / (pts.length - 1)) * 9;
        const wb = THREE.MathUtils.lerp(w0, w1, (i + 1) / (pts.length - 1)) * 9;
        for (const [ox, oz] of [[1, 0], [0, 1]]) {
          pos.push(
            a.x - ox * wa, a.y, a.z - oz * wa, a.x + ox * wa, a.y, a.z + oz * wa, b.x + ox * wb, b.y, b.z + oz * wb,
            a.x - ox * wa, a.y, a.z - oz * wa, b.x + ox * wb, b.y, b.z + oz * wb, b.x - ox * wb, b.y, b.z - oz * wb,
          );
          uv.push(-1, 0, 1, 0, 1, 1, -1, 0, 1, 1, -1, 1);
        }
      }
    };
    const H = this.height;
    /** İki nokta arasını kırıklaştırır: her bölmede orta nokta, uzunlukla orantılı kadar yana kayar. */
    const jag = (a: THREE.Vector3, b: THREE.Vector3, depth: number, k: number, out: THREE.Vector3[]) => {
      if (depth === 0) {
        out.push(b);
        return;
      }
      const m = a.clone().lerp(b, 0.42 + Math.random() * 0.16);
      const d = a.distanceTo(b) * k;
      m.x += (Math.random() - 0.5) * d;
      m.y += (Math.random() - 0.5) * d * 0.3;
      m.z += (Math.random() - 0.5) * d;
      jag(a, m, depth - 1, k, out);
      jag(m, b, depth - 1, k, out);
    };
    const top = new THREE.Vector3(this.at.x + (Math.random() - 0.5) * H * 0.4, this.at.y + H, this.at.z + (Math.random() - 0.5) * H * 0.4);
    const main = [top];
    jag(top, this.at.clone(), 7, 0.36, main);
    ribbon(main, 0.16, 0.34);
    for (let b = 0; b < 9; b++) {
      const from = main[Math.floor((0.08 + Math.random() * 0.86) * main.length)];
      const dir = Math.random() * Math.PI * 2;
      const len = H * (0.06 + Math.random() * 0.14);
      const to = new THREE.Vector3(from.x + Math.sin(dir) * len * 0.8, Math.max(this.at.y + 1, from.y - len * (0.4 + Math.random() * 0.7)), from.z + Math.cos(dir) * len * 0.8);
      const pts = [from.clone()];
      jag(from, to, 4, 0.5, pts);
      ribbon(pts, 0.16, 0.03);
    }
    const geo = this.mesh.geometry;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
  }

  update(dt: number) {
    if (!this.mesh.visible) return;
    this.t += dt;
    if (this.flickers.length > 0 && this.t >= this.flickers[0]) {
      this.flickers.shift();
      this.build();
    }
    // Her çakışta parlar, aralarda kısılır.
    const flick = 0.55 + 0.45 * Math.abs(Math.sin(this.t * 55));
    this.mat.uniforms.power.value = Math.max(0, 1 - this.t / this.dur) * flick;
    if (this.t >= this.dur) this.mesh.visible = false;
  }
}
