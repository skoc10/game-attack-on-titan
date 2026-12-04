import * as THREE from 'three';
import type { Game } from '../game';
import { CFG } from '../data/config';
import { angDiff } from '../core/rng';
import { buildHumanoid, disposeHumanoid, type HairStyle, type Humanoid } from '../enemies/humanoid';
import type { Giant } from '../enemies/giant';
import type { Village } from './layout';

/** Bir köylü: köyünde dolaşır; ara sıra köyün dışına, tarlalara çıkar. Dışarıdayken devler onu yiyebilir. */
interface Villager {
  h: Humanoid;
  village: Village;
  /** Yürüdüğü yer. */
  tx: number;
  tz: number;
  yaw: number;
  phase: number;
  waitT: number;
  /** Köyün dışına çıktı (tarlada, yolda). */
  out: boolean;
  /** Devden kaçıyor. */
  flee: boolean;
  /** Onu yemeye gelen dev, yeme süresi ve yakalandığı an ayaktaki yeri. */
  eater: Giant | null;
  eatT: number;
}

const SKINS = [0xf2cfae, 0xe8c4a0, 0xd9a982, 0xc99a78, 0xb98a68];
const CLOTH = [0x7a5a3a, 0x5a6a4a, 0x8a3a2a, 0x4a5a7a, 0x9a8a6a, 0x6a4a5a];
const HAIRS: HairStyle[] = ['short', 'long', 'bob', 'ponytail', 'short'];
const v = new THREE.Vector3();

/**
 * Köylüler: oyuncunun yakınındaki köylerde dolaşırlar. Bazıları köyün dışına çıkar; yakındaki bir dev onları
 * görürse peşlerine düşer, yakalarsa ağzına götürüp yer. Köylü devi görünce köyüne doğru kaçar.
 */
export class Villagers {
  private readonly list: Villager[] = [];
  /** Köylülerin kurulduğu köyler. */
  private readonly active = new Set<Village>();
  private checkT = 0;
  /** Yenen köylü sayısı. */
  eaten = 0;

  constructor(private readonly game: Game) {}

  update(dt: number) {
    const g = this.game;
    const p = g.player.pos;
    const V = CFG.villagers;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      // Yakındaki köylere köylü kurulur, uzaklaşınca kaldırılır.
      for (const vl of g.world.villages) {
        const d = Math.hypot(vl.x - p.x, vl.z - p.z);
        if (d < V.near && !this.active.has(vl) && this.active.size < V.maxVillages) this.populate(vl);
        else if (d > V.far && this.active.has(vl)) this.clearVillage(vl);
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.eater) {
        if (this.eat(c, dt)) {
          this.remove(c);
          this.list.splice(i, 1);
        }
        continue;
      }
      this.walk(c, dt);
    }
  }

  /** Köye birkaç köylü yerleştirir. */
  private populate(vl: Village) {
    const g = this.game;
    this.active.add(vl);
    const n = CFG.villagers.perVillage[0] + Math.floor(Math.random() * (CFG.villagers.perVillage[1] - CFG.villagers.perVillage[0] + 1));
    for (let i = 0; i < n; i++) {
      const r = Math.random;
      const female = r() < 0.5;
      const cloth = CLOTH[Math.floor(r() * CLOTH.length)];
      const h = buildHumanoid(
        1.62 + r() * 0.2,
        {
          skin: SKINS[Math.floor(r() * SKINS.length)],
          top: cloth,
          sleeve: cloth,
          legs: CLOTH[Math.floor(r() * CLOTH.length)],
          boots: 0x4a3222,
          hair: [0x2a1a10, 0x5a3a22, 0x8a6a3a, 0x3a2a1a][Math.floor(r() * 4)],
          hairStyle: HAIRS[Math.floor(r() * HAIRS.length)],
          eye: 0x3a2a1a,
        },
        { style: 'human', outline: 0.0048, head: 1.03, female },
      );
      const a = r() * Math.PI * 2;
      const d = r() * 30;
      const x = vl.x + Math.sin(a) * d;
      const z = vl.z + Math.cos(a) * d;
      h.root.position.set(x, g.world.heightAt(x, z), z);
      g.scene.add(h.root);
      const c: Villager = { h, village: vl, tx: x, tz: z, yaw: r() * 6.28, phase: r() * 6, waitT: r() * 3, out: false, flee: false, eater: null, eatT: 0 };
      this.pickTarget(c);
      this.list.push(c);
    }
  }

  private clearVillage(vl: Village) {
    this.active.delete(vl);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.village !== vl || c.eater) continue;
      this.remove(c);
      this.list.splice(i, 1);
    }
  }

  private remove(c: Villager) {
    this.game.scene.remove(c.h.root);
    disposeHumanoid(c.h);
  }

  /** Sıradaki yürüyüş yeri: çoğunlukla köyün içi, bazen köyün dışında bir tarla. */
  private pickTarget(c: Villager) {
    const V = CFG.villagers;
    const goOut = Math.random() < V.outChance;
    const a = Math.random() * Math.PI * 2;
    const d = goOut ? V.outDist[0] + Math.random() * (V.outDist[1] - V.outDist[0]) : Math.random() * 32;
    c.tx = c.village.x + Math.sin(a) * d;
    c.tz = c.village.z + Math.cos(a) * d;
  }

  private walk(c: Villager, dt: number) {
    const g = this.game;
    const V = CFG.villagers;
    const pos = c.h.root.position;
    const fromHome = Math.hypot(pos.x - c.village.x, pos.z - c.village.z);
    c.out = fromHome > V.inside;
    // En yakın dev: görünce kaçar; köyün dışındaysa dev onu fark edip peşine düşer.
    let near: Giant | null = null;
    let nd: number = V.sight;
    for (const gi of g.giants) {
      if (!gi.alive || gi.heavy || gi.state === 'held') continue;
      const d = Math.hypot(gi.pos.x - pos.x, gi.pos.z - pos.z);
      if (d < nd) {
        nd = d;
        near = gi;
      }
    }
    c.flee = near !== null;
    if (near && c.out) {
      // Dev köylüye yürür; yetişirse yakalar.
      near.lureTo(pos.x, pos.z, 1.5);
      if (nd < near.h * 0.45 + 2) {
        c.eater = near;
        c.eatT = 0;
        near.stun(CFG.villagers.eatTime);
        return;
      }
    }
    let sp = 0;
    if (c.flee && near) {
      // Kaçış: devden uzağa, köyün ortasına doğru koşar.
      c.tx = c.village.x + (c.village.x - near.pos.x) * 0.05;
      c.tz = c.village.z + (c.village.z - near.pos.z) * 0.05;
      sp = V.run;
    } else if (c.waitT > 0) {
      c.waitT -= dt;
    } else {
      sp = V.walk;
    }
    const dx = c.tx - pos.x;
    const dz = c.tz - pos.z;
    const d = Math.hypot(dx, dz);
    if (sp > 0 && d > 0.6) {
      const want = Math.atan2(dx, dz);
      c.yaw += angDiff(want, c.yaw) * Math.min(1, dt * 6);
      pos.x += Math.sin(c.yaw) * sp * dt;
      pos.z += Math.cos(c.yaw) * sp * dt;
      g.world.resolve(pos, 0.35, { trees: true, buildings: true });
      pos.y = g.world.heightAt(pos.x, pos.z);
      c.phase += dt * sp * 3.2;
    } else if (!c.flee && d <= 0.6) {
      c.waitT = 2 + Math.random() * 6;
      this.pickTarget(c);
    }
    // Yürüyüş: bacaklar ve kollar sallanır; kaçarken daha hızlı.
    const s = sp > 0 ? Math.sin(c.phase) * (sp > V.walk ? 0.9 : 0.5) : 0;
    const b = c.h;
    b.root.rotation.y = c.yaw;
    b.legL.rotation.x = s;
    b.legR.rotation.x = -s;
    b.armL.rotation.x = c.flee ? -2.4 + s * 0.4 : -s * 0.7;
    b.armR.rotation.x = c.flee ? -2.4 - s * 0.4 : s * 0.7;
  }

  /** Dev köylüyü eline alıp ağzına götürür ve yer; bitince true döner. */
  private eat(c: Villager, dt: number) {
    const g = this.game;
    const gi = c.eater!;
    const T = CFG.villagers.eatTime;
    if (!gi.alive || gi.gone) {
      // Dev öldü: köylü kurtulur, kaçar.
      c.eater = null;
      c.h.root.position.y = g.world.heightAt(c.h.root.position.x, c.h.root.position.z);
      c.h.root.rotation.x = 0;
      if (Math.hypot(g.player.pos.x - c.h.root.position.x, g.player.pos.z - c.h.root.position.z) < 300) g.hud.toast('Köylüyü kurtardın');
      return false;
    }
    c.eatT += dt;
    // Önce eline alır, sonra ağzına götürür.
    gi.handWorld(v);
    const t = Math.min(1, c.eatT / T);
    const mouthY = gi.pos.y + gi.h * 0.9;
    const pos = c.h.root.position;
    pos.set(v.x + (gi.pos.x - v.x) * t * 0.6, v.y + (mouthY - v.y) * t, v.z + (gi.pos.z - v.z) * t * 0.6);
    c.h.root.rotation.x = Math.sin(c.eatT * 20) * 0.3;
    c.h.legL.rotation.x = Math.sin(c.eatT * 18) * 0.9;
    c.h.legR.rotation.x = -Math.sin(c.eatT * 18) * 0.9;
    if (c.eatT < T) return false;
    g.particles.burst(pos, 26, 6, 0.7, 0xb0201a, 0.5);
    g.audio.bite(0.4);
    this.eaten++;
    if (Math.hypot(g.player.pos.x - pos.x, g.player.pos.z - pos.z) < 300) g.hud.toast(`Bir köylü yendi — köyün dışına çıkanları devlerden koru (${this.eaten})`);
    return true;
  }

  clear() {
    for (const c of this.list) this.remove(c);
    this.list.length = 0;
    this.active.clear();
  }

  /** Haritada gösterilecek köylülerin yeri. */
  get points() {
    return this.list.map((c) => c.h.root.position);
  }
}
