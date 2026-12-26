import * as THREE from 'three';
import { woodMaterial } from '../core/masonry';
import { Giant } from '../enemies/giant';
import { shifterType } from '../enemies/giantTypes';
import type { Game } from '../game';
import { CFG } from '../data/config';
import { angDiff, lerp } from '../core/rng';
import { applyGait, autoBend, buildHumanoid, disposeHumanoid, setLean, setTwist, settleHips, type HairStyle, type Humanoid } from '../enemies/humanoid';
import { gaitPose, noise1, runAmount, strideLength } from '../systems/gait';
import { DISTRICTS, type Village } from './layout';
import { rollTitan, TITANS, type TitanId } from '../data/titans';

/** Köylülerin yaşadığı yer: köy, şehir ya da kapı kasabası. `r` içi sayılan yarıçap. */
interface Site {
  x: number;
  z: number;
  r: number;
  zone: number;
  /** Şehir ya da kasaba (kalabalık, iş yapan halk; devler giremez). */
  town: boolean;
}

type Job = 'walk' | 'hammer' | 'carry' | 'sweep' | 'farm';

/** Bir köylü: köyünde dolaşır; ara sıra köyün dışına, tarlalara çıkar. Dışarıdayken devler onu yiyebilir. */
interface Villager {
  h: Humanoid;
  village: Site;
  /** İşi: dolaşmak, çekiç vurmak, kasa taşımak, süpürmek, tarla çapalamak. */
  job: Job;
  /** İşin yeri (taşımada iki uç). */
  wx: number;
  wz: number;
  bx: number;
  bz: number;
  /** İşte kullandığı eşya (çekiç, kasa, süpürge, çapa). */
  prop: THREE.Object3D | null;
  /** Gizli dönüşümcüyse hangi devin iğnesini taşıdığı; gözcü gözlüğüyle gözleri parlar. */
  shifter: TitanId | null;
  eyes: THREE.Group | null;
  /** Vurulan dönüşümcünün deve dönüşmesine kalan süre (kaçarken). */
  revealT: number;
  hurtT: number;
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
/** Kasa taşırken kollar: üst kol aşağıda, dirsek dik, eller kasanın iki yanında. */
const HOLD = { arm: -0.28, fore: -1.35, in: 0.06 };
const v = new THREE.Vector3();

/**
 * Köylüler: oyuncunun yakınındaki köylerde dolaşırlar. Bazıları köyün dışına çıkar; yakındaki bir dev onları
 * görürse peşlerine düşer, yakalarsa ağzına götürüp yer. Köylü devi görünce köyüne doğru kaçar.
 */
export class Villagers {
  private readonly list: Villager[] = [];
  /** Köylülerin kurulduğu köyler. */
  private readonly active = new Set<Site>();
  /** Bütün yerleşimler: köyler, şehir ve kapı kasabaları. */
  private sites: Site[] | null = null;
  private hurtToastT = 0;
  private checkT = 0;
  /** Yenen köylü sayısı. */
  eaten = 0;

  constructor(private readonly game: Game) {}

  update(dt: number) {
    const g = this.game;
    const p = g.player.pos;
    const V = CFG.villagers;
    if (this.hurtToastT > 0) this.hurtToastT -= dt;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      if (!this.sites) {
        const W = CFG.world;
        this.sites = [
          { x: 0, z: 0, r: W.walls[0].r - 40, zone: 0, town: true },
          ...DISTRICTS.map((d) => ({ x: d.x, z: d.z, r: d.r * 0.85, zone: d.ring + 1, town: true })),
          ...g.world.villages.map((v: Village) => ({ x: v.x, z: v.z, r: V.inside, zone: v.zone, town: false })),
        ];
      }
      // Yakındaki yerleşimlere halk kurulur, uzaklaşınca kaldırılır.
      for (const st of this.sites) {
        const d = Math.hypot(st.x - p.x, st.z - p.z) - (st.town ? st.r : 0);
        if (d < V.near && !this.active.has(st) && this.active.size < V.maxVillages) this.populate(st);
        else if (d > V.far && this.active.has(st)) this.clearVillage(st);
      }
    }
    const seeing = g.save.inv.wearGlasses;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.eyes) c.eyes.visible = seeing;
      if (c.revealT > 0) {
        c.revealT -= dt;
        if (c.revealT <= 0) {
          this.transform(c);
          this.list.splice(i, 1);
          continue;
        }
      }
      if (c.hurtT > 0) c.hurtT -= dt;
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

  /** Yerleşime halk yerleştirir: şehirde ve kasabalarda kalabalık, iş yapan halk; köylerde birkaç köylü. */
  private populate(vl: Site) {
    const g = this.game;
    const V = CFG.villagers;
    this.active.add(vl);
    const n = vl.zone === 0 ? V.city : vl.town ? V.town : V.perVillage[0] + Math.floor(Math.random() * (V.perVillage[1] - V.perVillage[0] + 1));
    const shifterChance = vl.town ? V.shifterTown : V.shifterVillage[Math.min(2, Math.max(0, vl.zone - 1))];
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
        { style: 'human', head: 1.03, female },
      );
      let x = vl.x;
      let z = vl.z;
      for (let t = 0; t < 10; t++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * vl.r * 0.9;
        x = vl.x + Math.sin(a) * d;
        z = vl.z + Math.cos(a) * d;
        if (!g.world.solidAt(x, g.world.heightAt(x, z) + 1, z, 0.8)) break;
      }
      h.root.position.set(x, g.world.heightAt(x, z), z);
      g.scene.add(h.root);
      const roll = r();
      const job: Job = vl.town ? (roll < 0.3 ? 'hammer' : roll < 0.55 ? 'carry' : roll < 0.75 ? 'sweep' : 'walk') : roll < 0.4 ? 'farm' : roll < 0.55 ? 'hammer' : 'walk';
      const prop = this.makeProp(job, h);
      // Gizli dönüşümcü: gözcü gözlüğü takılıyken gözleri devinin renginde parlar.
      const shifter = r() < shifterChance ? rollTitan(r()) : null;
      let eyes: THREE.Group | null = null;
      if (shifter) {
        eyes = new THREE.Group();
        const mat = new THREE.MeshBasicMaterial({ color: TITANS[shifter].color });
        for (const sx of [-1, 1]) {
          const e = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), mat);
          e.scale.set(0.012, 0.009, 0.006);
          e.position.set(sx * 0.029, 0.085, 0.074);
          eyes.add(e);
        }
        const halo = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: TITANS[shifter].color, transparent: true, opacity: 0.25, depthWrite: false }));
        halo.scale.setScalar(0.11);
        halo.position.set(0, 0.08, 0);
        eyes.add(halo);
        eyes.visible = false;
        h.head.add(eyes);
      }
      const a2 = r() * Math.PI * 2;
      const c: Villager = {
        h, village: vl, job, wx: x, wz: z, bx: x + Math.sin(a2) * 18, bz: z + Math.cos(a2) * 18, prop, shifter, eyes, revealT: 0, hurtT: 0,
        tx: x, tz: z, yaw: r() * 6.28, phase: r() * 6, waitT: r() * 3, out: false, flee: false, eater: null, eatT: 0,
      };
      if (job === 'walk' || job === 'carry') this.pickTarget(c);
      this.list.push(c);
    }
  }

  /** İşin eşyası: çekiç, kasa, süpürge ya da çapa (sağ elde ya da kucakta). */
  private makeProp(job: Job, h: Humanoid) {
    if (job === 'walk') return null;
    const wood = woodMaterial(0x7a5a3a);
    const iron = new THREE.MeshLambertMaterial({ color: 0x6a6e74 });
    const g = new THREE.Group();
    if (job === 'carry') {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.12), wood);
      box.position.set(0, 0.62, 0.11);
      g.add(box);
      h.torso.add(g);
      return g;
    }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, job === 'hammer' ? 0.16 : 0.5, 5), wood);
    handle.position.y = job === 'hammer' ? -0.06 : -0.12;
    g.add(handle);
    const head = new THREE.Mesh(new THREE.BoxGeometry(job === 'sweep' ? 0.1 : 0.05, job === 'sweep' ? 0.06 : 0.03, 0.03), job === 'sweep' ? wood : iron);
    head.position.y = job === 'hammer' ? -0.14 : -0.36;
    g.add(head);
    h.handR.add(g);
    return g;
  }

  /** Oyuncunun kılıcı bir köylüye değdi: gizli dönüşümcüyse kaçar ve deve dönüşür; değilse yaralanıp kaçar. */
  slash(from: THREE.Vector3, reach: number) {
    const g = this.game;
    for (const c of this.list) {
      if (c.eater || c.revealT > 0 || c.hurtT > 0) continue;
      const pos = c.h.root.position;
      if (Math.hypot(pos.x - from.x, pos.z - from.z) > reach + 0.6 || Math.abs(pos.y + 1 - from.y) > 2.5) continue;
      g.particles.burst(v.set(pos.x, pos.y + 1.1, pos.z), 12, 4, 0.5, 0xb0201a, 0.3);
      c.flee = true;
      c.hurtT = 3;
      if (c.shifter) {
        c.revealT = CFG.villagers.revealTime;
        g.hud.toast('Köylü kaçıyor… gözlerinde bir parıltı var!');
      } else if (this.hurtToastT <= 0) {
        this.hurtToastT = 4;
        g.hud.toast('Masum bir köylüyü yaraladın — gizli dönüşümcüleri Gözcü Gözlüğü gösterir');
      }
      return true;
    }
    return false;
  }

  /** Dev formundaki oyuncunun darbesi: alandaki köylüler ölür; gizli dönüşümcü o anda deve dönüşür. Kaç kişiye değdiğini döner. */
  crush(x: number, z: number, radius: number) {
    const g = this.game;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      const pos = c.h.root.position;
      if (c.eater || Math.hypot(pos.x - x, pos.z - z) > radius + 1) continue;
      g.particles.burst(v.set(pos.x, pos.y + 1, pos.z), 14, 5, 0.5, 0xb0201a, 0.35);
      if (c.shifter) this.transform(c);
      else this.remove(c);
      this.list.splice(i, 1);
      n++;
    }
    return n;
  }

  /** Dev formunda yeme: `reach` içindeki en yakın köylü yenir. Yenen gizli dönüşümcüyse iğnesinin türü döner. */
  devour(at: THREE.Vector3, reach: number): { shifter: TitanId | null } | null {
    let best = -1;
    let bd = reach;
    this.list.forEach((c, i) => {
      const pos = c.h.root.position;
      const dd = Math.hypot(pos.x - at.x, pos.z - at.z);
      if (!c.eater && dd < bd) {
        bd = dd;
        best = i;
      }
    });
    if (best < 0) return null;
    const c = this.list[best];
    const pos = c.h.root.position;
    this.game.particles.burst(v.set(pos.x, pos.y + 1, pos.z), 10, 4, 0.4, 0xb0201a, 0.3);
    this.remove(c);
    this.list.splice(best, 1);
    return { shifter: c.shifter };
  }

  /** Vurulan gizli dönüşümcü yıldırımla deve dönüşür; ensesini kesersen iğnesi senin. */
  private transform(c: Villager) {
    const g = this.game;
    const pos = c.h.root.position;
    const id = c.shifter!;
    this.remove(c);
    const gi = g.spawner.spawnShifter(id, pos.x, pos.z, g);
    gi.tag = '';
    g.hud.banner(`${TITANS[id].name.toLocaleUpperCase('tr')}`, 'Köylü bir dönüşümcüydü! Ensesini kesersen iğnesi senin');
  }

  /**
   * Canavar Dev'in kükreyişi: `radius` içindeki gizli dönüşümcü köylüler deve dönüşür ve oyuncunun yanında savaşır.
   * Kaç köylünün dönüştüğünü döner.
   */
  rally(x: number, z: number, radius: number) {
    const g = this.game;
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (!c.shifter) continue;
      const pos = c.h.root.position;
      if (Math.hypot(pos.x - x, pos.z - z) > radius) continue;
      const form = TITANS[c.shifter];
      const gi = new Giant(shifterType(form), pos.x, pos.z, g, form);
      gi.ally = true;
      gi.allyT = CFG.rally.dur;
      gi.yaw = g.player.faceYaw;
      g.blood.allies.push(gi);
      g.strikeAt(pos.x, gi.pos.y, pos.z, form.height, form.color);
      this.remove(c);
      this.list.splice(i, 1);
      n++;
    }
    return n;
  }

  private clearVillage(vl: Site) {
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
    const d = goOut && !c.village.town ? V.outDist[0] + Math.random() * (V.outDist[1] - V.outDist[0]) : Math.random() * Math.min(c.village.r, 160);
    c.tx = c.village.x + Math.sin(a) * d;
    c.tz = c.village.z + Math.cos(a) * d;
  }

  private walk(c: Villager, dt: number) {
    const g = this.game;
    const V = CFG.villagers;
    const pos = c.h.root.position;
    const fromHome = Math.hypot(pos.x - c.village.x, pos.z - c.village.z);
    c.out = !c.village.town && fromHome > c.village.r;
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
    const working = !c.flee && c.job !== 'walk' && c.job !== 'carry';
    if (working) {
      // İş yerine yürür, varınca işini yapar.
      c.tx = c.wx;
      c.tz = c.wz;
    }
    if (c.revealT > 0) {
      // Vurulan dönüşümcü oyuncudan uzağa koşar.
      const pp = g.player.pos;
      c.tx = pos.x + (pos.x - pp.x);
      c.tz = pos.z + (pos.z - pp.z);
      sp = V.run * 1.2;
    } else if (c.flee && near) {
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
      c.phase += (dt * sp * Math.PI * 2) / strideLength(sp, 1.7);
    } else if (!c.flee && d <= 0.6 && !working) {
      c.waitT = c.job === 'carry' ? 1 : 2 + Math.random() * 6;
      if (c.job === 'carry') {
        // Kasayı öbür uca taşır.
        const fx = c.tx;
        const fz = c.tz;
        c.tx = Math.abs(fx - c.wx) + Math.abs(fz - c.wz) < 1 ? c.bx : c.wx;
        c.tz = Math.abs(fx - c.wx) + Math.abs(fz - c.wz) < 1 ? c.bz : c.wz;
      } else this.pickTarget(c);
    }
    const b = c.h;
    const now = performance.now() * 0.001;
    const walks = sp > 0 && d > 0.6;
    const k = 1 - Math.exp(-dt * (walks ? 40 : 10));
    b.root.rotation.y = c.yaw;
    if (walks) {
      // Yürür ya da kaçar: gerçek adım eğrileri; kucağında kasa varsa kollar önde kalır.
      const run = runAmount(sp, 1.7);
      const q = gaitPose(c.phase, run);
      const carry = c.job === 'carry' && !c.flee;
      applyGait(b, q, k, { arms: !carry, lean: carry ? -0.06 : 0 });
      if (carry) {
        b.armL.rotation.x = b.armR.rotation.x = HOLD.arm;
        b.foreL.rotation.x = b.foreR.rotation.x = HOLD.fore;
        b.armL.rotation.z = HOLD.in;
        b.armR.rotation.z = -HOLD.in;
      }
      b.head.rotation.y = lerp(b.head.rotation.y, -q.yaw - q.chestYaw, k);
      b.head.rotation.x = lerp(b.head.rotation.x, c.flee ? -0.12 : -0.02, k);
      return;
    }
    // Durur ya da çalışır: nefes alır, ağırlığını değiştirir, çevresine bakınır.
    const t = now + c.phase;
    const br = Math.sin(t * 1.6);
    const w = Math.sin(t * 0.45);
    let aL = 0.05 + br * 0.03;
    let aR = 0.03 - br * 0.02;
    let eL: number | undefined = -0.3;
    let eR: number | undefined = -0.34;
    let lean = 0.03 + br * 0.014;
    let twist = noise1(t * 0.3) * 0.08;
    let head = noise1(t * 0.22 + 9) * 0.5;
    let nod = 0.03;
    let out = 0.09;
    if (c.job === 'carry') {
      aL = aR = HOLD.arm;
      eL = eR = HOLD.fore;
      out = -HOLD.in;
    } else if (working && d <= 0.8) {
      // İş: çekiç iner kalkar, süpürge yana savrulur, çapa toprağa vurur.
      head = 0;
      nod = 0.35;
      if (c.job === 'hammer') {
        // Kaldırırken yavaş, vururken hızlı.
        const u = (t * 1.05) % 1;
        const lift = u < 0.68 ? Math.sin((u / 0.68) * Math.PI * 0.5) : 1 - ((u - 0.68) / 0.32) ** 2;
        aR = -0.75 - lift * 1.35;
        eR = -0.55 - lift * 1.1;
        aL = -0.6;
        eL = -0.7;
        lean = 0.32 - lift * 0.12;
        twist = -0.1 + lift * 0.22;
      } else if (c.job === 'sweep') {
        const s = Math.sin(t * 2.5);
        aR = -0.62 + s * 0.12;
        aL = -0.72 - s * 0.12;
        eL = eR = -0.55;
        lean = 0.24;
        twist = s * 0.42;
      } else if (c.job === 'farm') {
        const u = (t * 0.55) % 1;
        const lift = u < 0.65 ? Math.sin((u / 0.65) * Math.PI * 0.5) : Math.max(0, 1 - ((u - 0.65) / 0.16) ** 2);
        aR = -0.55 - lift * 1.7;
        aL = -0.45 - lift * 1.55;
        eL = eR = -0.35 - lift * 0.5;
        lean = 0.5 - lift * 0.4;
      }
    }
    b.armL.rotation.x = lerp(b.armL.rotation.x, aL, k);
    b.armR.rotation.x = lerp(b.armR.rotation.x, aR, k);
    b.armL.rotation.z = lerp(b.armL.rotation.z, -out, k);
    b.armR.rotation.z = lerp(b.armR.rotation.z, out, k);
    b.legL.rotation.x = lerp(b.legL.rotation.x, 0.05 - lean * 0.35, k);
    b.legR.rotation.x = lerp(b.legR.rotation.x, -0.08 - lean * 0.35, k);
    b.head.rotation.y = lerp(b.head.rotation.y, head - twist, 1 - Math.exp(-dt * 3));
    b.head.rotation.x = lerp(b.head.rotation.x, nod, k);
    settleHips(b, k);
    setLean(b, lean, k);
    setTwist(b, twist, w * 0.02, k);
    autoBend(b, k, { elbowL: eL, elbowR: eR, kneeL: 0.06 + Math.max(0, w) * 0.2, kneeR: 0.1 + Math.max(0, -w) * 0.2 });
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

  /** Gözcü gözlüğüyle görünen gizli dönüşümcülerin yeri. */
  get shifters() {
    return this.game.save.inv.wearGlasses ? this.list.filter((c) => c.shifter).map((c) => c.h.root.position) : [];
  }
}
