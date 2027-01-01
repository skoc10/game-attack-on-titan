import * as THREE from 'three';
import { masonryMaterial, rockMaterial, weathered, woodMaterial } from '../core/masonry';
import { grassTexture } from '../core/textures';
import { treeMaterial } from '../core/foliage';
import { waterMaterial } from '../core/water';
import { noise1 } from '../systems/gait';
import { pineGeo, rockGeo } from './treeGeo';
import type { Game } from '../game';
import { CFG } from '../data/config';
import { CHEST_NAMES, PACKS, TRIALS, TRIAL_BY_ID, TRIAL_CFG, TRIAL_POWER, type TrialDef, type TrialId } from '../data/trials';
import { FORMS, TITANS, type FormId } from '../data/titans';
import { Giant } from '../enemies/giant';
import { BOSSES, GIANT_TYPES, shifterType, type CommonKind } from '../enemies/giantTypes';
import { storeSave } from '../core/save';
import { cannonSlots } from '../systems/cannon';
import { betterBest, chestCount, gradeOf, rollChest, trialReward, trialScore, type Grade, type Loot } from '../systems/trialRules';
import { HALF_T, spawnable } from './layout';
import { CASTLE } from './city';
import { clock } from './march';
import { fieldTrack, wallTrack, type Frame, type Track } from './intro/track';

const W = CFG.world;
const T = TRIAL_CFG;
const v = new THREE.Vector3();

/** Göl: dünyanın üstünde ayrı bir vadi; ortasında sığ bir göl, kıyılarında ağaçlar. */
const BAY_Y = 1500;
const BAY_X = 2400;
const BAY_Z = -2400;
/** Gölün yarıçapları (x: en, z: boy). */
const LAKE_X = 175;
const LAKE_Z = 305;
/** Kıyıdan gemiye uzanan tahta iskele: ortası (göle göre x), yarı eni, sudan yüksekliği, kıyıdaki ve göldeki ucu (göle göre z). */
const PIER = { x: 14, half: 3.3, y: 1.25, from: -LAKE_Z - 12, to: -T.bay.len / 2 + 12 };
/** İskelenin yüksekliği: kıyıda yerden başlar, beş metrede düze çıkar. */
const pierY = (z: number) => PIER.y * Math.max(0.04, Math.min(1, (z - PIER.from) / 5));

type Stage = 'prep' | 'fight' | 'second' | 'finale' | 'rest' | 'done';

export interface TrialRow {
  key: string;
  name: string;
  sub: string;
  tag: string;
  state: 'have' | 'can' | 'locked' | 'poor';
}

export interface TrialResult {
  id: TrialId;
  won: boolean;
  text: string;
}

/**
 * Büyük Baskınlar: O ile açılan sayfadan başlatılır. Her baskın süreye, düşüş sayısına ve korunan şeyin
 * sağlamlığına göre puanlanır; puan av puanı, XP ve sandık verir. Sandıklardan baskında işe yarayan eşya çıkar.
 */
export class Trials {
  /** Sayfa açık mı. */
  open = false;
  private def: TrialDef | null = null;
  private stage: Stage = 'done';
  private t = 0;
  private stageT = 0;
  private deaths = 0;
  private integrity = 1;
  private wave = -1;
  private over = true;
  private won = false;
  private overT = 0;
  private farT = 0;
  private readonly site = new THREE.Vector3();
  private outward = 0;
  private readonly list: Giant[] = [];
  /** Açılışta Kız Dev'in yerden çıktığı nokta: dövüş orada başlar. */
  private bossAt: [number, number] | null = null;
  private boss: Giant | null = null;
  private second: Giant | null = null;
  /** Kız Dev çekildiğinde sahneden alınır; Hücum Devi düşünce geri döner. */
  private bossHidden = false;
  private halfDone = false;
  result: TrialResult | null = null;
  // Göl
  inBay = false;
  private bay: THREE.Group | null = null;
  private ship: THREE.Group | null = null;
  private beacon: THREE.Group | null = null;
  private stacks: THREE.Object3D[] = [];
  private readonly back = new THREE.Vector3();
  private shipZ = 0;
  private spawnT = 0;
  private slowT = 0;
  private armored = false;
  private saved: { fog: number; near: number; far: number; mountains: boolean; sky: boolean } | null = null;

  constructor(private readonly game: Game) {}

  get active() {
    return this.def !== null && !this.over;
  }

  get id(): TrialId | null {
    return this.def?.id ?? null;
  }

  /** Haritada ve yön okunda gösterilecek hedef. */
  get target(): [number, number] | null {
    if (!this.active) return null;
    if (this.inBay) return [BAY_X, BAY_Z + T.bay.len / 2];
    const b = this.second?.alive ? this.second : this.boss?.alive && !this.bossHidden ? this.boss : null;
    return b ? [b.pos.x, b.pos.z] : [this.site.x, this.site.z];
  }

  // ---------------------------------------------------------------- sayfa
  keys() {
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('KeyO')) {
      this.open = !this.open;
      g.skillTree.open = false;
      g.powerPage.open = false;
      g.audio.pickup();
    }
    if (!this.open) return;
    if (inp.pressed('Escape')) {
      this.open = false;
      return;
    }
    TRIALS.forEach((d, i) => {
      if (inp.pressed(`Digit${i + 1}`)) this.begin(d.id);
    });
    if (inp.pressed('Digit6')) this.openChest();
    if (inp.pressed('Digit7') && this.active) this.abort();
  }

  view(): { head: string; note: string; rows: TrialRow[] } | null {
    if (!this.open) return null;
    const s = this.game.save.trials;
    const rows: TrialRow[] = TRIALS.map((d, i) => {
      const b = s.best[d.id];
      const live = this.active && this.def?.id === d.id;
      return {
        key: String(i + 1),
        name: d.name,
        sub: `${d.desc} · Ödül: ◆ ${d.coins} · ${CHEST_NAMES[d.chest]}${b ? ` · En iyi: ${b.grade} · ${b.score} puan · ${clock(b.time)}` : ''}`,
        tag: live ? 'SÜRÜYOR' : d.label,
        state: live ? 'can' : b ? 'have' : 'can',
      };
    });
    const total = s.chests[0] + s.chests[1] + s.chests[2];
    rows.push({
      key: '6',
      name: 'Sandık aç',
      sub: `Tahta ×${s.chests[0]} · Demir ×${s.chests[1]} · Altın ×${s.chests[2]} — içinden mızrak, sargı, fişek, av puanı ve dev iğnesi çıkar`,
      tag: total > 0 ? `${total} SANDIK` : 'YOK',
      state: total > 0 ? 'can' : 'poor',
    });
    if (this.active) rows.push({ key: '7', name: 'Baskından çekil', sub: 'Sürmekte olan baskını bırakır; puan verilmez', tag: 'BIRAK', state: 'locked' });
    return { head: 'hızlı ve temiz bitir: puan, sandık', note: this.result?.text ?? 'Rakama basarak baskını başlat. Üç kez düşersen baskın kaybedilir.', rows };
  }

  // ---------------------------------------------------------------- sandıklar
  /** En değerli sandığı açar ve içindekileri verir. */
  openChest() {
    const g = this.game;
    const s = g.save.trials;
    const tier: 0 | 1 | 2 | null = s.chests[2] > 0 ? 2 : s.chests[1] > 0 ? 1 : s.chests[0] > 0 ? 0 : null;
    if (tier === null) {
      g.hud.toast('Sandığın yok — baskın bitirerek kazanılır');
      return;
    }
    s.chests[tier] -= 1;
    const loot = rollChest(tier);
    const parts = loot.map((l) => this.give(l));
    storeSave(g.save);
    g.audio.levelUp();
    g.hud.callout(CHEST_NAMES[tier].toLocaleUpperCase('tr'));
    g.hud.toast(`${CHEST_NAMES[tier]}: ${parts.join(' · ')}`);
    g.particles.burst(v.copy(g.player.pos).setY(g.player.pos.y + 1.4), 40, 9, 1, tier === 2 ? 0xffd24a : tier === 1 ? 0xb8c4d0 : 0xb07a48, 1.2, 4);
  }

  /** Sandıktan çıkan eşyayı oyuncuya verir; sığmayan av puanına çevrilir. Ne verildiğini anlatan kısa yazıyı döner. */
  private give(l: Loot) {
    const g = this.game;
    const p = g.player;
    if (l.kind === 'coin') {
      g.grantCoins(l.n);
      return `◆ ${l.n} av puanı`;
    }
    if (l.kind === 'needle') {
      g.meter.addNeedle(l.form);
      return `${TITANS[l.form].needle}`;
    }
    let got = 0;
    let name = '';
    if (l.kind === 'spear') {
      got = Math.min(l.n, p.maxSpears - p.spears);
      p.spears += got;
      name = 'patlar mızrak';
    } else if (l.kind === 'sargi') {
      const room = CFG.inv.sargiMax - g.save.inv.sargi;
      got = Math.max(0, Math.min(l.n, room));
      g.save.inv.sargi += got;
      name = 'sargı';
    } else {
      got = g.flares.give(l.n);
      name = 'işaret fişeği';
    }
    const spare = l.n - got;
    if (spare > 0) g.grantCoins(spare * 40);
    return `${got > 0 ? `${got} ${name}` : `${name} (çantan dolu)`}${spare > 0 ? ` +◆ ${spare * 40}` : ''}`;
  }

  // ---------------------------------------------------------------- başlangıç
  begin(id: TrialId) {
    const g = this.game;
    const p = g.player;
    if (p.dead) return;
    if (g.march.inRealm || g.march.active) {
      g.hud.toast('Büyük Yürüyüş sürerken baskın başlatılamaz');
      return;
    }
    this.clear();
    if (g.raid.active) g.raid.abort();
    const def = TRIAL_BY_ID[id];
    this.def = def;
    this.open = false;
    this.result = null;
    this.stage = 'prep';
    this.stageT = T.prep;
    this.t = 0;
    this.deaths = 0;
    this.integrity = 1;
    this.wave = -1;
    this.over = false;
    this.won = false;
    this.overT = 0;
    this.farT = 0;
    this.halfDone = false;
    this.bossHidden = false;
    this.armored = false;
    if (g.cannons.manned !== null) g.cannons.leave(g);
    if (def.kind === 'bay') this.enterBay();
    else if (def.kind === 'wall') {
      // Kalkan Suru'nun, verilen yöne en yakın topunun yanı.
      const want = Math.PI * 1.25;
      const R = W.walls[2].r;
      let best = { x: Math.sin(want) * R, z: Math.cos(want) * R };
      let bd = Infinity;
      for (const sl of cannonSlots()) {
        if (Math.abs(Math.hypot(sl.x, sl.z) - R) > HALF_T + 2) continue;
        const d = Math.hypot(sl.x - Math.sin(want) * R, sl.z - Math.cos(want) * R);
        if (d < bd) {
          bd = d;
          best = sl;
        }
      }
      this.outward = Math.atan2(best.x, best.z);
      this.site.set(Math.sin(this.outward) * R, W.wallH, Math.cos(this.outward) * R);
      this.place(this.site.x - Math.sin(this.outward) * 2, W.wallH + 1, this.site.z - Math.cos(this.outward) * 2, this.outward);
    } else {
      // Taç Suru'nun içi: sürü, Kız Dev ve Hücum Devi baskınları şehirde geçer.
      this.outward = Math.PI;
      this.site.set(0, g.world.heightAt(0, 0), 0);
      const sp = CFG.player.spawn;
      this.place(sp.x, g.world.heightAt(sp.x, sp.z) + 1, sp.z, Math.PI);
    }
    // Çevrede kendiliğinden dolaşan devler kaldırılır: yalnızca baskının devleri gelecek.
    for (let i = g.giants.length - 1; i >= 0; i--) {
      const gi = g.giants[i];
      if (gi.persistent || gi.tag || Math.hypot(gi.pos.x - this.site.x, gi.pos.z - this.site.z) > 600) continue;
      gi.dispose(g.scene);
      g.giants.splice(i, 1);
    }
    this.bossAt = null;
    // Dev formundaki oyuncu kaçmaz: baskın sahnesiz başlar.
    if (p.mode !== 'titan') {
      this.openScene(def);
      return;
    }
    g.hud.banner(def.name.toLocaleUpperCase('tr'), `${def.label} · ${T.prep} saniye içinde başlıyor`);
    g.hud.toast(def.desc);
    g.audio.giant('growl', 40, p.pos.x + Math.sin(this.outward) * 200, p.pos.z + Math.cos(this.outward) * 200, 3);
  }

  /** Baskının açılışı: kısa sahne ve kaçış. Çıkışta dövüş hemen başlar. */
  private openScene(def: TrialDef) {
    const g = this.game;
    const h = (x: number, z: number) => g.world.heightAt(x, z);
    let track: (len: number) => Track;
    let from = 0;
    let lane = 2.1;
    if (def.kind === 'wall') {
      // Surun tepesi: dışarısı koşanın sağındadır.
      track = (len) => wallTrack(W.walls[2].r - 1.7, this.outward, W.wallH, 1, len);
      from = 1;
      lane = 1.8;
    } else if (def.kind === 'bay') {
      // Çamların arasından kıyıya, oradan iskelenin ucundaki gemiye.
      const deck = (x: number, z: number) => g.world.realmDeck?.(x, z) ?? BAY_Y;
      track = (len) => fieldTrack(BAY_X + PIER.x, this.shipZ + 6, 0, len, deck, 0.4);
      lane = 1.9;
    } else {
      // Ana cadde: doğma yerinden şatoya doğru.
      const sp = CFG.player.spawn;
      track = (len) => fieldTrack(sp.x, sp.z - len, Math.PI, len, h);
    }
    g.intro.play(def.id, {
      track,
      from,
      lane,
      done: (end: Frame) => {
        this.stageT = 0.5;
        if (def.kind === 'duel') this.bossAt = [end.x + Math.sin(end.yaw) * 46, end.z + Math.cos(end.yaw) * 46];
        if (def.kind === 'wall') g.player.faceYaw = g.camYaw = this.outward;
        g.hud.toast(def.desc);
      },
    });
  }

  private place(x: number, y: number, z: number, yaw: number) {
    const g = this.game;
    const p = g.player;
    if (p.grabbedBy) p.releaseGrab(p.grabbedBy);
    if (p.mode === 'mounted') p.dismount(false);
    p.grapple.release();
    p.grapple2.release();
    p.moveTarget = null;
    p.pos.set(x, y, z);
    p.vel.set(0, 0, 0);
    p.onGround = false;
    p.faceYaw = yaw;
    p.invuln = Math.max(p.invuln, 2);
    g.camYaw = yaw;
    g.camPitch = -0.08;
  }

  /** Baskın sürerken ölen oyuncunun doğacağı yer. */
  respawnPoint(): [number, number, number] | null {
    if (!this.active || !this.def) return null;
    if (this.inBay) return [BAY_X + 14, BAY_Y + 1, this.shipZ - 6];
    if (this.def.kind === 'wall') return [this.site.x - Math.sin(this.outward) * 2, W.wallH + 1, this.site.z - Math.cos(this.outward) * 2];
    return [CFG.player.spawn.x, this.game.world.heightAt(CFG.player.spawn.x, CFG.player.spawn.z) + 1, CFG.player.spawn.z];
  }

  onPlayerDied() {
    if (!this.active) return;
    this.deaths += 1;
    const left = T.lives - this.deaths;
    if (left <= 0) this.finish(false, 'Üç kez düştün');
    else this.game.hud.toast(`Düştün — ${left} hakkın kaldı`);
  }

  // ---------------------------------------------------------------- devler
  private enlist(gi: Giant) {
    gi.persistent = true;
    gi.tag = 'trial';
    this.list.push(gi);
    return gi;
  }

  /** Olağandan güçlü bir dönüşümcü doğurur: yıldırım düşer, buharın içinden çıkar. */
  private shifter(form: FormId, x: number, z: number, pow: { hp: number; dmg: number; cuts: number }) {
    const g = this.game;
    const f = FORMS[form];
    const base = shifterType(f);
    const gi = new Giant({ ...base, hpBase: base.hpBase * pow.hp, dmg: base.dmg * pow.dmg, napeCuts: pow.cuts }, x, z, g, f);
    gi.yaw = Math.atan2(g.player.pos.x - x, g.player.pos.z - z);
    g.giants.push(gi);
    gi.townFree = !this.inBay;
    g.strikeAt(x, gi.pos.y, z, f.height, f.color);
    return this.enlist(gi);
  }

  /** Şehrin içinde, oyuncuya `min`–`max` metre uzakta açık bir yer: önce caddeler ve şato meydanı, olmazsa evlerin arası. */
  private spot(min: number, max: number) {
    const p = this.game.player.pos;
    const w = this.game.world;
    for (let k = 0; k < 160; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = min + Math.random() * (max - min);
      let x = p.x + Math.sin(a) * r;
      let z = p.z + Math.cos(a) * r;
      // Cadde eksenine yakınsa ortasına çekilir.
      if (k < 90) {
        if (Math.abs(x) < 40) x = (Math.random() - 0.5) * 16;
        else if (Math.abs(z) < 40) z = (Math.random() - 0.5) * 16;
        else if (Math.hypot(x, z) > CASTLE.plaza) continue;
      }
      if (Math.hypot(x, z) > W.walls[0].r - 40 || Math.max(Math.abs(x - CASTLE.x), Math.abs(z - CASTLE.z)) < CASTLE.half + 12) continue;
      const d = Math.hypot(x - p.x, z - p.z);
      if (d >= min * 0.8 && d <= max * 1.2 && !w.solidAt(x, w.heightAt(x, z) + 1, z, 5)) return [x, z];
    }
    return [0, CASTLE.half + 30];
  }

  private spawnPack(i: number) {
    const g = this.game;
    const [cx, cz] = this.spot(120, 160);
    PACKS[i].forEach((kind: CommonKind, k) => {
      const gi = new Giant(GIANT_TYPES[kind], cx + Math.sin(k * 2.1) * 14, cz + Math.cos(k * 2.1) * 14, g);
      g.giants.push(gi);
      this.enlist(gi);
      gi.townFree = true;
      // Sürü oyuncunun bulunduğu yere yürür; yaklaşınca onu fark eder.
      const pp = g.player.pos;
      gi.raid = { x: pp.x, z: pp.z, r: 10, siege: false, march: true };
      gi.yaw = Math.atan2(pp.x - gi.pos.x, pp.z - gi.pos.z);
    });
    g.hud.banner(`SÜRÜ ${i + 1}/${PACKS.length}`, `${PACKS[i].length} dev geliyor`);
    g.audio.giant('shriek', 14, cx, cz, 3);
  }

  /** İlk çatışma başlar. */
  private start() {
    const g = this.game;
    const def = this.def!;
    this.stage = 'fight';
    if (def.kind === 'field') {
      this.wave = 0;
      this.spawnPack(0);
    } else if (def.kind === 'duel') {
      const [x, z] = this.bossAt ?? this.spot(90, 120);
      this.boss = this.shifter('avci', x, z, TRIAL_POWER.kiz);
      g.hud.banner('KIZ DEV SURUN İÇİNDE', 'Aşırı güçlü — canını yarıya indir');
    } else if (def.kind === 'town') {
      const [x, z] = this.spot(150, 200);
      this.boss = this.shifter('haykiran', x, z, TRIAL_POWER.ofke);
      g.hud.banner('HÜCUM DEVİ SURUN İÇİNDE', 'Olağanın beş katı can, çok sert vurur — ensesine sekiz temiz kesik gerek');
    } else if (def.kind === 'wall') {
      const R = W.walls[2].r;
      const a = this.outward;
      const M = TRIAL_POWER.muazzam;
      const gi = new Giant({ ...BOSSES.yikici, name: 'Muazzam Dev', hpBase: BOSSES.yikici.hpBase * M.hp, dmg: BOSSES.yikici.dmg * M.dmg, napeCuts: M.cuts }, Math.sin(a) * (R + T.wall.dist), Math.cos(a) * (R + T.wall.dist), g);
      g.giants.push(gi);
      this.enlist(gi);
      const stand = R + HALF_T + gi.bodyR + 2;
      gi.raid = { x: Math.sin(a) * stand, z: Math.cos(a) * stand, r: 7, siege: true, focus: true };
      gi.yaw = a + Math.PI;
      this.boss = gi;
      g.strikeAt(gi.pos.x, gi.pos.y, gi.pos.z, gi.h, 0xff8a5a);
      g.hud.banner('MUAZZAM DEV GELİYOR', 'Topun başına geç (E) ve ateş et — canını yarıya indir');
    } else {
      this.spawnT = 4;
      g.hud.banner('GEMİ YOLA ÇIKTI', 'Karşı kıyıdaki yeşil ışığa varana kadar gemiyi koru');
    }
  }

  // ---------------------------------------------------------------- göl
  private buildBay() {
    const group = new THREE.Group();
    const rnd = (k: number) => {
      const x = Math.sin(k * 127.1 + 3.7) * 43758.5453;
      return x - Math.floor(x);
    };
    const turf = grassTexture();
    turf.repeat.set(400, 400);
    // Vadi tabanı: çayır; ortasında kumlu kıyısıyla sığ bir göl.
    const ground = new THREE.Mesh(new THREE.CircleGeometry(1800, 48).rotateX(-Math.PI / 2), masonryMaterial({ map: turf, normal: null }, { color: 0xb8c488 }));
    ground.receiveShadow = true;
    group.add(ground);
    const disc = new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2);
    const sand = new THREE.Mesh(disc, new THREE.MeshLambertMaterial({ color: 0xbfae82 }));
    sand.scale.set(LAKE_X + 14, 1, LAKE_Z + 14);
    sand.position.y = 0.05;
    sand.receiveShadow = true;
    group.add(sand);
    const water = new THREE.Mesh(disc, waterMaterial(0x4a8a86, 0x123f52, 0xc2d6e4, true));
    water.scale.set(LAKE_X, 1, LAKE_Z);
    water.position.y = 0.55;
    group.add(water);
    // Gölün içindeki kayalar ve kıyıdaki ağaçlar: kanca atılabilir.
    const rock = rockMaterial({ vertexColors: true }, 0.9);
    const stone = rockGeo();
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const h = 16 + rnd(i) * 16;
      const r = 3 + rnd(i + 20) * 3;
      const m = new THREE.Mesh(stone, rock);
      m.scale.set(r * 1.5, h * 0.72, r * 1.5);
      m.position.set(side * (45 + rnd(i + 40) * 55), h * 0.3, -T.bay.len / 2 + (i + 0.5) * (T.bay.len / 8));
      m.rotation.set((rnd(i + 50) - 0.5) * 0.24, i * 1.7, (rnd(i + 55) - 0.5) * 0.24);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      this.stacks.push(m);
    }
    // Ağaçlar ormanın çamlarıdır; kanca ışını onların yerine sade, görünmez biçimlere atılır.
    const COUNT = 110;
    const pines = new THREE.InstancedMesh(pineGeo(false), treeMaterial(0.02, 45), COUNT);
    pines.castShadow = pines.receiveShadow = true;
    pines.frustumCulled = false;
    const solidMat = new THREE.MeshBasicMaterial();
    const solidGeo = new THREE.ConeGeometry(0.24, 0.9, 7).translate(0, 0.5, 0);
    const tm = new THREE.Matrix4();
    const tq = new THREE.Quaternion();
    for (let i = 0; i < COUNT; i++) {
      const a = (i / COUNT) * Math.PI * 2 + rnd(i + 60) * 0.08;
      const k = 1.12 + rnd(i + 80) * rnd(i + 90) * 0.9;
      const h = 20 + rnd(i + 100) * 20;
      const x = Math.sin(a) * (LAKE_X + 14) * k;
      const z = Math.cos(a) * (LAKE_Z + 14) * k;
      const w = 0.5 + h * 0.022;
      pines.setMatrixAt(i, tm.compose(new THREE.Vector3(x, -0.4, z), tq.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd(i + 110) * 6.28), new THREE.Vector3(w, h, w)));
      pines.setColorAt(i, new THREE.Color().setHSL(0.12, 0.12, 0.78 + rnd(i + 120) * 0.22));
      const solid = new THREE.Mesh(solidGeo, solidMat);
      solid.visible = false;
      solid.position.set(x, 0, z);
      solid.scale.setScalar(h);
      group.add(solid);
      this.stacks.push(solid);
    }
    group.add(pines);
    // Vadiyi çeviren tepeler: yuvarlanmış sırtlar, eteklerinde çayır, tepelerinde taş.
    const hillMat = weathered(new THREE.MeshLambertMaterial({ vertexColors: true, map: turf }));
    const lowC = new THREE.Color(0xa8b67c);
    const topC = new THREE.Color(0x9a9684);
    const hc = new THREE.Color();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rnd(i + 200) * 0.2;
      const d = 760 + rnd(i + 210) * 320;
      const h = 130 + rnd(i + 220) * 170;
      const R = 300 + rnd(i + 230) * 180;
      const geo = new THREE.PlaneGeometry(2, 2, 36, 36).rotateX(-Math.PI / 2);
      const P = geo.attributes.position;
      const col = new Float32Array(P.count * 3);
      for (let j = 0; j < P.count; j++) {
        const x = P.getX(j);
        const z = P.getZ(j);
        const rr = Math.min(1, Math.hypot(x, z));
        const bump = noise1(x * 3.1 + i * 7) * noise1(z * 3.3 + i * 11) * 0.5 + noise1(x * 7 + z * 5 + i) * 0.12 + noise1(z * 13 - x * 9 + i * 3) * 0.05;
        const y = (0.5 + 0.5 * Math.cos(rr * Math.PI)) ** 1.25 * (1 + bump * 0.9);
        P.setXYZ(j, x * R, y * h - 6, z * R);
        hc.copy(lowC).lerp(topC, Math.max(0, Math.min(1, (y - 0.45) * 2.2 + bump)));
        hc.toArray(col, j * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const hill = new THREE.Mesh(geo, hillMat);
      hill.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      group.add(hill);
    }
    // Gemi: tekne, güverte, direk ve yelken.
    const ship = new THREE.Group();
    const wood = woodMaterial(0x6a4428);
    const dark = woodMaterial(0x3e2817);
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 2.6, 30, 10, 1).rotateX(Math.PI / 2).scale(1, 0.75, 1), wood);
    hull.position.y = 2.2;
    hull.castShadow = true;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.5, 27), dark);
    deck.position.y = 4.4;
    const prow = new THREE.Mesh(new THREE.ConeGeometry(3.4, 8, 8).rotateX(Math.PI / 2), wood);
    prow.position.set(0, 3, 18.5);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 26, 8), dark);
    mast.position.y = 17;
    mast.castShadow = true;
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(15, 14), new THREE.MeshLambertMaterial({ color: 0xe9e0c8, side: THREE.DoubleSide }));
    sail.position.set(0, 19, 0.6);
    sail.castShadow = true;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.8), new THREE.MeshBasicMaterial({ color: 0x3f8f5a, side: THREE.DoubleSide }));
    flag.position.set(1.8, 29, 0);
    ship.add(hull, deck, prow, mast, sail, flag);
    group.add(ship);
    // İskele: kıyıdan geminin yanına; kazıkların üstünde enine tahtalar.
    const plank = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), wood, 400);
    const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.24, 3.4, 8), dark, 60);
    plank.castShadow = plank.receiveShadow = post.castShadow = post.receiveShadow = true;
    plank.frustumCulled = post.frustumCulled = false;
    let np = 0;
    let nq = 0;
    for (let z = PIER.from, i = 0; z < PIER.to && np < 400; z += 0.62, i++) {
      tq.setFromEuler(new THREE.Euler((rnd(i) - 0.5) * 0.03, (rnd(i + 7) - 0.5) * 0.05, (rnd(i + 13) - 0.5) * 0.02));
      plank.setMatrixAt(np++, tm.compose(new THREE.Vector3(PIER.x + (rnd(i + 3) - 0.5) * 0.3, pierY(z) - 0.07, z), tq, new THREE.Vector3(PIER.half * 2, 0.14, 0.56)));
    }
    tq.identity();
    for (let z = PIER.from + 6; z < PIER.to && nq < 60; z += 5.5) {
      for (const s of [-1, 1]) post.setMatrixAt(nq++, tm.compose(new THREE.Vector3(PIER.x + s * (PIER.half - 0.1), 0.25, z), tq, new THREE.Vector3(1, 1, 1)));
    }
    plank.count = np;
    post.count = nq;
    const len = PIER.to - PIER.from - 5;
    for (const s of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.35, len), dark);
      beam.position.set(PIER.x + s * (PIER.half - 0.5), PIER.y - 0.32, PIER.to - len / 2);
      group.add(beam);
    }
    group.add(plank, post);
    // Varış: yeşil ışık sütunu ve suyun üstünde halka.
    const beacon = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 7, 400, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    beam.position.y = 200;
    const ring = new THREE.Mesh(new THREE.RingGeometry(16, 20, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x3dff7a, transparent: true, opacity: 0.8, fog: false }));
    ring.position.y = 0.7;
    beacon.add(beam, ring);
    beacon.position.set(0, 0, T.bay.len / 2);
    group.add(beacon);
    group.position.set(BAY_X, BAY_Y, BAY_Z);
    this.game.scene.add(group);
    this.bay = group;
    this.ship = ship;
    this.beacon = beacon;
  }

  private enterBay() {
    const g = this.game;
    const p = g.player;
    if (!this.bay) this.buildBay();
    const fog = g.scene.fog as THREE.Fog;
    this.saved = { fog: fog.color.getHex(), near: fog.near, far: fog.far, mountains: g.world.mountains.visible, sky: g.world.sky.visible };
    fog.near = 320;
    fog.far = 1500;
    g.world.mountains.visible = false;
    // Gölde ve kıyısındaki kumda ot bitmez.
    g.world.bare = (x, z) => ((x - BAY_X) / (LAKE_X + 12)) ** 2 + ((z - BAY_Z) / (LAKE_Z + 12)) ** 2 < 1;
    this.back.copy(p.pos);
    this.bay!.visible = true;
    g.world.realmY = BAY_Y;
    g.world.realmDeck = (x, z) => (Math.abs(x - BAY_X - PIER.x) < PIER.half && z - BAY_Z > PIER.from && z - BAY_Z < PIER.to ? BAY_Y + pierY(z - BAY_Z) : null);
    g.world.grappleTargets.push(...this.stacks, this.ship!);
    this.inBay = true;
    this.shipZ = BAY_Z - T.bay.len / 2;
    this.ship!.position.set(0, 0, -T.bay.len / 2);
    this.ship!.rotation.set(0, 0, 0);
    this.site.set(BAY_X, BAY_Y, this.shipZ);
    this.outward = 0;
    this.place(BAY_X + 14, BAY_Y + 1, this.shipZ + 6, 0);
    g.hud.flash('#dff3ff', 0.8, 1);
  }

  private leaveBay() {
    const g = this.game;
    const p = g.player;
    const s = this.saved;
    if (!this.inBay || !s) return;
    const fog = g.scene.fog as THREE.Fog;
    fog.color.setHex(s.fog);
    fog.near = s.near;
    fog.far = s.far;
    (g.scene.background as THREE.Color).setHex(s.fog);
    g.world.mountains.visible = s.mountains;
    g.world.sky.visible = s.sky;
    g.world.realmY = null;
    g.world.realmDeck = null;
    g.world.bare = null;
    for (const o of [...this.stacks, this.ship!]) {
      const i = g.world.grappleTargets.indexOf(o);
      if (i >= 0) g.world.grappleTargets.splice(i, 1);
    }
    this.bay!.visible = false;
    this.inBay = false;
    this.saved = null;
    p.grapple.release();
    p.grapple2.release();
    p.moveTarget = null;
    p.pos.set(this.back.x, g.world.heightAt(this.back.x, this.back.z) + 0.5, this.back.z);
    p.vel.set(0, 0, 0);
    p.invuln = Math.max(p.invuln, 2);
    g.hud.flash('#dff3ff', 0.8, 1);
  }

  private updateBay(dt: number) {
    const g = this.game;
    const B = T.bay;
    const end = BAY_Z + B.len / 2;
    this.slowT = Math.max(0, this.slowT - dt);
    this.shipZ = Math.min(end, this.shipZ + B.speed * (this.slowT > 0 ? 0.35 : 1) * dt);
    const sh = this.ship!;
    sh.position.z = this.shipZ - BAY_Z;
    sh.position.y = 0.2 + Math.sin(this.t * 1.3) * 0.25;
    sh.rotation.z = Math.sin(this.t * 0.9) * 0.035;
    this.site.set(BAY_X, BAY_Y, this.shipZ);
    this.beacon!.children[1].scale.setScalar(1 + Math.sin(this.t * 3) * 0.08);
    // Devlerin hedefi gemidir: gemi ilerledikçe hedef de kayar.
    for (const gi of this.list) if (gi.alive && gi.raid) {
      gi.raid.x = BAY_X;
      gi.raid.z = this.shipZ;
    }
    if (this.shipZ >= end) {
      this.finish(true);
      return;
    }
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = B.every;
      const kinds: CommonKind[] = this.t > 70 ? ['normal', 'runner', 'leaper'] : ['normal', 'normal', 'runner'];
      for (let k = 0; k < B.perWave; k++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        // Devler kıyıdan göle girer.
        const x = BAY_X + side * (LAKE_X + 15 + Math.random() * 40);
        const z = Math.min(end + 40, this.shipZ + 40 + Math.random() * 90);
        const gi = new Giant(GIANT_TYPES[kinds[Math.floor(Math.random() * kinds.length)]], x, z, g);
        g.giants.push(gi);
        this.enlist(gi);
        gi.raid = { x: BAY_X, z: this.shipZ, r: 8 + gi.radius, siege: false, focus: true };
        gi.yaw = Math.atan2(BAY_X - x, this.shipZ - z);
      }
      g.hud.toast('Devler gemiye yürüyor');
    }
    if (!this.armored && this.t >= B.armoredAt) {
      this.armored = true;
      const z = Math.min(end + 30, this.shipZ + 170);
      const gi = this.shifter('koc', BAY_X + 30, z, TRIAL_POWER.zirhli);
      gi.raid = { x: BAY_X, z: this.shipZ, r: 9 + gi.radius, siege: false, focus: true };
      this.boss = gi;
      g.hud.banner('ZIRHLI DEV', 'Gemiyi batırmaya geliyor — onu gemiden uzak tut');
    }
    // Oyuncu gölden çok uzaklaşamaz.
    const p = g.player.pos;
    const dx = p.x - BAY_X;
    const dz = p.z - BAY_Z;
    const d = Math.hypot(dx, dz);
    if (d > 520) {
      p.x = BAY_X + (dx / d) * 520;
      p.z = BAY_Z + (dz / d) * 520;
    }
  }

  /** Verilen noktaya en yakın sur parçası; kapıların ve kapı kasabalarının olduğu dört yönden uzak tutulur. */
  private wallPoint(x: number, z: number, R: number) {
    let a = Math.atan2(x, z);
    const q = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);
    const off = a - q;
    if (Math.abs(off) < 0.5) a = q + (off < 0 ? -0.5 : 0.5);
    return [Math.sin(a) * R, Math.cos(a) * R];
  }

  /** Baskındaki dev yumruğunu indirdi: gemi ya da sur hasar alır. */
  smash(gi: Giant) {
    if (!this.active || gi.tag !== 'trial' || !gi.raid) return;
    const g = this.game;
    const p = g.player.pos;
    if (this.inBay) {
      const dmg = (0.006 + gi.h * 0.0006) * (gi.form ? 1.6 : 1);
      this.integrity = Math.max(0, this.integrity - dmg);
      this.slowT = T.bay.hitSlow;
      v.set(BAY_X + (Math.random() - 0.5) * 6, BAY_Y + 5, this.shipZ + (Math.random() - 0.5) * 20);
      g.audio.stomp(0.9);
      g.shakeCam(Math.max(0, 0.8 - Math.hypot(v.x - p.x, v.z - p.z) / 120));
      g.particles.burst(v, 26, 14, 1, 0x8a6a48, 3, -8, 1.6, -0.2);
      g.smoke.burst(v, 8, 6, 2.6, 0xdfe9ee, 3, 2, 4, 2);
      if (this.integrity <= 0) this.finish(false, 'Gemi battı');
      return;
    }
    if (this.def?.kind !== 'wall') return;
    this.integrity = Math.max(0, this.integrity - T.wall.hit);
    const R = W.walls[2].r + HALF_T;
    v.set(Math.sin(this.outward) * R, W.wallH * (0.55 + Math.random() * 0.35), Math.cos(this.outward) * R);
    g.audio.explosion(v.x, v.z);
    g.shakeCam(Math.max(0.35, 1.3 - Math.hypot(v.x - p.x, v.z - p.z) / 150));
    g.particles.burst(v, 40, 26, 1.2, 0xb8b0a0, 4, -6, 2.2, -0.2);
    g.smoke.burst(v, 12, 9, 3, 0x8a8478, 5, 2, 5, 1.8);
    if (this.integrity <= 0) this.finish(false, 'Sur yıkıldı');
  }

  // ---------------------------------------------------------------- akış
  update(dt: number) {
    if (!this.def) return;
    const g = this.game;
    if (this.over) {
      this.overT += dt;
      if (this.inBay && this.overT > 5) this.leaveBay();
      if (this.overT > 14) this.clear();
      return;
    }
    const def = this.def;
    if (this.stage === 'prep') {
      this.stageT -= dt;
      if (this.stageT <= 0) this.start();
      return;
    }
    this.t += dt;
    if (def.kind === 'bay') {
      this.updateBay(dt);
      return;
    }
    // Baskın yerinden çok uzaklaşan oyuncu baskını kaybeder.
    const p = g.player;
    const far = Math.hypot(p.pos.x - this.site.x, p.pos.z - this.site.z) > 760 && !p.dead;
    if (far) {
      if (this.farT === 0) g.hud.toast('Baskın yerinden uzaklaşıyorsun — geri dön!');
      this.farT += dt;
      if (this.farT > 10) {
        this.finish(false, 'Baskın yerini terk ettin');
        return;
      }
    } else this.farT = 0;

    if (def.kind === 'field') {
      if (this.stage === 'rest') {
        this.stageT -= dt;
        if (this.stageT <= 0) {
          this.stage = 'fight';
          this.wave += 1;
          this.spawnPack(this.wave);
        }
      } else if (!this.list.some((x) => x.alive)) {
        if (this.wave >= PACKS.length - 1) this.finish(true);
        else {
          this.stage = 'rest';
          this.stageT = T.rest;
          g.hud.toast(`Sürü ${this.wave + 1} temizlendi — sıradaki ${T.rest} saniye sonra`);
        }
      }
      return;
    }
    const b = this.boss;
    if (!b) return;
    if (def.kind === 'duel') {
      if (this.stage === 'fight' && (!b.alive || b.hp <= b.maxHp * 0.5)) {
        // Kız Dev yarı canda sura koşup tırmanır; yerine Hücum Devi gelir.
        this.stage = 'second';
        if (b.alive) {
          this.bossHidden = true;
          const [wx, wz] = this.wallPoint(b.pos.x, b.pos.z, W.walls[0].r);
          b.climbWall(wx, wz, W.wallH);
        }
        const [x, z] = this.spot(70, 110);
        this.second = this.shifter('haykiran', x, z, TRIAL_POWER.kizHucum);
        g.hud.banner('HÜCUM DEVİ', b.alive ? 'Kız Dev sura tırmandı — önce bunu indir' : 'Kız Dev düştü — şimdi bunu indir');
      } else if (this.stage === 'second' && this.second && !this.second.alive) {
        if (!this.bossHidden) this.finish(true);
        else {
          this.stage = 'finale';
          this.bossHidden = false;
          // Surdan aşağı, şehrin içine atlar.
          const k = (W.walls[0].r - 55) / (Math.hypot(b.pos.x, b.pos.z) || 1);
          const x = b.perch ? b.perch.x * ((W.walls[0].r - 55) / W.walls[0].r) : b.pos.x * k;
          const z = b.perch ? b.perch.z * ((W.walls[0].r - 55) / W.walls[0].r) : b.pos.z * k;
          b.descend(x, z);
          g.audio.stomp(1.3);
          g.shakeCam(0.8);
          g.smoke.burst(v.set(x, b.pos.y + 2, z), 26, 12, 3, 0x9a948a, 8, 2, 8, 2);
          g.hud.banner('KIZ DEV SURDAN İNDİ', 'Canının yarısı kaldı — işini bitir');
        }
      } else if (this.stage === 'finale' && !b.alive) this.finish(true);
      return;
    }
    if (def.kind === 'wall' && !this.halfDone && b.alive && b.hp <= b.maxHp * 0.5) {
      // Yarı can: dev barı dolar; iğnesi olmayana bir Hücum iğnesi verilir.
      this.halfDone = true;
      g.meter.value = g.meter.max;
      if (!g.meter.canTransform()) g.meter.addNeedle('haykiran');
      g.hud.banner('CANI YARIYA İNDİ', 'Dev barın doldu — T ile deve dönüş, surdan atla ve işini bitir');
      g.audio.awaken();
    }
    if (!b.alive) this.finish(true);
  }

  private finish(won: boolean, why = '') {
    const g = this.game;
    const def = this.def;
    if (!def || this.over) return;
    this.over = true;
    this.won = won;
    this.overT = 0;
    this.stage = 'done';
    // Geride kalan baskın devleri buhar olup çekilir.
    for (const gi of this.list) {
      if (!gi.alive) continue;
      const i = g.giants.indexOf(gi);
      if (i >= 0) g.giants.splice(i, 1);
      g.smoke.burst(v.copy(gi.pos).setY(gi.pos.y + gi.h * 0.5), 20, 8, 3, 0xe8e8e8, gi.h * 0.3, 2, gi.h * 0.3, 2);
      gi.dispose(g.scene);
    }
    this.list.length = 0;
    this.boss = null;
    this.second = null;
    this.bossHidden = false;
    if (!won) {
      this.result = { id: def.id, won: false, text: `${def.name}: kaybedildi — ${why}` };
      g.hud.banner('BASKIN KAYBEDİLDİ', `${why} — O ile yeniden dene`);
      return;
    }
    const score = trialScore(def, { time: this.t, deaths: this.deaths, integrity: this.integrity });
    const grade: Grade = gradeOf(score, def.base);
    const reward = trialReward(def, score);
    const chests = chestCount(grade);
    const s = g.save.trials;
    s.best[def.id] = betterBest(s.best[def.id], { score, grade, time: Math.round(this.t) });
    s.chests[def.chest] = Math.min(99, s.chests[def.chest] + chests);
    g.grantCoins(reward.coins);
    g.grantXp(reward.xp);
    storeSave(g.save);
    g.meter.value = Math.min(g.meter.max, g.meter.value + 40);
    g.audio.kill(true);
    const text = `${def.name}: ${grade} · ${score} puan · ${clock(this.t)} · ${this.deaths} düşüş · +◆ ${reward.coins} · +${chests} ${CHEST_NAMES[def.chest]}`;
    this.result = { id: def.id, won: true, text };
    g.hud.banner(`BASKIN BİTTİ · ${grade}`, `${score} puan · +${reward.coins} av puanı · +${chests} ${CHEST_NAMES[def.chest]} — O ile aç`);
    g.hud.toast(text);
  }

  /** Sayfadan: sürmekte olan baskını bırakır. */
  abort() {
    if (this.active) this.finish(false, 'Baskından çekildin');
  }

  private clear() {
    const g = this.game;
    if (this.inBay) this.leaveBay();
    for (const gi of this.list) {
      // Ölen devler erimelerini sürdürür; ayaktakiler kaldırılır.
      if (!gi.alive) continue;
      const i = g.giants.indexOf(gi);
      if (i >= 0) g.giants.splice(i, 1);
      gi.dispose(g.scene);
    }
    this.list.length = 0;
    this.boss = null;
    this.second = null;
    this.def = null;
    this.over = true;
  }

  /** HUD kutusu: baskının adı, aşaması ve sağlamlık (ya da hedef devin canı). */
  raidView() {
    const def = this.def;
    if (!def) return null;
    let line: string;
    let bar = this.integrity;
    let place = 'CAN';
    const b = this.second?.alive ? this.second : this.boss;
    if (this.over) line = this.won ? 'Bitti' : 'Kaybedildi';
    else if (this.stage === 'prep') line = `${Math.ceil(this.stageT)} sn içinde başlıyor`;
    else if (def.kind === 'bay') {
      const left = Math.max(0, BAY_Z + T.bay.len / 2 - this.shipZ);
      line = `${clock(this.t)} · varışa ${Math.round(left)} m`;
      place = 'GEMİ';
    } else if (def.kind === 'wall') {
      line = `${clock(this.t)} · Muazzam Dev %${Math.round(((this.boss?.hp ?? 0) / (this.boss?.maxHp ?? 1)) * 100)}`;
      place = 'SUR';
    } else if (def.kind === 'field') {
      line = this.stage === 'rest' ? `${clock(this.t)} · sıradaki sürü ${Math.ceil(this.stageT)} sn` : `${clock(this.t)} · Sürü ${this.wave + 1}/${PACKS.length} · ${this.list.filter((x) => x.alive).length} dev`;
      bar = 1 - (this.wave + (this.stage === 'rest' ? 1 : 0)) / PACKS.length;
      place = 'SÜRÜ';
    } else {
      line = `${clock(this.t)} · ${b?.type.name ?? ''}`;
      bar = b && b.alive ? b.hp / b.maxHp : 0;
    }
    const lives = this.over ? '' : ` · ${'♥'.repeat(Math.max(0, T.lives - this.deaths))}`;
    return { name: def.name, place, line: line + lives, integrity: bar, over: this.over, won: this.won };
  }
}
