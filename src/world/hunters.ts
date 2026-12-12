import * as THREE from 'three';
import type { Game } from '../game';
import type { Giant } from '../enemies/giant';
import { CFG } from '../data/config';
import { buildHumanoid, disposeHumanoid, type Humanoid } from '../enemies/humanoid';

interface Hunter {
  h: Humanoid;
  rope: THREE.Line;
  pos: THREE.Vector3;
  /** Düşman avcı: dev formundaki oyuncunun ensesine gelir. */
  hostile: boolean;
  state: 'idle' | 'fly' | 'rest' | 'flee';
  target: Giant | null;
  t: number;
  /** Düşman avcının kalan saldırı sayısı. */
  passes: number;
  phase: number;
  slot: number;
}

const HAIR = [0x2a1a10, 0x5a3a22, 0xd9b85a, 0x8a6a3a];
const SKIN = [0xf2cfae, 0xe0b48e, 0xc99a78];
const aim = new THREE.Vector3();
const d = new THREE.Vector3();

/** Hedefin avcıya uygun olup olmadığı: görev devlerine, bölüm sonu devlerine, maketlere ve dost devlere dokunmazlar. */
export function huntable(gi: { alive: boolean; ally: boolean; tag: string; form: unknown; type: { kind: string } }) {
  return gi.alive && !gi.ally && gi.tag === '' && !gi.form && gi.type.kind !== 'boss' && gi.type.kind !== 'dummy';
}

/**
 * Öncü Birliği avcıları: oyuncunun yakınında manevra teçhizatıyla uçar, devlerin ensesine dalarlar.
 * Oyuncu dev formundayken ara sıra bir "karşı birlik" belirir: bu avcılar onun ensesine gelir,
 * dev yumruğu ya da tekmesiyle savrulurlar.
 */
export class Hunters {
  private readonly list: Hunter[] = [];
  private hostileT: number = CFG.hunters.hostileEvery;

  constructor(private readonly game: Game) {
    for (let i = 0; i < CFG.hunters.count; i++) this.list.push(this.make(false, i));
  }

  private make(hostile: boolean, slot: number): Hunter {
    const g = this.game;
    const r = Math.random;
    const cloak = hostile ? 0x3a1a1a : 0x2a5a3a;
    const h = buildHumanoid(
      1.7 + r() * 0.12,
      { skin: SKIN[Math.floor(r() * SKIN.length)], top: cloak, sleeve: cloak, legs: 0xd8d0c0, boots: 0x3a2a1c, hair: HAIR[Math.floor(r() * HAIR.length)], eye: 0x2a2a2a },
      { style: 'human' },
    );
    g.scene.add(h.root);
    const rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x1a1a1a }));
    rope.frustumCulled = false;
    rope.visible = false;
    g.scene.add(rope);
    const p = g.player.pos;
    const a = r() * Math.PI * 2;
    const dist = hostile ? CFG.hunters.hostileFrom : 10 + slot * 4;
    const pos = new THREE.Vector3(p.x + Math.sin(a) * dist, 0, p.z + Math.cos(a) * dist);
    pos.y = g.world.heightAt(pos.x, pos.z);
    return { h, rope, pos, hostile, state: hostile ? 'fly' : 'idle', target: null, t: 0, passes: CFG.hunters.passes, phase: r() * 6, slot };
  }

  private remove(u: Hunter) {
    const g = this.game;
    g.scene.remove(u.h.root, u.rope);
    disposeHumanoid(u.h);
    u.rope.geometry.dispose();
    (u.rope.material as THREE.Material).dispose();
    const i = this.list.indexOf(u);
    if (i >= 0) this.list.splice(i, 1);
  }

  /** Görünen avcı sayıları (dost, düşman). */
  get counts() {
    const foes = this.list.filter((u) => u.hostile).length;
    return { friends: this.list.length - foes, foes };
  }

  /** Dev yumruğu/tekmesi: alandaki düşman avcıları savurur. Kaç avcı savrulduğunu döner. */
  swat(x: number, z: number, radius: number) {
    const g = this.game;
    let n = 0;
    for (const u of [...this.list]) {
      if (!u.hostile || Math.hypot(u.pos.x - x, u.pos.z - z) > radius + 4) continue;
      g.particles.burst(u.pos, 10, 7, 0.4, 0xd8d0c0, 0.5);
      this.remove(u);
      n++;
    }
    if (n > 0) g.hud.toast(n > 1 ? `${n} avcı savruldu` : 'Avcı savruldu');
    return n;
  }

  private pick(u: Hunter): Giant | null {
    const g = this.game;
    const p = g.player.pos;
    let best: Giant | null = null;
    let bd: number = CFG.hunters.seek;
    for (const gi of g.giants) {
      if (!huntable(gi) || this.list.some((o) => o !== u && o.target === gi)) continue;
      if (Math.hypot(gi.pos.x - p.x, gi.pos.z - p.z) > CFG.hunters.leash) continue;
      const dd = Math.hypot(gi.pos.x - u.pos.x, gi.pos.z - u.pos.z);
      if (dd < bd) {
        bd = dd;
        best = gi;
      }
    }
    return best;
  }

  update(dt: number) {
    const g = this.game;
    const C = CFG.hunters;
    const p = g.player;
    const titan = p.mode === 'titan' && !p.dead;
    // Karşı birlik: yalnızca oyuncu dev formundayken, ara sıra.
    if (titan && this.counts.foes === 0) {
      this.hostileT -= dt;
      if (this.hostileT <= 0) {
        this.hostileT = C.hostileEvery;
        if (Math.random() < C.hostileChance) {
          for (let i = 0; i < C.hostileN; i++) this.list.push(this.make(true, i));
          g.hud.callout('KARŞI BİRLİK');
          g.hud.toast('Avcılar ensene geliyor — yumrukla savur');
        }
      }
    } else if (!titan) this.hostileT = C.hostileEvery;

    for (const u of [...this.list]) {
      u.phase += dt * 9;
      u.t -= dt;
      let rope = false;
      if (u.hostile) {
        if (!titan || u.passes <= 0) u.state = 'flee';
        if (u.state === 'flee') {
          // Geri çekilir: oyuncudan uzaklaşıp gözden kaybolur.
          d.set(u.pos.x - p.pos.x, 0, u.pos.z - p.pos.z);
          const l = d.length() || 1;
          u.pos.addScaledVector(d, (C.speed * dt) / l);
          u.pos.y = Math.max(g.world.heightAt(u.pos.x, u.pos.z), u.pos.y - 12 * dt);
          if (l > C.hostileFrom * 1.6) {
            this.remove(u);
            continue;
          }
        } else if (u.state === 'rest') {
          // Darbeden sonra açılır, yeniden dalmak için döner.
          d.set(u.pos.x - p.pos.x, 0, u.pos.z - p.pos.z);
          const l = d.length() || 1;
          u.pos.addScaledVector(d, (C.speed * 0.8 * dt) / l);
          u.pos.y += 6 * dt;
          if (u.t <= 0) u.state = 'fly';
        } else {
          aim.set(p.pos.x, p.pos.y + p.titan.def.height * 0.85, p.pos.z);
          rope = true;
          if (this.fly(u, dt)) {
            p.takeHit(C.hostileDmg, u.pos, 0);
            g.audio.hit();
            u.passes -= 1;
            u.state = 'rest';
            u.t = 1.6;
          }
        }
      } else {
        if (u.target && !huntable(u.target)) u.target = null;
        if (u.state === 'rest') {
          u.pos.y = Math.max(g.world.heightAt(u.pos.x, u.pos.z), u.pos.y - 14 * dt);
          if (u.t <= 0) u.state = 'idle';
        } else if (u.state === 'fly' && u.target) {
          u.target.napeWorld(aim);
          rope = true;
          if (this.fly(u, dt)) {
            const gi = u.target;
            u.target = null;
            u.state = 'rest';
            u.t = C.rest[0] + Math.random() * (C.rest[1] - C.rest[0]);
            g.audio.hit();
            if (Math.random() < C.kill) gi.titanHit(1e7, g, true, u.pos);
          }
        } else {
          u.state = 'idle';
          // Oyuncunun yanında koşar; uygun bir dev görürse ensesine dalar.
          const a = p.faceYaw + Math.PI * 0.75 + u.slot * 0.5;
          const tx = p.pos.x + Math.sin(a) * (C.follow + u.slot * 3);
          const tz = p.pos.z + Math.cos(a) * (C.follow + u.slot * 3);
          d.set(tx - u.pos.x, 0, tz - u.pos.z);
          const l = d.length();
          if (l > C.leash * 1.5) u.pos.set(tx, 0, tz);
          else if (l > 2) u.pos.addScaledVector(d, (Math.min(l, (l > 40 ? C.speed : 9) * dt)) / l);
          u.pos.y = g.world.heightAt(u.pos.x, u.pos.z);
          if (l > 2) u.h.root.rotation.y = Math.atan2(d.x, d.z);
          if (u.t <= 0 && p.mode !== 'titan') {
            u.target = this.pick(u);
            if (u.target) u.state = 'fly';
            else u.t = 1;
          }
        }
      }
      this.pose(u, rope);
    }
  }

  /** Hedef noktaya (`aim`) uçar; vardıysa true döner. */
  private fly(u: Hunter, dt: number) {
    d.subVectors(aim, u.pos);
    const l = d.length();
    if (l < 2.5) return true;
    u.pos.addScaledVector(d, Math.min(l, CFG.hunters.speed * dt) / l);
    u.h.root.rotation.y = Math.atan2(d.x, d.z);
    return false;
  }

  private pose(u: Hunter, rope: boolean) {
    const b = u.h;
    b.root.position.copy(u.pos);
    const air = u.state === 'fly' || (u.state === 'rest' && u.pos.y > this.game.world.heightAt(u.pos.x, u.pos.z) + 0.5) || u.state === 'flee';
    const s = Math.sin(u.phase);
    b.root.rotation.x = air ? 0.9 : 0;
    b.legL.rotation.x = air ? 0.5 : s * 0.7;
    b.legR.rotation.x = air ? 0.2 : -s * 0.7;
    b.armL.rotation.x = air ? -2.4 : -s * 0.6;
    b.armR.rotation.x = air ? -0.6 : s * 0.6;
    u.rope.visible = rope;
    if (rope) {
      const a = u.rope.geometry.getAttribute('position') as THREE.BufferAttribute;
      a.setXYZ(0, u.pos.x, u.pos.y + 1, u.pos.z);
      a.setXYZ(1, aim.x, aim.y, aim.z);
      a.needsUpdate = true;
    }
  }
}
