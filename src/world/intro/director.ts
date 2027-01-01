import * as THREE from 'three';
import type { Game } from '../../game';
import { clamp, lerp, turnToward } from '../../core/rng';
import { sculptsPending } from '../../core/sdf';
import { INTROS, ME, type Act, type Intro, type IntroId, type Part, type Spot } from '../../data/intros';
import { ESCAPE, EscapeRun, hurtHp, planBeats, runLength, type DodgeKey } from '../../systems/escape';
import { Actor } from './actor';
import { Rubble, makeThreat, type Threat } from './threats';
import { frame, offset, type Frame, type Track } from './track';
import { Tunnel, cisternGate } from './tunnel';

const v = new THREE.Vector3();
const w = new THREE.Vector3();
const eye = new THREE.Vector3();
const look = new THREE.Vector3();

/** Açılışın geçeceği yer: koşu uzunluğu verilince yolu kurar. Bitince `done` çağrılır ve dövüş başlar. */
export interface IntroPlan {
  track: (len: number) => Track;
  /** Kayaların geldiği yan: 1 sağ, −1 sol. */
  from?: number;
  /** Kaçılan şeridin ortadan uzaklığı (m). */
  lane?: number;
  done: (end: Frame) => void;
}

export interface IntroView {
  text: string;
  label: string;
  title: string;
  /** Başlık görünsün mü. */
  first: boolean;
  /** Koşu sürüyor mu: tuşlar gösterilir. */
  run: { key: DodgeKey | null; left: number; answer: boolean | null; misses: number; n: number; of: number; mark: '' | 'ok' | 'bad' } | null;
}

const KEYS: [DodgeKey, string[]][] = [
  ['A', ['KeyA', 'ArrowLeft']],
  ['S', ['KeyS', 'ArrowDown']],
  ['D', ['KeyD', 'ArrowRight']],
];
const FADE = 0.45;
/** Gövdeler yontulurken siyah ekranda en çok bu kadar beklenir (sn). */
const HOLD = 5;

/**
 * Baskın açılışlarının yönetmeni. Açılış sürerken dünya durur: önce çekimler oynar, sonra oyuncu kendiliğinden koşar
 * ve çıkan tehlikelerden A / S / D ile sıyrılır, en sonda dövüşün başlayacağı yere varılır.
 */
export class IntroDirector {
  private def: Intro | null = null;
  private plan: IntroPlan | null = null;
  private stage: 'before' | 'run' | 'after' = 'before';
  private t = 0;
  private act = 0;
  private cast = new Map<string, Actor>();
  private readonly at = frame();
  private track!: Track;
  /** Sahnelerin geçtiği, dünyadaki yol (tünelde koşulurken bile). */
  private field!: Track;
  private tunnel: Tunnel | null = null;
  private gate: THREE.Object3D | null = null;
  private rubble: Rubble | null = null;
  private threats: Threat[] = [];
  private run!: EscapeRun;
  private clock = 0;
  /** Perde açılana kadar beklenen süre; gövdeler hazır olunca biter (−1: perde açık). */
  private hold = -1;
  // Oyuncunun sahnedeki hâli
  private goal: THREE.Vector3 | null = null;
  private speed = 0;
  private pace = 0;
  private lane = 0;
  private laneWant = 0;
  private laneT = 0;
  private duckT = 0;
  private stumbleT = 0;
  private roll = 0;
  private mark: { ok: boolean; t: number } | null = null;
  private slow = 0;
  private caught = false;
  private fov = 70;
  private saved: { near: number; far: number; fog: number; hemi: number; sun: number; sunCol: number; env: number; sky: boolean; mountains: boolean; } | null = null;

  constructor(private readonly game: Game) {}

  get active() {
    return this.def !== null;
  }

  play(id: IntroId, plan: IntroPlan) {
    const g = this.game;
    if (this.def) this.end();
    const def = INTROS[id];
    this.def = def;
    this.plan = plan;
    this.run = new EscapeRun(planBeats(def.run.beats));
    const len = runLength(this.run.beats);
    this.field = plan.track(len);
    this.track = this.field;
    this.caught = false;
    this.mark = null;
    this.slow = 0;
    this.lane = this.laneWant = this.laneT = this.duckT = this.stumbleT = this.roll = 0;
    this.clock = 0;
    const lane = plan.lane ?? 2.1;
    if (def.where === 'tunnel') {
      const f = this.field.at(0, frame());
      this.tunnel = new Tunnel(g, f.x, f.z, len);
      this.track = this.tunnel.track;
      // Sarnıcın girişi, askerin arkasında yolun kıyısındadır; ağzı oyuncuya bakar.
      this.gate = cisternGate();
      offset(f, -8.2, 0, 9, v);
      this.gate.position.set(v.x, g.world.heightAt(v.x, v.z), v.z);
      this.gate.rotation.y = f.yaw + Math.PI + 0.5;
      g.scene.add(this.gate);
    }
    const floor = this.tunnel ? (x: number, z: number, y: number) => this.tunnelFloor(x, z, y) : (x: number, z: number, y: number) => g.world.groundAt(x, z, y + 1);
    this.rubble = new Rubble(g, floor);
    const ctx = { since: 9, game: g, track: this.track, rubble: this.rubble, from: plan.from ?? 0, lane };
    this.threats = this.run.beats.map((b, i, all) => makeThreat({ ...ctx, since: i > 0 ? b.t - all[i - 1].t : 9 }, b, def.run.threats[b.side]));
    // Oyuncunun yakınındaki askerler sahnede donup kalmasın.
    g.hunters.hide(true);
    this.begin('before', def.before);
    this.hold = 0;
    g.hud.fade(0);
  }

  /** Tünelin tabanı: en yakın yol noktasının yüksekliği. */
  private tunnelFloor(x: number, z: number, y: number) {
    const f = this.track.at(this.run.s, this.at);
    return Math.abs(x - f.x) + Math.abs(z - f.z) < 40 ? f.y : y - 9;
  }

  private begin(stage: 'before' | 'after', part: Part) {
    const g = this.game;
    this.stage = stage;
    this.t = 0;
    this.act = 0;
    this.pace = 0;
    this.goal = null;
    for (const a of this.cast.values()) a.dispose();
    this.cast.clear();
    const f = stage === 'before' ? this.field.at(0, this.at) : this.field.at(this.field.len, this.at);
    const p = g.player;
    p.pos.set(f.x, f.y, f.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.faceYaw = f.yaw;
    // Dokunulmazlık yanıp sönmesi sahnede oyuncuyu görünmez bırakmasın.
    p.invuln = 0;
    p.staged = { slide: 0, gaze: f.yaw };
    for (const c of part.cast) {
      const a = new Actor(g, c.role);
      offset(f, c.at[0], 0, c.at[1], v);
      if (c.face) offset(f, c.face[0], 0, c.face[1], w);
      else w.copy(p.pos);
      // İnsanlar oyuncunun bastığı yerdedir (surun tepesi, iskele); devler ovada.
      a.place(v.x, v.z, Math.atan2(w.x - v.x, w.z - v.z), a.human ? f.y : undefined);
      a.act(c.deed ?? 'idle');
      this.cast.set(c.id, a);
    }
  }

  private startRun() {
    const g = this.game;
    this.stage = 'run';
    this.t = 0;
    for (const a of this.cast.values()) a.dispose();
    this.cast.clear();
    if (this.tunnel) this.goDark();
    g.hud.flash('#000000', 1, 0.5);
    this.fov = 82;
  }

  /** Tünel: gökyüzü kapanır, sis kararır, güneş meşale rengine döner. */
  private goDark() {
    const g = this.game;
    const fog = g.scene.fog as THREE.Fog;
    this.saved = { near: fog.near, far: fog.far, fog: fog.color.getHex(), hemi: g.hemiLight.intensity, sun: g.sunLight.intensity, sunCol: g.sunLight.color.getHex(), env: g.scene.environmentIntensity, sky: g.world.sky.visible, mountains: g.world.mountains.visible };
    fog.color.setHex(0x060403);
    (g.scene.background as THREE.Color).setHex(0x060403);
    fog.near = 5;
    fog.far = 50;
    g.hemiLight.intensity = 0.17;
    g.sunLight.intensity = 1.25;
    g.scene.environmentIntensity = 0.16;
    g.sunLight.color.setHex(0xffa860);
    g.world.sky.visible = false;
    g.world.mountains.visible = false;
  }

  private goLight() {
    const s = this.saved;
    if (!s) return;
    const g = this.game;
    const fog = g.scene.fog as THREE.Fog;
    fog.near = s.near;
    fog.far = s.far;
    fog.color.setHex(s.fog);
    (g.scene.background as THREE.Color).setHex(s.fog);
    g.hemiLight.intensity = s.hemi;
    g.sunLight.intensity = s.sun;
    g.scene.environmentIntensity = s.env;
    g.sunLight.color.setHex(s.sunCol);
    g.world.sky.visible = s.sky;
    g.world.mountains.visible = s.mountains;
    g.lampDir = null;
    this.saved = null;
  }

  /** Koşu bitti ya da yakalanıldı: son çekim. */
  private leaveRun() {
    const g = this.game;
    this.goLight();
    this.tunnel?.dispose();
    this.tunnel = null;
    for (const t of this.threats) t.dispose();
    this.threats = [];
    if (this.gate) {
      g.scene.remove(this.gate);
      this.gate = null;
    }
    this.track = this.field;
    this.begin('after', this.def!.after);
    g.hud.flash(this.caught ? '#1a0000' : this.def!.where === 'tunnel' ? '#fff6e4' : '#000000', 1, 0.7);
  }

  /** Açılışı geçer: oyuncu doğrudan dövüşün başına konur. */
  skip() {
    if (this.def) this.finish();
  }

  private finish() {
    const plan = this.plan!;
    const f = this.field.at(this.field.len, frame());
    this.end();
    const g = this.game;
    const p = g.player;
    p.pos.set(f.x, f.y, f.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.faceYaw = f.yaw;
    g.camYaw = f.yaw;
    g.camPitch = -0.08;
    // Kararmışken geçildiyse perde açılır; olağan bitişte de dövüşe yumuşak geçilir.
    g.hud.flash('#000000', 0.85, 0.5);
    plan.done(f);
  }

  /** Sahnede kurulan her şeyi kaldırır. */
  private end() {
    const g = this.game;
    this.goLight();
    for (const a of this.cast.values()) a.dispose();
    this.cast.clear();
    for (const t of this.threats) t.dispose();
    this.threats = [];
    this.tunnel?.dispose();
    this.tunnel = null;
    this.rubble?.dispose();
    this.rubble = null;
    if (this.gate) g.scene.remove(this.gate);
    this.gate = null;
    this.def = null;
    this.plan = null;
    this.hold = -1;
    g.player.staged = null;
    g.hunters.hide(false);
    if (g.camera.fov !== 70) {
      g.camera.fov = 70;
      g.camera.updateProjectionMatrix();
    }
  }

  update(real: number) {
    const def = this.def;
    if (!def) return;
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('Escape')) {
      this.skip();
      return;
    }
    if (this.hold >= 0) {
      this.hold += real;
      if (sculptsPending() > 0 && this.hold < HOLD) return;
      this.hold = -1;
      g.hud.flash('#000000', 1, 0.9);
    }
    this.slow = Math.max(0, this.slow - real);
    const dt = real * (this.slow > 0 ? 0.42 : 1);
    this.clock += dt;
    if (this.stage === 'run') this.updateRun(dt);
    else this.updateTakes(dt, this.stage === 'before' ? def.before : def.after);
    if (!this.def) return;
    this.rubble?.update(dt);
    for (const fx of [g.particles, g.smoke, g.decals, g.rings, g.blasts, g.slashes, g.demolition, g.timber]) fx.update(dt);
    g.bolt.update(dt);
    g.tickSky(dt);
    if (!this.tunnel || this.stage !== 'run') g.villagers.update(dt);
  }

  // ---------------------------------------------------------------- çekimler
  private updateTakes(dt: number, part: Part) {
    const g = this.game;
    const inp = g.input;
    const total = part.takes.reduce((n, x) => n + x.dur, 0);
    let skipTo = -1;
    if (inp.pressed('Enter') || inp.pressed('Space')) {
      let acc = 0;
      for (const x of part.takes) {
        acc += x.dur;
        if (acc > this.t) break;
      }
      skipTo = acc;
    }
    this.t = skipTo >= 0 ? skipTo : this.t + dt;
    for (; this.act < part.acts.length && part.acts[this.act].t <= this.t; this.act++) this.perform(part.acts[this.act]);
    if (this.t >= total) {
      if (this.stage === 'before') this.startRun();
      else this.finish();
      return;
    }
    this.movePlayer(dt);
    for (const a of this.cast.values()) a.update(dt);
    let acc = 0;
    let i = 0;
    while (this.t >= acc + part.takes[i].dur) acc += part.takes[i++].dur;
    const k = part.takes[i];
    const u0 = (this.t - acc) / k.dur;
    const u = u0 * u0 * (3 - 2 * u0);
    const f = this.stage === 'before' ? this.field.at(0, this.at) : this.field.at(this.field.len, this.at);
    const mix = (a: Spot, b: Spot, out: THREE.Vector3) => offset(f, lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u), out);
    mix(k.from, k.to, eye);
    if (this.def!.where !== 'wall') eye.y = Math.max(eye.y, g.world.heightAt(eye.x, eye.z) + 0.5);
    mix(k.look, k.lookTo ?? k.look, look);
    this.fov = k.fov ?? 60;
    this.clearView();
    this.shoot(dt, 0.35, 1);
    // Son karelerde ekran kararır: koşuya kesme değil, geçiş.
    if (this.stage === 'before' && total - this.t < FADE && this.t - dt <= total - FADE) g.hud.fade(FADE);
  }

  /** Kamera ev duvarının içine ya da arkasına düşerse oyuncuya doğru çekilir. */
  private clearView() {
    const g = this.game;
    w.copy(g.player.pos).setY(g.player.pos.y + 1.6);
    for (let i = 1; i <= 10; i++) {
      v.lerpVectors(w, eye, i / 10);
      if (!g.world.solidAt(v.x, v.y, v.z, 0.35) && !g.bricks.blocks(v.x, v.y, v.z)) continue;
      eye.lerpVectors(w, eye, Math.max(0.25, (i - 1.4) / 10));
      return;
    }
  }

  private perform(a: Act) {
    const g = this.game;
    const f = this.stage === 'before' ? this.field.at(0, this.at) : this.field.at(this.field.len, this.at);
    const goal = a.to ? offset(f, a.to[0], 0, a.to[1], new THREE.Vector3()) : null;
    if (a.shake) g.shakeCam(a.shake);
    if (a.who === ME) {
      this.goal = goal;
      this.speed = a.speed ?? 8;
      return;
    }
    const x = a.who ? this.cast.get(a.who) : undefined;
    if (!x) return;
    if (a.bolt !== undefined) {
      g.strikeAt(x.pos.x, x.ground, x.pos.z, 22, a.bolt);
      g.smoke.burst(v.copy(x.pos).setY(x.ground + 3), 26, 13, 2.4, 0xd8d4cc, 3, 2, 5, 1.6);
    }
    if (a.deed) x.act(a.deed, goal, a.speed ?? 0);
    if (a.deed === 'roar' || a.deed === 'rise') g.audio.giantRoar(x.h, x.pos.x, x.pos.z);
  }

  private movePlayer(dt: number) {
    const g = this.game;
    const p = g.player;
    let want = 0;
    if (this.goal) {
      const dx = this.goal.x - p.pos.x;
      const dz = this.goal.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.35) {
        want = this.speed;
        const yaw = Math.atan2(dx, dz);
        p.vel.set(Math.sin(yaw) * this.pace, 0, Math.cos(yaw) * this.pace);
        p.pos.addScaledVector(p.vel, dt);
        p.pos.y = g.world.groundAt(p.pos.x, p.pos.z, p.pos.y + 0.6);
        p.staged!.gaze = yaw;
      }
    } else {
      // Konuşana bakar.
      const first = this.cast.values().next().value as Actor | undefined;
      if (first?.human && first.body.root.visible) {
        const yaw = Math.atan2(first.pos.x - p.pos.x, first.pos.z - p.pos.z);
        p.staged!.gaze = yaw;
        p.faceYaw = turnToward(p.faceYaw, yaw, 2.5 * dt);
      }
    }
    if (want === 0) p.vel.set(0, 0, 0);
    this.pace = lerp(this.pace, want, 1 - Math.exp(-dt * 6));
    p.onGround = true;
    p.animate(dt);
  }

  // ---------------------------------------------------------------- koşu
  private updateRun(dt: number) {
    const g = this.game;
    const inp = g.input;
    const p = g.player;
    const run = this.run;
    let key: DodgeKey | null = null;
    for (const [k, codes] of KEYS) if (key === null && codes.some((c) => inp.pressed(c))) key = k;
    const beat = run.beats[run.i];
    const lane = this.plan!.lane ?? 2.1;
    for (const e of run.tick(dt, key)) {
      if (e.type === 'warn') g.audio.block();
      else if (e.type === 'answer') {
        if (e.ok) {
          if (beat.side === 'top') this.duckT = 99;
          else {
            this.laneWant = beat.side === 'left' ? lane : -lane;
            this.laneT = 99;
          }
          g.audio.gas();
        } else {
          g.audio.clang();
        }
      } else if (e.type === 'impact') {
        this.laneT = 0.32;
        if (this.duckT > 0) this.duckT = 0.26;
        this.mark = { ok: e.ok, t: 0.8 };
        if (e.ok) {
          // Kıl payı: bir an yavaşlar.
          this.slow = 0.3;
          g.audio.pickup();
        } else {
          p.hp = hurtHp(p.hp, p.maxHp);
          this.stumbleT = 0.5;
          g.audio.hurt();
          g.shakeCam(1);
          g.hud.flash('#8f0f0a', 0.6, 0.5);
        }
      } else if (e.type === 'caught') {
        this.caught = true;
        this.leaveRun();
        return;
      } else if (e.type === 'done') {
        this.leaveRun();
        return;
      }
    }
    if (this.mark && (this.mark.t -= dt) <= 0) this.mark = null;
    run.beats.forEach((b, i) => this.threats[i].update(run.t - b.t, dt));
    // Şerit: sıyrılan yana kayar, tehlike geçince ortaya döner.
    this.laneT -= dt;
    if (this.laneT <= 0) this.laneWant = 0;
    const was = this.lane;
    this.lane = lerp(this.lane, this.laneWant, 1 - Math.exp(-dt * (this.laneWant === 0 ? 5 : 11)));
    const side = dt > 0 ? (this.lane - was) / dt : 0;
    this.duckT -= dt;
    // Kaymaya darbeden az önce başlar: erken basan da tam altından geçer.
    const due = beat ? beat.t - run.t : 9;
    const duck = this.duckT > 0 && (this.duckT < 1 || due < 0.42);
    const st = p.staged!;
    st.slide = lerp(st.slide, duck ? 1 : 0, 1 - Math.exp(-dt * (duck ? 16 : 8)));
    this.stumbleT = Math.max(0, this.stumbleT - dt);
    const f = this.track.at(run.s, this.at);
    const sway = this.stumbleT > 0 ? Math.sin(this.stumbleT * 18) * this.stumbleT * 0.7 : 0;
    offset(f, this.lane + sway, 0, 0, p.pos);
    if (!this.tunnel) p.pos.y = g.world.groundAt(p.pos.x, p.pos.z, f.y + 0.9);
    const s = Math.sin(f.yaw);
    const c = Math.cos(f.yaw);
    p.vel.set(s * ESCAPE.speed - c * side * 0.55, 0, c * ESCAPE.speed + s * side * 0.55);
    p.onGround = true;
    st.gaze = f.yaw;
    p.animate(dt);
    if (Math.random() < dt * 12 && st.slide < 0.5) g.smoke.emit(p.pos.x, p.pos.y + 0.1, p.pos.z, 0, 0.7, 0, 0.6, this.tunnel ? 0x5a5046 : 0xa89a82, 0.3, 0.35, 1.2);
    if (st.slide > 0.5) for (let i = 0; i < 2; i++) g.smoke.emit(p.pos.x + (Math.random() - 0.5), p.pos.y + 0.1, p.pos.z + (Math.random() - 0.5), -s * 2, 1, -c * 2, 0.7, this.tunnel ? 0x6a5e50 : 0xb0a288, 0.3, 0.5, 1.4);
    this.tunnel?.update(dt, run.s);

    // Kamera koşanın ardında, yolun kıvrımını izler.
    const back = this.tunnel ? 5.1 : 6.4;
    const cf = this.track.at(run.s - back, frame());
    offset(cf, this.lane * 0.45, 2.35 - st.slide * 0.55, 0, eye);
    if (!this.tunnel) eye.y = Math.max(eye.y, g.world.heightAt(eye.x, eye.z) + 1);
    this.track.at(run.s + 9, cf);
    offset(cf, this.lane * 0.25, 1.45 - st.slide * 0.3, 0, look);
    this.roll = lerp(this.roll, clamp(-side * 0.02, -0.16, 0.16), 1 - Math.exp(-dt * 8));
    this.fov = this.slow > 0 ? 70 : 82;
    if (this.tunnel) {
      // Işık koşanın biraz ardından, omuz üstünden gelir: önündeki eller aydınlanır.
      g.lampDir = (g.lampDir ?? new THREE.Vector3()).set(-s * 0.62 - c * 0.3, 0.62, -c * 0.62 + s * 0.3).normalize();
    }
    this.shoot(dt, 1, 7);
  }

  /** Kamerayı yerine koyar: el kamerası salınımı, sarsıntı, yatış ve görüş açısı. */
  private shoot(dt: number, sway: number, rate: number) {
    const g = this.game;
    const cam = g.camera;
    const t = this.clock;
    eye.x += (Math.sin(t * 1.7) * 0.035 + Math.sin(t * 9.1) * 0.02 * sway) * sway;
    eye.y += (Math.sin(t * 2.3 + 1) * 0.03 + Math.abs(Math.sin(t * 10.2)) * 0.05 * (this.stage === 'run' ? 1 : 0)) * sway;
    g.jolt(eye, dt);
    cam.position.copy(eye);
    cam.lookAt(look);
    if (this.stage === 'run' && Math.abs(this.roll) > 1e-4) cam.rotateZ(this.roll);
    const cut = rate === 1;
    const fov = cut ? this.fov : lerp(cam.fov, this.fov, 1 - Math.exp(-dt * rate));
    if (Math.abs(cam.fov - fov) > 0.02) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    g.camYaw = Math.atan2(look.x - eye.x, look.z - eye.z);
  }

  /** HUD için. */
  view(): IntroView | null {
    const def = this.def;
    if (!def) return null;
    if (this.hold >= 0) return { text: '', label: def.label, title: def.title, first: true, run: null };
    if (this.stage === 'run') {
      const q = this.run.prompt;
      return {
        text: def.run.text, label: def.label, title: def.title, first: false,
        run: { key: q?.key ?? null, left: q?.left ?? 0, answer: q?.answer ?? null, misses: this.run.misses, n: this.run.i, of: this.run.beats.length, mark: this.mark ? (this.mark.ok ? 'ok' : 'bad') : '' },
      };
    }
    const part = this.stage === 'before' ? def.before : def.after;
    let acc = 0;
    let i = 0;
    while (i < part.takes.length - 1 && this.t >= acc + part.takes[i].dur) acc += part.takes[i++].dur;
    const text = this.stage === 'after' && this.caught ? 'Yakalandın — son anda kurtuldun ama yaralısın.' : part.takes[i].text;
    return { text, label: def.label, title: def.title, first: this.stage === 'after', run: null };
  }
}
