import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { woodMaterial } from '../core/masonry';
import { mulberry32 } from '../core/rng';
import { storeSave } from '../core/save';
import { CFG } from '../data/config';
import { rollTitan, TITANS } from '../data/titans';
import type { Giant } from '../enemies/giant';
import type { CommonKind } from '../enemies/giantTypes';
import type { Game } from '../game';
import { campName } from '../systems/camps';
import { addMastery } from '../systems/mastery';
import { heat, huntSpots, pickSite, rollLoot, type Loot, type TreasureSite, type TreasureStep } from '../systems/treasure';
import { ringOf, wallDist } from './layout';

const GOLD = 0xffcf5a;
const RUNE = 0x6fe0ff;
/** Hazinenin başındaki nöbetçiler: bölgeye göre güçlenir. */
const GUARDS: CommonKind[][] = [
  ['normal', 'runner', 'normal'],
  ['normal', 'jaw', 'armored'],
  ['abnormal', 'jaw', 'armored', 'leaper'],
];
const v = new THREE.Vector3();

/** Ganimet kartı: sandık açılınca ekranda birkaç saniye duran üç eşya. */
export interface LootCard {
  icon: Loot['id'];
  name: string;
  sub: string;
}

function column(color: number, r: number, h: number) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r, h, 10, 1, true).translate(0, h / 2, 0),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  );
  mesh.visible = false;
  return mesh;
}

/**
 * Hazine avı: haritayı kullanınca bir yer işaretlenir. Yere varınca nöbetçi devler çıkar; temizlenince üç işaret taşı
 * parlar, hepsi yakılınca gömülü sandık sıcak–soğuk ipucuyla aranır, kazılıp açılır ve üç farklı ganimet verir.
 */
export class Treasure {
  readonly sites: TreasureSite[] = [];
  private readonly beam = column(GOLD, 1.4, 170);
  private readonly stones: { group: THREE.Group; glow: THREE.MeshBasicMaterial; beam: THREE.Mesh; at: THREE.Vector3 }[] = [];
  private readonly chest = new THREE.Group();
  private readonly lid = new THREE.Group();
  private readonly prize = new THREE.Vector3();
  private guards: Giant[] = [];
  private total = 0;
  /** Sandığın topraktan çıkışı, kapağın açılışı ve kaybolması (-1: sürmüyor). */
  private riseT = -1;
  private openT = -1;
  /** Yerleştirilmiş yer (-1: yok). */
  private placed = -1;
  private cards: LootCard[] = [];
  private cardT = 0;
  private t = 0;

  constructor(private readonly game: Game) {
    const w = game.world;
    const add = (name: string, x: number, z: number) => {
      const zone = ringOf(x, z) - 1;
      if (zone < 0 || wallDist(x, z) < 90) return;
      if (this.sites.some((s) => Math.hypot(s.x - x, s.z - z) < 260)) return;
      this.sites.push({ id: this.sites.length, name, x, z, zone });
    };
    for (const l of w.landmarks) if (['tower', 'windmill', 'chapel', 'castle'].includes(l.kind)) add(campName(l), l.sx, l.sz);
    for (const vl of w.villages) if (vl.zone > 0 && !vl.id) add('Yıkık köy', vl.x, vl.z);

    const slab = new THREE.MeshLambertMaterial({ color: 0x7d7a72 });
    const slabGeo = mergeGeometries([new THREE.BoxGeometry(1.1, 2.5, 0.5).translate(0, 1.1, 0), new THREE.BoxGeometry(1.7, 0.4, 1.1).translate(0, 0.1, 0), new THREE.ConeGeometry(0.72, 0.55, 4).rotateY(Math.PI / 4).scale(1, 1, 0.46).translate(0, 2.6, 0)])!;
    const runeGeo = mergeGeometries([new THREE.BoxGeometry(0.07, 1.1, 0.54).translate(0, 1.25, 0), new THREE.BoxGeometry(0.5, 0.07, 0.54).translate(0, 1.5, 0), new THREE.BoxGeometry(0.34, 0.07, 0.54).rotateZ(0.7).translate(0.08, 1.05, 0)])!;
    for (let i = 0; i < 3; i++) {
      const group = new THREE.Group();
      const glow = new THREE.MeshBasicMaterial({ color: 0x2c4850 });
      const body = new THREE.Mesh(slabGeo, slab);
      body.castShadow = true;
      group.add(body, new THREE.Mesh(runeGeo, glow));
      group.visible = false;
      const beam = column(RUNE, 0.5, 46);
      game.scene.add(group, beam);
      this.stones.push({ group, glow, beam, at: new THREE.Vector3() });
    }
    this.buildChest();
    game.scene.add(this.beam, this.chest);
    // Yarım kalan av kayıttan sürer.
    const h = this.hunt;
    if (h && !this.sites[h.site]) game.save.treasure.hunt = null;
  }

  private buildChest() {
    const wood = woodMaterial(0x6a3d1f);
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a53a, roughness: 0.35, metalness: 0.6 });
    const add = (to: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      to.add(mesh);
    };
    const W = 1.9;
    const D = 1.15;
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    add(this.chest, mergeGeometries([box(W, 0.85, 0.08, 0, 0.42, D / 2), box(W, 0.85, 0.08, 0, 0.42, -D / 2), box(0.08, 0.85, D, W / 2, 0.42, 0), box(0.08, 0.85, D, -W / 2, 0.42, 0), box(W, 0.08, D, 0, 0.04, 0)])!, wood);
    add(this.chest, mergeGeometries([-0.7, 0.7].flatMap((x) => [box(0.14, 0.87, D + 0.12, x, 0.42, 0)]).concat([box(W + 0.08, 0.1, D + 0.1, 0, 0.05, 0), box(0.3, 0.32, 0.1, 0, 0.72, D / 2 + 0.05)]))!, gold);
    // Altınlar: sandığın içini dolduran sikke yığını.
    const coins: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.8, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.34, 0.6).translate(0, 0.52, 0)];
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 46);
      coins.push(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 10).rotateX(Math.sin(i * 7) * 0.5).rotateZ(Math.cos(i * 5) * 0.5).translate(Math.sin(a) * r * 0.76, 0.56 + (1 - r * r) * 0.26, Math.cos(a) * r * 0.44));
    }
    // Küre ile silindirin dizinleri aynı türdendir; birleşik yığın tek ağ olur.
    add(this.chest, mergeGeometries(coins)!, gold);
    // Kapak: yarım silindir, arka kenarından menteşeli.
    const dome = new THREE.CylinderGeometry(D / 2 + 0.03, D / 2 + 0.03, W + 0.04, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2);
    const strap = (x: number) => new THREE.CylinderGeometry(D / 2 + 0.07, D / 2 + 0.07, 0.14, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 0, 0);
    wood.side = THREE.DoubleSide;
    const lidWood = new THREE.Group();
    add(lidWood, dome, wood);
    add(lidWood, mergeGeometries([strap(-0.7), strap(0.7)])!, gold);
    lidWood.position.set(0, 0, D / 2);
    this.lid.add(lidWood);
    this.lid.position.set(0, 0.85, -D / 2);
    this.chest.add(this.lid);
    this.chest.visible = false;
  }

  get hunt() {
    return this.game.save.treasure.hunt;
  }
  get site() {
    const h = this.hunt;
    return h ? this.sites[h.site] : null;
  }
  /** Başka bir büyük olay sürerken hazine avı durur. */
  private get blocked() {
    const g = this.game;
    return g.raid.active || g.trials.active || g.march.active || g.cinema.active;
  }

  /** Envanterden: haritayı açar; süren av varsa yerini yeniden gösterir. */
  use() {
    const g = this.game;
    if (this.blocked) {
      g.hud.toast('Baskın sürerken hazine aranmaz');
      return;
    }
    if (!this.hunt) {
      const inv = g.save.inv;
      if (inv.maps <= 0) {
        g.hud.toast('Haritan yok — sandıklardan çıkar, Nuran da satar');
        return;
      }
      const T = g.save.treasure;
      if (T.done.length >= this.sites.length) T.done = [];
      const s = pickSite(this.sites, g.player.pos.x, g.player.pos.z, T.done, Math.random());
      if (!s) return;
      inv.maps -= 1;
      T.hunt = { site: s.id, step: 'go', lit: [] };
      storeSave(g.save);
      g.hud.banner('HAZİNE İŞARETLENDİ', `${s.name} — oraya git, altın ışığı bul`);
      g.audio.levelUp();
    }
    const s = this.site!;
    g.setMark(s.x, s.z);
    g.bigmap.show(s.x, s.z);
  }

  /** Görev satırı (ekranın solunda ve envanterde). */
  line() {
    const h = this.hunt;
    const s = this.site;
    if (!h || !s) return null;
    const p = this.game.player.pos;
    if (h.step === 'go') return `${s.name}: işaretli yere git (${Math.round(Math.hypot(s.x - p.x, s.z - p.z))} m)`;
    if (h.step === 'guard') return `Nöbetçi devleri temizle ${this.total - this.guards.filter((x) => x.alive).length}/${this.total}`;
    if (h.step === 'stones') return `İşaret taşlarını yak ${h.lit.length}/3`;
    if (h.step === 'dig') return `Gömülü sandığı bul: ${heat(Math.hypot(this.prize.x - p.x, this.prize.z - p.z))}`;
    return 'Sandığı aç';
  }

  /** E ipucu. */
  hint() {
    const h = this.hunt;
    const p = this.game.player.pos;
    if (!h || this.placed !== h.site) return '';
    const R = CFG.treasure.reach;
    if (h.step === 'stones' && this.stoneAt(p) >= 0) return 'E — İşaret taşını yak';
    const d = Math.hypot(this.prize.x - p.x, this.prize.z - p.z);
    if (h.step === 'dig' && this.riseT < 0 && d < R) return 'E — Burayı kaz';
    if (h.step === 'chest' && this.openT < 0 && d < R + 0.6) return 'E — Hazine sandığını aç';
    return '';
  }

  private stoneAt(p: THREE.Vector3) {
    const lit = this.hunt?.lit ?? [];
    return this.stones.findIndex((s, i) => !lit.includes(i) && Math.hypot(s.at.x - p.x, s.at.z - p.z) < CFG.treasure.reach && Math.abs(s.at.y - p.y) < 4);
  }

  press() {
    const h = this.hunt;
    if (!h || !this.hint()) return false;
    const g = this.game;
    if (h.step === 'stones') {
      const i = this.stoneAt(g.player.pos);
      const s = this.stones[i];
      h.lit.push(i);
      this.paint();
      g.audio.levelUp();
      g.particles.burst(v.copy(s.at).setY(s.at.y + 1.6), 36, 8, 1, RUNE, 0.6, 3);
      g.rings.spawn(s.at.x, s.at.y + 0.3, s.at.z, 7, RUNE, 0.6);
      if (h.lit.length >= 3) this.next('dig', 'TAŞLAR YANDI', 'Işıklar gömülü sandığı gösteriyor — sıcak–soğuk ipucunu izle');
      else g.hud.toast(`İşaret taşı yandı — ${3 - h.lit.length} taş kaldı`);
      storeSave(g.save);
    } else if (h.step === 'dig') {
      this.riseT = 0;
      this.chest.visible = true;
      g.audio.stomp(0.5);
      g.shakeCam(0.4);
    } else this.unlock();
    return true;
  }

  private next(step: TreasureStep, title: string, sub: string) {
    this.hunt!.step = step;
    this.game.hud.banner(title, sub);
    this.paint();
    storeSave(this.game.save);
  }

  /** Taşları ve sandığı yerin çevresine dizer; yapıya, ağaca ya da suya düşen nokta açık yere kayar. */
  private place(s: TreasureSite) {
    const w = this.game.world;
    const spots = huntSpots(s, mulberry32(9100 + s.id * 77));
    const free = (x: number, z: number, out: THREE.Vector3) => {
      let px = x;
      let pz = z;
      for (let k = 0; k < 40 && (w.solidAt(px, w.heightAt(px, pz) + 1, pz, 1.8) || w.treeNear(px, pz, 2)); k++) {
        const a = k * 2.4;
        px = x + Math.sin(a) * (2 + k * 0.7);
        pz = z + Math.cos(a) * (2 + k * 0.7);
      }
      out.set(px, w.heightAt(px, pz), pz);
    };
    spots.stones.forEach((q, i) => {
      const st = this.stones[i];
      free(q.x, q.z, st.at);
      st.group.position.copy(st.at);
      st.group.rotation.set(Math.sin(i * 3 + s.id) * 0.08, i * 2.1 + s.id, Math.cos(i * 5 + s.id) * 0.08);
      st.beam.position.copy(st.at);
    });
    free(spots.chest.x, spots.chest.z, this.prize);
    this.chest.position.copy(this.prize);
    this.chest.rotation.y = s.id * 1.3;
    this.beam.position.set(s.x, w.heightAt(s.x, s.z) - 1, s.z);
    this.placed = s.id;
    this.riseT = -1;
    this.openT = -1;
    this.lid.rotation.x = 0;
    this.paint();
  }

  /** Görünürlükler adıma göre. */
  private paint() {
    const h = this.hunt;
    const near = h !== null && this.placed === h.site;
    this.stones.forEach((s, i) => {
      const lit = near && h!.lit.includes(i);
      s.group.visible = near;
      s.beam.visible = near && h!.step === 'stones' && !lit;
      s.glow.color.setHex(lit ? RUNE : 0x2c4850);
    });
    this.chest.visible = (near && (h!.step === 'chest' || this.riseT >= 0)) || this.openT >= 0;
    if (near && h!.step === 'chest') this.chest.position.y = this.prize.y;
  }

  private clearGuards() {
    for (const gi of this.guards) {
      if (!gi.alive) continue;
      gi.tag = '';
      gi.persistent = false;
    }
    this.guards = [];
    this.total = 0;
  }

  private spawnGuards(s: TreasureSite) {
    const g = this.game;
    const kinds = GUARDS[Math.min(s.zone, GUARDS.length - 1)];
    kinds.forEach((k, i) => {
      const a = (i / kinds.length) * Math.PI * 2 + s.id;
      const x = s.x + Math.sin(a) * 22;
      const z = s.z + Math.cos(a) * 22;
      const gi = g.spawner.spawn(k, x, z, g);
      gi.tag = 'treasure';
      gi.persistent = true;
      gi.sitting = false;
      gi.home = new THREE.Vector3(s.x, 0, s.z);
      this.guards.push(gi);
      g.particles.burst(v.set(x, g.world.heightAt(x, z) + 2, z), 30, 12, 1.1, 0xb8a78a, 3, 3);
    });
    this.total = this.guards.length;
  }

  update(dt: number) {
    this.t += dt;
    if (this.cardT > 0) this.cardT -= dt;
    this.stepLid(dt);
    const g = this.game;
    const h = this.hunt;
    const s = this.site;
    this.beam.visible = false;
    if (!h || !s) return;
    const p = g.player.pos;
    const d = Math.hypot(s.x - p.x, s.z - p.z);
    const T = CFG.treasure;
    if (this.placed !== s.id) {
      if (d < 700) this.place(s);
      else if (this.placed >= 0) {
        this.placed = -1;
        this.paint();
      }
    }
    if (this.blocked) return;
    const pulse = 0.24 + Math.sin(this.t * 2.4) * 0.08;
    (this.beam.material as THREE.MeshBasicMaterial).opacity = pulse;
    if (h.step === 'go' || h.step === 'guard') this.beam.visible = d < 2400;
    if (h.step === 'go') {
      if (d < T.arrive && !g.player.dead) {
        this.place(s);
        this.spawnGuards(s);
        g.clearMark();
        this.next('guard', 'HAZİNENİN NÖBETÇİLERİ', 'Önce sandığı bekleyen devleri temizle');
      }
      return;
    }
    if (h.step === 'guard') {
      if (d > T.leave) {
        this.clearGuards();
        h.step = 'go';
        g.setMark(s.x, s.z);
        g.hud.toast('Hazineden uzaklaştın — nöbetçiler yerine döndü');
      } else if (this.guards.every((x) => !x.alive)) {
        this.guards = [];
        this.next('stones', 'ÜÇ İŞARET TAŞI', 'Mavi ışıklı taşları bul, E ile yak');
      }
      return;
    }
    if (this.placed !== s.id) return;
    // Yanan taşlardan sandığa doğru kıvılcımlar akar.
    if (h.step === 'dig' || h.step === 'stones') {
      for (const i of h.lit) {
        if (Math.random() > 0.55) continue;
        const a = this.stones[i].at;
        const dx = this.prize.x - a.x;
        const dz = this.prize.z - a.z;
        const l = Math.hypot(dx, dz) || 1;
        g.particles.emit(a.x, a.y + 1.7, a.z, (dx / l) * 9, 1.2, (dz / l) * 9, 1.1, RUNE, -1.2, 0.3, 0);
      }
    }
    if (h.step === 'dig' && this.riseT >= 0) {
      this.riseT += dt;
      const u = Math.min(1, this.riseT / 1.5);
      this.chest.position.y = this.prize.y - 1.7 * (1 - u) ** 2;
      if (Math.random() < 0.8) g.particles.emit(this.prize.x + (Math.random() - 0.5) * 2.4, this.prize.y + 0.2, this.prize.z + (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 3 + Math.random() * 4, (Math.random() - 0.5) * 3, 0.7, 0x8a6b45, -14);
      if (u >= 1) {
        this.riseT = -1;
        this.next('chest', 'GİZLİ HAZİNE', 'E ile sandığı aç');
        g.audio.levelUp();
      }
    }
    if (h.step === 'chest' && Math.random() < 0.3) g.particles.emit(this.prize.x + (Math.random() - 0.5) * 2, this.prize.y + 0.8, this.prize.z + (Math.random() - 0.5) * 2, 0, 1.6, 0, 1, GOLD, 0, 0.22, 0);
  }

  /** Kapak açılır, ganimet saçılır; sandık bir süre sonra kaybolur. */
  private stepLid(dt: number) {
    if (this.openT < 0) return;
    const g = this.game;
    this.openT += dt;
    const u = Math.min(1, this.openT / 0.7);
    this.lid.rotation.x = -1.9 * (1 - (1 - u) ** 3);
    if (this.openT < 2.4 && Math.random() < 0.9) g.particles.emit(this.prize.x + (Math.random() - 0.5), this.prize.y + 1, this.prize.z + (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 3, 4 + Math.random() * 4, (Math.random() - 0.5) * 3, 1, GOLD, -9, 0.26, 0);
    if (this.openT > 14) {
      this.openT = -1;
      this.chest.visible = false;
      this.placed = -1;
      this.paint();
    }
  }

  private unlock() {
    const g = this.game;
    const s = this.site!;
    const T = g.save.treasure;
    this.openT = 0;
    T.found += 1;
    T.done.push(s.id);
    T.hunt = null;
    this.stones.forEach((x) => (x.beam.visible = false));
    this.cards = rollLoot(Math.random, s.zone).map((l) => this.give(l));
    this.cardT = 8;
    g.audio.levelUp();
    g.hud.flash('#ffe9a8', 0.4, 0.5);
    g.shakeCam(0.3);
    g.rings.spawn(this.prize.x, this.prize.y + 0.6, this.prize.z, 12, GOLD, 0.8);
    storeSave(g.save);
  }

  /** Ganimeti verir ve kartını döner. */
  private give(l: Loot): LootCard {
    const g = this.game;
    const p = g.player;
    const card = (name: string, sub: string): LootCard => ({ icon: l.id, name, sub });
    switch (l.id) {
      case 'coins':
        g.grantCoins(l.n);
        return card(`${l.n} av puanı`, 'Altın kesesi');
      case 'xp':
        g.grantXp(l.n);
        return card(`${l.n} tecrübe`, 'Eski avcının günlüğü');
      case 'needle': {
        const form = rollTitan(Math.random());
        g.meter.addNeedle(form);
        return card(TITANS[form].needle, `${TITANS[form].name} iğnesi`);
      }
      case 'knives':
        g.save.inv.knives = Math.min(CFG.inv.knifeMax, g.save.inv.knives + l.n);
        p.fillSwords();
        return card(`${l.n} bıçak ve yeni kılıçlar`, 'Usta işi çelik');
      case 'medic':
        g.save.inv.sargi = Math.min(CFG.inv.sargiMax, g.save.inv.sargi + l.n);
        p.hp = p.maxHp;
        return card(`${l.n} sargı`, 'Canın da doldu');
      case 'spears':
        p.spears = Math.min(p.maxSpears, p.spears + l.n);
        return card(`${l.n} patlar mızrak`, 'Q ile fırlat');
      case 'flares':
        g.flares.give(l.n);
        return card(`${l.n} işaret fişeği`, 'J ile at');
      case 'gear':
        g.inventory.giveGear();
        return card('Teçhizat', 'Gözlük ya da atkı');
      case 'map':
        g.save.inv.maps = Math.min(CFG.inv.mapMax, g.save.inv.maps + 1);
        return card('Yeni hazine haritası', 'Bir hazine daha var');
      case 'power': {
        const form = g.meter.selected;
        addMastery(g.save, form, l.n);
        return card(`${l.n} dev ustalığı`, `${TITANS[form as keyof typeof TITANS]?.name ?? 'Kendi devin'} güçlendi`);
      }
    }
  }

  /** Açılan sandığın ganimet kartları (ekranda kalma süresi dolana dek). */
  view() {
    return this.cardT > 0 ? this.cards : null;
  }
}
