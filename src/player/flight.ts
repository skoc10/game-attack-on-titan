import * as THREE from 'three';
import type { Game } from '../game';
import { lerp } from '../core/rng';
import { FLIGHT, rush, shotTime, shotWeight, takeoffShot } from '../systems/flight';

const v = new THREE.Vector3();
const m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Kancayla uçuşun kamerası. İki işi vardır: uçarken oyuncu kamerasına gecikme ve hız hissi katmak; kalkışta ise
 * avcının önünden geçip gittiği kısa bir yan çekim göstermek. Çekim yalnızca çizilen kareye uygulanır
 * (`present`/`restore`): nişan ve kontroller hep oyuncunun kendi kamerasına göre çalışır.
 */
export class FlightCam {
  /** Uçuşun yoğunluğu 0..1 (yumuşatılmış). */
  flow = 0;
  /** Kameranın avcının gerisinde kalması: hızlanınca arkada kalır, sonra yetişir. */
  readonly lag = new THREE.Vector3();
  /** Kalkış anında görüş açısının bir an genişlemesi. */
  punch = 0;
  /** Çizilen karedeki hız bulanıklığı. */
  blur = 0;
  private t = -1;
  private since = 99;
  private readonly slowVel = new THREE.Vector3();
  private readonly eye = new THREE.Vector3();
  private readonly keepPos = new THREE.Vector3();
  private readonly keepRot = new THREE.Quaternion();
  private readonly rot = new THREE.Quaternion();
  private keepFov = 70;
  private shown = false;

  constructor(private readonly game: Game) {}

  /** Kalkış çekimi sürüyor mu. */
  get active() {
    return this.t >= 0;
  }

  /** Zamanın akışı. */
  get time() {
    return shotTime(this.t);
  }

  /** Kanca saplandı. `grounded`: avcı yerden mi kalkıyor. */
  launch(anchor: THREE.Vector3, grounded: boolean) {
    const g = this.game;
    const p = g.player;
    this.punch = 1;
    if (grounded) {
      // Taştan iki ayakla itilir: tozu geride, yerde kalır.
      if (anchor.y > p.pos.y + 3) p.vel.y = Math.max(p.vel.y, FLIGHT.hop);
      for (let i = 0; i < 9; i++) {
        const a = Math.random() * Math.PI * 2;
        g.smoke.emit(p.pos.x, p.pos.y + 0.08, p.pos.z, Math.sin(a) * 4.5, 0.25, Math.cos(a) * 4.5, 0.7, 0xa89a82, 0.15, 0.3, 1.5);
      }
      g.rings.spawn(p.pos.x, p.pos.y + 0.12, p.pos.z, 5, 0xe0d4b8, 0.35);
    }
    if (this.active) {
      this.cut();
      return;
    }
    let foe = Infinity;
    for (const gi of g.giants) if (gi.alive && !gi.ally) foe = Math.min(foe, Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z) - gi.radius);
    if (!takeoffShot({ grounded, since: this.since, foe, dist: anchor.distanceTo(p.pos) })) return;
    if (!this.frame(anchor, grounded)) return;
    this.t = 0;
    this.since = 0;
  }

  /** Kameranın duracağı yeri bulur: avcının geçeceği yolun az yanında, alçakta. Önü kapalıysa çekim yapılmaz. */
  private frame(anchor: THREE.Vector3, grounded: boolean) {
    const g = this.game;
    const p = g.player.pos;
    const dx = anchor.x - p.x;
    const dz = anchor.z - p.z;
    const d = Math.hypot(dx, dz);
    // Neredeyse dikine çekiliyorsa bakılan yön kullanılır.
    const yaw = d > 4 ? Math.atan2(dx, dz) : g.camYaw;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const rise = Math.min(1, (anchor.y - p.y) / Math.max(1, d));
    for (const side of [1, -1]) {
      for (const ahead of [4.6, 3.2]) {
        this.eye.set(p.x + s * ahead - c * side * 2.5, p.y + (grounded ? 0.75 : -0.4) + Math.max(0, rise) * 0.8, p.z + c * ahead + s * side * 2.5);
        const floor = g.world.groundAt(this.eye.x, this.eye.z, this.eye.y + 1) + 0.45;
        if (this.eye.y < floor) this.eye.y = floor;
        let clear = true;
        for (let i = 0; i <= 6 && clear; i++) {
          v.set(lerp(p.x, this.eye.x, i / 6), lerp(p.y + 1.2, this.eye.y, i / 6), lerp(p.z, this.eye.z, i / 6));
          if (g.world.solidAt(v.x, v.y, v.z, 0.5)) clear = false;
        }
        if (clear && !g.world.nearestTree(this.eye.x, this.eye.z, 1.4)) return true;
      }
    }
    return false;
  }

  /** Çekimi keser: kamera hemen oyuncuya dönmeye başlar. */
  cut() {
    if (this.t >= 0) this.t = Math.max(this.t, FLIGHT.shot - FLIGHT.back);
  }

  update(dt: number) {
    const g = this.game;
    const p = g.player;
    this.since += dt;
    const speed = p.vel.length();
    const hooked = p.grapple.active || p.grapple2.active;
    const flying = p.mode === 'foot' && !p.dead && !p.onGround && !p.grabbedBy && (hooked || speed > FLIGHT.from);
    this.flow = lerp(this.flow, flying ? 1 : 0, 1 - Math.exp(-dt * (flying ? 3.5 : 5)));
    this.punch *= Math.exp(-dt * 3.2);
    if (this.t >= 0) {
      this.t += dt;
      const inp = g.input;
      if (!hooked || inp.mousePressed(2) || inp.pressed('Space') || p.swinging) this.cut();
      if (this.t >= FLIGHT.shot || p.mode !== 'foot' || p.dead || p.grabbedBy) this.t = -1;
    }
    // Yumuşatılmış hız gerçek hızın gerisinden gelir; aradaki fark kameranın geride kalışıdır.
    this.slowVel.lerp(p.vel, 1 - Math.exp(-dt * 3.4));
    if (this.slowVel.distanceTo(p.vel) > 60) this.slowVel.copy(p.vel);
    this.lag.copy(this.slowVel).sub(p.vel).multiplyScalar(0.075);
    // Yavaşlarken öne taşma azdır: kamera çarpılan duvarın içine girmesin.
    if (this.lag.dot(p.vel) > 0) this.lag.multiplyScalar(0.25);
    this.lag.clampLength(0, 1.5).multiplyScalar(this.flow);
    this.blur = rush(speed) * this.flow;
  }

  /** Çizimden hemen önce: çekim sürüyorsa kamerayı çekimin yerine alır. */
  present() {
    const w = shotWeight(this.t);
    if (w <= 0) return;
    const cam = this.game.camera;
    const p = this.game.player;
    this.shown = true;
    this.keepPos.copy(cam.position);
    this.keepRot.copy(cam.quaternion);
    this.keepFov = cam.fov;
    // Kamera yerinde durur, yanından geçen avcıyı izler.
    v.set(p.pos.x + p.vel.x * 0.03, p.pos.y + 1.05, p.pos.z + p.vel.z * 0.03);
    m.lookAt(this.eye, v, UP);
    this.rot.setFromRotationMatrix(m);
    cam.position.lerp(this.eye, w);
    cam.quaternion.slerp(this.rot, w);
    cam.fov = lerp(cam.fov, 56 + Math.min(16, this.eye.distanceTo(v) < 4 ? (4 - this.eye.distanceTo(v)) * 6 : 0), w);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** Çizimden sonra oyuncunun kamerası geri gelir. */
  restore() {
    if (!this.shown) return;
    this.shown = false;
    const cam = this.game.camera;
    cam.position.copy(this.keepPos);
    cam.quaternion.copy(this.keepRot);
    cam.fov = this.keepFov;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
}
