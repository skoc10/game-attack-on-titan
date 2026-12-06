import * as THREE from 'three';
import type { Game } from '../game';
import type { Giant } from '../enemies/giant';
import { CFG } from '../data/config';

const S = CFG.spear;
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const n = new THREE.Vector3();

interface Shot {
  mesh: THREE.Group;
  vel: THREE.Vector3;
  alive: boolean;
  flown: number;
  /** Saplandı mı; saplandıysa fitilin kalan süresi, saplandığı dev ve devin gövdesine göre yeri. */
  stuck: boolean;
  fuse: number;
  gi: Giant | null;
  local: THREE.Vector3;
  /** Mızrağı oyuncunun koluna bağlayan pim ipi. */
  cord: THREE.Line;
}

/** Saplanan mızrağın kendiliğinden patlamasına kalan süre (sn) ve ipin kopup pimi çektiği uzunluk (m). */
export const FUSE = 7;
export const CORD = 110;

interface Blast {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
}

/** Bir noktanın a-b doğru parçasına uzaklığı. */
export function segmentDistance(p: THREE.Vector3, s0: THREE.Vector3, s1: THREE.Vector3) {
  n.subVectors(s1, s0);
  const len2 = n.lengthSq();
  const dot = (p.x - s0.x) * n.x + (p.y - s0.y) * n.y + (p.z - s0.z) * n.z;
  const t = len2 > 0 ? Math.max(0, Math.min(1, dot / len2)) : 0;
  return Math.hypot(p.x - s0.x - n.x * t, p.y - s0.y - n.y * t, p.z - s0.z - n.z * t);
}

/** Devin gövde ekseni (a → b): ayaktayken dikey, yerdeyken baktığı yöne doğru yatay. */
export function giantAxis(gi: Giant, a: THREE.Vector3, b: THREE.Vector3) {
  if (gi.state === 'downed' || gi.type.crawl) {
    a.set(gi.pos.x, gi.pos.y + gi.h * 0.12, gi.pos.z);
    b.set(gi.pos.x + Math.sin(gi.yaw) * gi.h * 0.9, gi.pos.y + gi.h * 0.2, gi.pos.z + Math.cos(gi.yaw) * gi.h * 0.9);
  } else {
    a.copy(gi.pos);
    b.set(gi.pos.x, gi.pos.y + gi.h * 0.92, gi.pos.z);
  }
}

/**
 * Patlar Mızrak: teçhizattan nişan alınan yöne fırlatılır; bir deve, yapıya ya da yere saplanır ve arkasında bir ip bırakır.
 * Q'ya yeniden basınca pim çekilir ve saplanan mızraklar patlar; ip çok gerilirse ya da fitil biterse kendiliğinden patlar.
 * Patlama enseye yakınsa zırhı delip öldürür, gövdeye yakınsa devi yere serer. Yakınında duran oyuncu da zarar görür.
 */
export class Spears {
  cooldown = 0;
  private readonly shots: Shot[] = [];
  private readonly blasts: Blast[] = [];
  private hintT = 0;

  constructor(scene: THREE.Scene) {
    const shaft = new THREE.CylinderGeometry(0.07, 0.07, 2.4, 6);
    shaft.rotateX(Math.PI / 2);
    const tip = new THREE.ConeGeometry(0.2, 0.9, 6);
    tip.rotateX(Math.PI / 2);
    const steel = new THREE.MeshLambertMaterial({ color: 0x8f979f });
    const hot = new THREE.MeshBasicMaterial({ color: 0xffee66 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const s = new THREE.Mesh(shaft, steel);
      const t = new THREE.Mesh(tip, hot);
      t.position.z = 1.6;
      g.add(s, t);
      g.visible = false;
      scene.add(g);
      const cord = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0x1c1a18 }));
      cord.frustumCulled = false;
      cord.visible = false;
      scene.add(cord);
      this.shots.push({ mesh: g, vel: new THREE.Vector3(), alive: false, flown: 0, stuck: false, fuse: 0, gi: null, local: new THREE.Vector3(), cord });
    }
    const ball = new THREE.SphereGeometry(1, 16, 10);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const mesh = new THREE.Mesh(ball, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.blasts.push({ mesh, mat, t: 0 });
    }
  }

  /** Mızrak fırlatır; atılamadıysa nedenini bildirir. */
  fire(game: Game) {
    const p = game.player;
    if (p.dead || p.mode === 'titan') return false;
    // Saplanmış mızrak varsa Q pimi çeker: hepsi birden patlar.
    if (this.detonate(game)) return true;
    if (this.cooldown > 0) return false;
    if (p.spears <= 0) {
      game.hud.toast('Mızrağın yok — sarı ışıklı sandık ya da köy ara');
      this.cooldown = 0.5;
      return false;
    }
    const shot = this.shots.find((s) => !s.alive);
    if (!shot) return false;
    // Mızrak koldaki kızağından çıkar: fırlatma hareketi yok, kol neredeyse oradan ateşlenir.
    p.spearOrigin(a);
    p.spears -= 1;
    this.cooldown = S.cooldown;
    // Nişan: imlecin gösterdiği yüzey, yoksa bakış yönünde uzak bir nokta.
    if (game.aim) b.copy(game.aim.point);
    else b.copy(game.camera.position).addScaledVector(game.aimDir, 140);
    b.sub(a).normalize();
    shot.mesh.position.copy(a).addScaledVector(b, 1.2);
    // Ateşleme: kızaktan geriye doğru kısa bir alev ve duman.
    game.particles.burst(a, 10, 9, 0.3, 0xffb04a, 0.6);
    for (let i = 0; i < 6; i++) game.smoke.emit(a.x, a.y, a.z, -b.x * (3 + i), -b.y * (3 + i) + 1, -b.z * (3 + i), 0.7 + i * 0.08, 0xd8d8d4, 1, 0.6, 1.4);
    shot.vel.copy(b).multiplyScalar(S.speed).addScaledVector(p.vel, 0.35);
    shot.alive = true;
    shot.stuck = false;
    shot.gi = null;
    shot.flown = 0;
    shot.mesh.visible = true;
    game.audio.spearFire();
    // Geri tepme: oyuncuyu hafifçe geriye iter.
    p.vel.addScaledVector(b, -3);
    return true;
  }

  /** Pimi çeker: saplanmış bütün mızraklar patlar. Patlayan olduysa true döner. */
  detonate(game: Game) {
    let n = 0;
    for (const s of this.shots) {
      if (!s.alive || !s.stuck) continue;
      this.boom(s, game);
      n++;
    }
    if (n > 0) {
      this.cooldown = Math.max(this.cooldown, 0.3);
      game.hud.callout('PİM ÇEKİLDİ');
    }
    return n > 0;
  }

  /** Saplanmış, patlamayı bekleyen mızrak sayısı. */
  get armed() {
    return this.shots.filter((s) => s.alive && s.stuck).length;
  }

  private boom(s: Shot, game: Game) {
    this.explode(s.mesh.position, game);
    s.alive = false;
    s.stuck = false;
    s.gi = null;
    s.mesh.visible = false;
    s.cord.visible = false;
  }

  update(dt: number, game: Game) {
    if (this.cooldown > 0) this.cooldown -= dt;
    for (const s of this.shots) {
      if (!s.alive) continue;
      if (s.stuck) {
        // Saplandığı devle birlikte taşınır; dev ölürse, fitil biterse ya da ip gerilirse patlar.
        if (s.gi) s.gi.body.root.localToWorld(s.mesh.position.copy(s.local));
        s.fuse -= dt;
        const far = s.mesh.position.distanceTo(game.player.pos) > CORD;
        if (s.fuse <= 0 || far || (s.gi && (!s.gi.alive || s.gi.gone)) || game.player.dead) {
          if (far) game.hud.toast('İp gerildi — pim çekildi');
          this.boom(s, game);
        }
        continue;
      }
      const steps = 3;
      const h = dt / steps;
      for (let i = 0; i < steps && s.alive; i++) {
        s.vel.y -= S.gravity * h;
        s.mesh.position.addScaledVector(s.vel, h);
        s.flown += s.vel.length() * h;
        const pos = s.mesh.position;
        const hit = this.touching(pos, game);
        if (s.flown > S.range) this.boom(s, game);
        else if (hit || pos.y <= game.world.heightAt(pos.x, pos.z) + 0.15 || game.world.solidAt(pos.x, pos.y, pos.z, 0.1)) {
          // Saplanır: patlamak için pimin çekilmesini bekler.
          s.stuck = true;
          s.fuse = FUSE;
          s.gi = hit;
          if (hit) hit.body.root.worldToLocal(s.local.copy(pos));
          game.audio.hit();
          game.particles.burst(pos, 10, 6, 0.3, 0xfff0a0, 0.5);
          if (this.hintT <= 0) {
            this.hintT = 20;
            game.hud.toast('Mızrak saplandı — Q ile pimi çek ve patlat');
          }
          break;
        }
      }
      if (s.alive && !s.stuck) {
        b.copy(s.mesh.position).add(s.vel);
        s.mesh.lookAt(b);
        const p = s.mesh.position;
        game.particles.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2, 0.5, 0xfff0a0, 2);
        game.particles.emit(p.x, p.y, p.z, 0, 0, 0, 0.9, 0x9a9a9a, 3);
      }
    }
    if (this.hintT > 0) this.hintT -= dt;
    // Pim ipi: oyuncunun kolundan mızrağa uzanır.
    for (const s of this.shots) {
      s.cord.visible = s.alive;
      if (!s.alive) continue;
      game.player.spearOrigin(a);
      const pos = s.cord.geometry.attributes.position as THREE.BufferAttribute;
      pos.setXYZ(0, a.x, a.y, a.z);
      pos.setXYZ(1, s.mesh.position.x, s.mesh.position.y, s.mesh.position.z);
      pos.needsUpdate = true;
    }
    for (const bl of this.blasts) {
      if (!bl.mesh.visible) continue;
      bl.t += dt;
      const u = bl.t / 0.45;
      if (u >= 1) {
        bl.mesh.visible = false;
        continue;
      }
      bl.mesh.scale.setScalar(S.radius * (0.25 + 0.75 * (1 - (1 - u) ** 3)));
      bl.mat.opacity = 0.85 * (1 - u) ** 1.6;
    }
  }

  private touching(pos: THREE.Vector3, game: Game): Giant | null {
    for (const gi of game.giants) {
      if (!gi.alive) continue;
      const span = gi.h + 6;
      if (Math.abs(gi.pos.x - pos.x) > span || Math.abs(gi.pos.z - pos.z) > span) continue;
      giantAxis(gi, a, b);
      if (segmentDistance(pos, a, b) < gi.radius * 1.15 + 0.3) return gi;
    }
    return null;
  }

  private explode(at: THREE.Vector3, game: Game) {
    const p = game.player;
    const blast = this.blasts.find((x) => !x.mesh.visible) ?? this.blasts[0];
    blast.mesh.position.copy(at);
    blast.mesh.scale.setScalar(1);
    blast.mesh.visible = true;
    blast.t = 0;
    game.particles.burst(at, 70, 34, 0.7, 0xffb040, 1.5);
    game.particles.burst(at, 40, 22, 0.5, 0xfff4c0, 1);
    game.particles.burst(at, 50, 9, 2.2, 0x777777, 3, 5, 3.2, 2);
    game.rings.spawn(at.x, Math.min(at.y, game.world.heightAt(at.x, at.z) + 0.2), at.z, S.radius * 2.2, 0xffc060, 0.5);
    const dist = at.distanceTo(p.pos);
    game.audio.explosion(at.x, at.z);
    game.shakeCam(Math.max(0.2, 1.3 - dist / 70));

    game.killBy = 'spear';
    let kills = 0;
    let downs = 0;
    for (const gi of [...game.giants]) {
      if (!gi.alive) continue;
      if (Math.abs(gi.pos.x - at.x) > gi.h + 20 || Math.abs(gi.pos.z - at.z) > gi.h + 20) continue;
      gi.napeWorld(n);
      if (n.distanceTo(at) < S.radius * 0.55 + gi.napeRadius) {
        // Enseye yakın patlama zırhı deler.
        if (gi.hitNape(game, true, true) === 'kill') kills++;
        continue;
      }
      giantAxis(gi, a, b);
      if (segmentDistance(at, a, b) > S.radius + gi.radius) continue;
      if (gi.heavy) {
        gi.hitLeg(true);
        gi.hitLeg(true);
        gi.stun(1.5);
      } else if (gi.hitLeg(true, true) === 'down') downs++;
      else gi.stun(2);
    }
    game.killBy = null;
    if (kills === 0 && downs > 0) game.hud.toast(downs > 1 ? `${downs} dev yere serildi — enselerine vur!` : 'Dev yere serildi — ensesine vur!');
    if (dist < S.selfRadius) {
      game.hud.toast('Patlamaya çok yakındın!');
      p.takeHit(S.selfDmg * (1 - dist / S.selfRadius / 2), at, 16);
    }
  }
}
