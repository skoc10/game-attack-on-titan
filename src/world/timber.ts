import * as THREE from 'three';
import type { Game } from '../game';
import { fallStep } from '../systems/rampage';
import type { Tree } from './forest';
import type { Felled } from './world';

const UP = new THREE.Vector3(0, 1, 0);
const G = 30;
/** Aynı anda görünen devrik/uçan ağaç sayısı. */
const MAX = 26;
/** Yerdeki ağacın kaldığı ve söküldüğü yerde yeniden bittiği süre (sn); oyuncu yakındayken bitmez. */
const LIE = 14;
const REGROW = 110;
const REGROW_FAR = 170;

type Mode = 'fall' | 'lie' | 'held' | 'fly' | 'off';

interface Log {
  rig: THREE.Group;
  mesh: THREE.Mesh;
  mode: Mode;
  t: number;
  h: number;
  leaf: number;
  /** Devrilme: yatay eksen, açı ve hızı. */
  axis: THREE.Vector3;
  a: number;
  w: number;
  owner: object | null;
  hands: (() => THREE.Vector3) | null;
  yaw: () => number;
  vel: THREE.Vector3;
  spin: number;
  dmg: number;
  /** Fırlatılan ağacın düşeceği yeri gösteren halka. */
  mark: THREE.Mesh | null;
}

const v = new THREE.Vector3();
const q = new THREE.Quaternion();
const dir = new THREE.Vector3();
const probe = new THREE.Vector3();

/**
 * Devlerin kırdığı ağaçlar: kökünden devrilir, dev onu söküp kaldırır ve avına fırlatır.
 * Ağaçlar oyuncu uzaklaşınca yerinde yeniden biter; orman tükenmez.
 */
export class Timber {
  private readonly logs: Log[] = [];
  private readonly gone: { f: Felled; t: number }[] = [];
  private readonly ringGeo = new THREE.RingGeometry(6.2, 7, 36).rotateX(-Math.PI / 2);
  private readonly ringMat = new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.7, depthWrite: false, fog: false });
  private checkT = 0;
  /** Oyuncunun gördüğü, devlerin devirdiği ağaç sayısı. */
  count = 0;

  constructor(private readonly game: Game) {}

  /** Ağacı yerinden söker ve yerine kendi başına hareket eden bir gövde koyar. */
  private pull(t: Tree): Log | null {
    const g = this.game;
    const f = g.world.fell(t);
    if (!f) return null;
    this.gone.push({ f, t: REGROW });
    this.count++;
    // Ağaca kancalı oyuncunun kancası boşa çıkar.
    const gr = g.player.grapple;
    if (gr.active && !gr.giant && Math.hypot(gr.anchor.x - t.x, gr.anchor.z - t.z) < t.r + 4 && gr.anchor.y < t.y + t.h * 1.1) {
      gr.release();
      g.hud.callout('AĞAÇ KIRILDI');
    }
    const mesh = new THREE.Mesh((f.mesh.userData.near ?? f.mesh.geometry) as THREE.BufferGeometry, f.mesh.material);
    f.matrix.decompose(v, mesh.quaternion, mesh.scale);
    mesh.castShadow = true;
    const rig = new THREE.Group();
    rig.position.set(t.x, t.y, t.z);
    rig.add(mesh);
    g.scene.add(rig);
    const log: Log = { rig, mesh, mode: 'fall', t: 0, h: t.h, leaf: t.kind === 0 ? 0x2f5a34 : 0x4a7a3a, axis: new THREE.Vector3(1, 0, 0), a: 0, w: 0, owner: null, hands: null, yaw: () => 0, vel: new THREE.Vector3(), spin: 0, dmg: 0, mark: null };
    this.logs.push(log);
    while (this.logs.length > MAX) this.remove(this.logs[0]);
    // Kök topraktan kopar, yapraklar saçılır.
    v.set(t.x, t.y + 0.8, t.z);
    g.particles.burst(v, 18, 11, 0.9, 0x6b5a3a, 2);
    v.y = t.y + t.h * 0.6;
    g.particles.burst(v, 26, 13, 1.2, log.leaf, 3);
    return log;
  }

  /** Dünyadaki çamların `h` m boyunda bir eşi: ortası sıfırda, tepesi yukarı bakar. Sahneye eklenir. */
  model(h: number) {
    const src = this.game.world.trees.find((t) => t.kind === 0 && t.mesh)?.mesh;
    const rig = new THREE.Group();
    if (src) {
      const m = new THREE.Mesh((src.userData.near ?? src.geometry) as THREE.BufferGeometry, src.material);
      m.scale.set(h * 0.05, h, h * 0.05);
      m.position.y = -h / 2;
      m.castShadow = true;
      rig.add(m);
    }
    this.game.scene.add(rig);
    return rig;
  }

  /** Ağacı `from` noktasından uzağa doğru devirir. */
  fell(t: Tree, from: THREE.Vector3) {
    const log = this.pull(t);
    if (!log) return false;
    dir.set(t.x - from.x, 0, t.z - from.z);
    if (dir.lengthSq() < 0.01) dir.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    dir.normalize();
    log.axis.crossVectors(UP, dir).normalize();
    log.a = 0.08;
    log.w = 0.5;
    this.game.audio.crumble(t.x, t.z, 0.45);
    return true;
  }

  /** (x, z) çevresinde `r` metredeki ağaçları (en çok `max`) devirir. */
  fellNear(x: number, z: number, r: number, from: THREE.Vector3, max = 6) {
    let n = 0;
    while (n < max) {
      const t = this.game.world.nearestTree(x, z, r);
      if (!t || !this.fell(t, from)) break;
      n++;
    }
    return n;
  }

  /** Dev ağacı koparır (boyu en çok `max` m'lik parça): fırlatana ya da bırakana dek iki elinin arasında yatay durur. */
  grip(owner: object, t: Tree, hands: () => THREE.Vector3, yaw: () => number, max = 99) {
    this.drop(owner);
    const log = this.pull(t);
    if (!log) return false;
    const k = Math.min(1, max / log.h);
    log.rig.scale.setScalar(k);
    log.h *= k;
    log.mode = 'held';
    log.owner = owner;
    log.hands = hands;
    log.yaw = yaw;
    this.game.audio.crumble(t.x, t.z, 0.7);
    return true;
  }

  holds(owner: object) {
    return this.logs.some((l) => l.owner === owner);
  }

  /** Elindeki ağacı bırakır (saldırısı kesildi): ağaç olduğu yere düşer. */
  drop(owner: object) {
    const l = this.logs.find((x) => x.owner === owner);
    if (!l) return;
    l.owner = null;
    l.hands = null;
    l.mode = 'fly';
    l.dmg = 0;
    l.spin = 0.4;
    l.vel.set(0, 0, 0);
  }

  /** Elindeki ağacı (tx, tz)'ye fırlatır; düşeceği yer kızıl halkayla belli olur. */
  hurl(owner: object, tx: number, tz: number, dmg: number) {
    const l = this.logs.find((x) => x.owner === owner);
    if (!l) return false;
    const g = this.game;
    const p = l.rig.position;
    const ty = g.world.heightAt(tx, tz);
    const d = Math.hypot(tx - p.x, tz - p.z);
    const T = Math.max(0.9, Math.min(2.4, d / 48));
    l.vel.set((tx - p.x) / T, (ty + 1 - p.y) / T + 0.5 * G * T, (tz - p.z) / T);
    l.owner = null;
    l.hands = null;
    l.mode = 'fly';
    l.spin = 6.5;
    l.dmg = dmg;
    l.mark = new THREE.Mesh(this.ringGeo, this.ringMat);
    l.mark.position.set(tx, ty + 0.25, tz);
    g.scene.add(l.mark);
    g.audio.swing();
    return true;
  }

  private unmark(l: Log) {
    if (l.mark) this.game.scene.remove(l.mark);
    l.mark = null;
  }

  private remove(l: Log) {
    const i = this.logs.indexOf(l);
    if (i >= 0) this.logs.splice(i, 1);
    this.unmark(l);
    l.mode = 'off';
    this.game.scene.remove(l.rig);
  }

  /** Gövde yere değdi: toz, yaprak ve gürültü. */
  private thud(l: Log, at: THREE.Vector3, k: number) {
    const g = this.game;
    const d = Math.hypot(at.x - g.player.pos.x, at.z - g.player.pos.z);
    if (d > 420) return;
    g.smoke.burst(at, 5, 6, 1.6, 0xa39a86, l.h * 0.25, 1, 3, 1.5);
    g.particles.burst(at, Math.round(24 * k), 12, 1.3, l.leaf, l.h * 0.3);
    if (d < 200) g.audio.stomp(0.35 * k + 0.2);
    g.shakeCam(Math.max(0, 0.35 * k - d / 160));
  }

  update(dt: number) {
    const g = this.game;
    const w = g.world;
    const p = g.player;
    for (let i = this.logs.length - 1; i >= 0; i--) {
      const l = this.logs[i];
      const pos = l.rig.position;
      l.t += dt;
      if (l.mode === 'fall') {
        const s = fallStep(l.a, l.w, dt, l.h);
        l.a = s.a;
        l.w = s.w;
        l.rig.quaternion.setFromAxisAngle(l.axis, l.a);
        if (s.down) {
          l.mode = 'lie';
          l.t = 0;
          dir.copy(UP).applyQuaternion(l.rig.quaternion);
          v.copy(pos).addScaledVector(dir, l.h * 0.55);
          v.y = w.heightAt(v.x, v.z) + 0.6;
          this.thud(l, v, 1);
          // Altında kalan yaya ezilir.
          const ax = p.pos.x - pos.x;
          const az = p.pos.z - pos.z;
          const along = ax * dir.x + az * dir.z;
          const side = Math.abs(ax * dir.z - az * dir.x);
          if (!p.dead && p.mode !== 'titan' && along > 0 && along < l.h && side < 2.2 && p.pos.y < pos.y + 4) p.takeHit(16, pos, 8);
        }
      } else if (l.mode === 'lie') {
        if (l.t > LIE) pos.y -= dt * 0.9;
        if (l.t > LIE + 5) this.remove(l);
      } else if (l.mode === 'held' && l.hands) {
        // Gövdenin ortası ellerin arasında; ağaç devin omuz hizasına paralel yatar.
        const h = l.hands();
        dir.set(Math.cos(l.yaw()), 0.08, -Math.sin(l.yaw())).normalize();
        q.setFromUnitVectors(UP, dir);
        l.rig.quaternion.slerp(q, 1 - Math.exp(-dt * 9));
        v.copy(UP).applyQuaternion(l.rig.quaternion);
        const u = 1 - Math.exp(-dt * 14);
        pos.lerp(h.addScaledVector(v, -l.h * 0.35), u);
      } else if (l.mode === 'fly') {
        l.vel.y -= G * dt;
        pos.addScaledVector(l.vel, dt);
        q.setFromAxisAngle(UP, l.spin * dt);
        l.rig.quaternion.premultiply(q);
        v.copy(UP).applyQuaternion(l.rig.quaternion);
        const mid = v.multiplyScalar(l.h * 0.35).add(pos);
        if (l.dmg > 0) {
          this.ringMat.opacity = 0.45 + Math.sin(l.t * 20) * 0.3;
          if (Math.random() < 0.4) g.particles.emit(mid.x, mid.y, mid.z, 0, -1, 0, 0.9, l.leaf, 0, 0.8);
        }
        // Oyuncunun gövdeye en yakın noktaya uzaklığı: uzun ağacın ucu da vurur.
        dir.copy(UP).applyQuaternion(l.rig.quaternion);
        const u = Math.max(0, Math.min(l.h, dir.dot(probe.copy(p.pos).sub(pos))));
        const near = probe.copy(pos).addScaledVector(dir, u).distanceTo(p.pos);
        const wide = p.mode === 'titan' ? p.titan.def.radius + 3 : 2.4;
        const direct = l.dmg > 0 && !p.dead && near < wide;
        if (!direct && mid.y > w.heightAt(mid.x, mid.z) + 0.8) continue;
        if (l.dmg > 0) {
          this.unmark(l);
          if (!p.dead && (direct || (near < wide + 4 && Math.abs(p.pos.y - mid.y) < 5))) p.takeHit(l.dmg, mid, 18);
          // Çarptığı evler de yıkılır.
          g.demolition.kickAt(mid.x, mid.z, 3, pos, false);
          g.rings.spawn(mid.x, w.heightAt(mid.x, mid.z), mid.z, 12, 0xd8cdb4, 0.5);
        }
        this.thud(l, mid, l.dmg > 0 ? 1.8 : 1);
        l.dmg = 0;
        // Yere yatık kalır.
        l.mode = 'lie';
        l.t = 0;
        v.copy(UP).applyQuaternion(l.rig.quaternion);
        dir.set(v.x, 0, v.z);
        if (dir.lengthSq() < 0.01) dir.set(1, 0, 0);
        l.rig.quaternion.setFromUnitVectors(UP, dir.normalize());
        pos.y = w.heightAt(pos.x, pos.z) + 0.5;
      }
    }
    // Sökülen ağaçlar, oyuncu uzaktayken yerlerinde yeniden biter.
    this.checkT -= dt;
    if (this.checkT > 0) return;
    this.checkT = 1;
    for (let i = this.gone.length - 1; i >= 0; i--) {
      const r = this.gone[i];
      r.t -= 1;
      if (r.t > 0 || Math.hypot(r.f.tree.x - p.pos.x, r.f.tree.z - p.pos.z) < REGROW_FAR) continue;
      w.replant(r.f);
      this.gone.splice(i, 1);
    }
  }
}
