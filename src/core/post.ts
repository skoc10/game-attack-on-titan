import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { SUN_DIR } from './atmosphere';

/**
 * Renk düzenlemesi (ton eşlemeden sonra, ekran renginde): hafif keskinleştirme, yumuşak kontrast eğrisi,
 * doygunluk, gölgelere serin ve ışığa sıcak bir ton, kenarlarda yumuşak kararma.
 */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    texel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    vignette: { value: 0.28 },
    saturation: { value: 1.1 },
    contrast: { value: 0.16 },
    sharpen: { value: 0.22 },
    rush: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 texel; uniform float vignette; uniform float saturation; uniform float contrast; uniform float sharpen; uniform float rush;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      // Keskinleştirme: dört komşunun ortalamasından farkı biraz büyütür (kenar yumuşatmanın bulanıklığını giderir).
      vec3 n = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb
             + texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      c.rgb = clamp(c.rgb + (c.rgb - n * 0.25) * sharpen, 0.0, 1.0);
      // Hız: kenarlar merkezden dışarı doğru akar; ortası (nişan) hep nettir.
      if (rush > 0.01) {
        vec2 r = vUv - 0.5;
        float k = rush * smoothstep(0.16, 0.62, length(r));
        if (k > 0.004) {
          vec3 sum = c.rgb;
          for (int i = 1; i < 9; i++) sum += texture2D(tDiffuse, vUv - r * k * 0.075 * float(i) / 8.0).rgb;
          c.rgb = mix(c.rgb, sum / 9.0, min(1.0, k * 5.0));
        }
      }
      // Yumuşak S eğrisi: orta tonlar derinleşir, ışıklar ve gölgeler kırpılmaz.
      c.rgb = mix(c.rgb, c.rgb * c.rgb * (3.0 - 2.0 * c.rgb), contrast);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      // Gölgeler hafif mavi, aydınlık yerler hafif altın.
      c.rgb *= mix(vec3(0.96, 0.99, 1.04), vec3(1.03, 1.0, 0.96), smoothstep(0.15, 0.75, l));
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
      gl_FragColor = c;
    }`,
};

const QUAD_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const dirBuf = new THREE.Vector3();
const sunBuf = new THREE.Vector3();

/**
 * Güneş huzmeleri: güneşin çevresindeki parlak gök, önündeki ağaç ve surların arasından ışın ışın süzülür.
 * Çeyrek çözünürlükte hesaplanır; güneş görüşte değilken hiç çalışmaz.
 */
class SunShafts extends Pass {
  private readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  private readonly shaft = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null as THREE.Texture | null }, sun: { value: new THREE.Vector2() }, aspect: { value: 1 } },
    vertexShader: QUAD_VERT,
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 sun; uniform float aspect; varying vec2 vUv;
      void main(){
        vec2 stepv = (sun - vUv) / 26.0 * 0.8;
        // Örnekler pikselden piksele kaydırılır: bant yerine ince bir gren kalır.
        vec2 uv = vUv + stepv * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float sum = 0.0; float w = 1.0;
        for (int i = 0; i < 26; i++) {
          uv += stepv;
          vec3 c = min(texture2D(tDiffuse, uv).rgb, vec3(4.0));
          float l = dot(c, vec3(0.3, 0.55, 0.15));
          vec2 q = (uv - sun) * vec2(aspect, 1.0);
          sum += smoothstep(0.62, 1.5, l) * exp(-dot(q, q) * 5.0) * w;
          w *= 0.955;
        }
        gl_FragColor = vec4(vec3(sum / 16.0), 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  private readonly mixMat = new THREE.ShaderMaterial({
    uniforms: { tShaft: { value: this.target.texture }, amount: { value: 0 } },
    vertexShader: QUAD_VERT,
    fragmentShader: 'uniform sampler2D tShaft; uniform float amount; varying vec2 vUv; void main(){ gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * texture2D(tShaft, vUv).r * amount, 1.0); }',
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  private readonly quad = new FullScreenQuad();
  strength = 0.5;

  constructor(private readonly camera: THREE.Camera) {
    super();
    this.needsSwap = false;
  }

  setSize(w: number, h: number) {
    this.target.setSize(Math.max(1, Math.round(w / 4)), Math.max(1, Math.round(h / 4)));
    this.shaft.uniforms.aspect.value = w / Math.max(1, h);
  }

  render(renderer: THREE.WebGLRenderer, _write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    this.camera.getWorldDirection(dirBuf);
    const facing = Math.max(0, dirBuf.dot(SUN_DIR));
    // Güneş arkada ya da çok yandayken huzme yoktur.
    const k = THREE.MathUtils.smoothstep(facing, 0.3, 0.85) * this.strength;
    if (k <= 0.01) return;
    sunBuf.copy(this.camera.position).addScaledVector(SUN_DIR, 1000).project(this.camera);
    this.shaft.uniforms.sun.value.set(sunBuf.x * 0.5 + 0.5, sunBuf.y * 0.5 + 0.5);
    this.shaft.uniforms.tDiffuse.value = read.texture;
    this.mixMat.uniforms.amount.value = k;
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.target);
    this.quad.material = this.shaft;
    this.quad.render(renderer);
    renderer.setRenderTarget(read);
    this.quad.material = this.mixMat;
    this.quad.render(renderer);
    renderer.autoClear = auto;
  }
}

/** Masaüstünde ışık parıltısı ve renk düzenlemesi; çizim bunun üzerinden yapılır. */
export class PostFx {
  private readonly composer: EffectComposer;
  private readonly bloom: UnrealBloomPass;
  private readonly grade: ShaderPass;
  /** Güneş huzmeleri; fırtına gibi güneşin görünmediği yerlerde kapatılır. */
  readonly shafts: SunShafts;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    // Çok örnekli hedef: kenar yumuşatma son işlemle kaybolmasın.
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    this.shafts = new SunShafts(camera);
    this.composer.addPass(this.shafts);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.26, 0.6, 1.0);
    this.composer.addPass(this.bloom);
    // Ton eşleme önce yapılır; renk düzenlemesi ekranda görünen renkler üzerinde çalışır.
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.grade.uniforms.texel.value.set(1 / size.x, 1 / size.y);
  }

  setSize(w: number, h: number, pixelRatio: number) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(w, h);
    this.bloom.resolution.set((w * pixelRatio) / 2, (h * pixelRatio) / 2);
    this.grade.uniforms.texel.value.set(1 / (w * pixelRatio), 1 / (h * pixelRatio));
  }

  /** Hız bulanıklığı 0..1. */
  set rush(k: number) {
    this.grade.uniforms.rush.value = k;
  }

  render() {
    this.composer.render();
  }
}
