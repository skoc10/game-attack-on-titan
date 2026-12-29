import * as THREE from 'three';
import type { Game } from '../game';
import { KIND } from '../systems/fxRules';
import { CFG } from '../data/config';
import { BOSSES, MARCH_GUARD } from '../enemies/giantTypes';
import { Giant } from '../enemies/giant';
import { buildHumanoid, type Humanoid } from '../enemies/humanoid';
import { mulberry32 } from '../core/rng';
import type { NpcView } from './npcs';
import { EDGE } from './layout';

const M = CFG.march;
const v = new THREE.Vector3();
const shift = new THREE.Matrix4();
const REALM_Y = 1500;
const REALM_R = 300;
const ICE_FOG = 0x5f86a6;
const TALK_REACH = 4.5;

/**
 * Yürüyen Dev'lerin koldaki yerleri: Koruyucu Dev'e göre [sağa, ileri] (m). İkişer ikişer iki yanında, dörder dörder ardında;
 * hiçbiri kemik gövdenin altında ya da kollarının arasında kalmaz.
 */
export const WALKER_SLOTS: [number, number][] = [
  [-165, 70], [165, 70],
  [-150, -60], [150, -60], [-255, -20], [255, -20],
  [-150, -190], [150, -190], [-250, -150], [250, -150],
  [-120, -320], [120, -320], [-225, -290], [225, -290],
];
const GUARD_SPOTS: [number, number][] = [[-8, 74], [9, 30], [-10, -4], [8, -36], [-6, -78]];

export type MarchEnd = 'won' | 'survived' | 'lost';

/** Kalan süreyi dk:sn olarak yazar. */
export function clock(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Yürüyüşün sonucu: Koruyucu Dev öldüyse zafer, süre dolduysa sağ kalma, oyuncu öldüyse yenilgi. */
export function marchOutcome(leaderAlive: boolean, timeLeft: number, playerDead: boolean): MarchEnd | null {
  if (playerDead) return 'lost';
  if (!leaderAlive) return 'won';
  if (timeLeft <= 0) return 'survived';
  return null;
}

/**
 * Buz Âlemi ve Büyük Yürüyüş.
 * Dev formundan çıkınca bazen zamanın donduğu, her yanı buzla kaplı bir âlem açılır. Orada bekleyen Ayaz'la konuşup
 * Büyük Yürüyüş başlatılabilir: Koruyucu Dev ve ardında sıra hâlinde yürüyen devler oyuncunun üstüne gelir.
 * Koruyucu Dev öldürülürse yürüyüş çöker; süre dolana dek sağ kalınırsa yürüyüş geçip gider.
 */
export class March {
  /** Buz Âlemi açık mı (dünya donmuş, oyuncu buz ovasında). */
  inRealm = false;
  /** Ayaz'la konuşma penceresi açık mı. */
  talking = false;
  /** Yürüyüş sürüyor mu. */
  active = false;
  private cooldown: number = M.firstDelay;
  private timeLeft = 0;
  private alertT = 0;
  private resultT = 0;
  private result: MarchEnd | null = null;
  private leader: Giant | null = null;
  /** Koruyucu Dev canı yarıya inince muazzam forma büründü mü. */
  private morphed = false;
  private readonly walkers: Giant[] = [];
  /** Göğüs tablasındaki nöbetçiler, düşen dalga sayısı ve yeni dalgaya kalan süre. */
  private guards: Giant[] = [];
  private waves = 0;
  private guardT = 0;
  /** Kemik gövdenin bir önceki karedeki yeri (üstündekileri taşımak için) ve yürüyüş hızı. */
  private readonly prev = new THREE.Matrix4();
  private readonly lastPos = new THREE.Vector3();
  private pace = 0;
  private lastYaw = 0;
  private inside = false;
  private group: THREE.Group | null = null;
  private guide: Humanoid | null = null;
  private readonly guidePos = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly center = new THREE.Vector3();
  private auroras: THREE.Mesh[] = [];
  private t = 0;
  private snowT = 0;
  private saved: { fog: number; near: number; far: number; hemi: number; sun: number; sky: boolean; mountains: boolean } | null = null;

  constructor(private readonly game: Game) {}

  // ---------------------------------------------------------------- Buz Âlemi
  /** Dev formundan çıkıldı: bekleme süresi dolduysa ve şans tutarsa âlem açılır. */
  onRevert() {
    const g = this.game;
    if (this.inRealm || this.active || this.cooldown > 0 || g.raid.active || g.trials.active || g.player.dead) return;
    if (Math.random() > M.chance) return;
    this.enterRealm();
  }

  private build() {
    const group = new THREE.Group();
    const rng = mulberry32(7741);
    const ice = new THREE.MeshLambertMaterial({ color: 0x9fc6de });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(REALM_R * 3, 64).rotateX(-Math.PI / 2), ice);
    floor.receiveShadow = true;
    group.add(floor);
    // Buzun altından parlayan çatlaklar: merkezden dışa uzanan ince, soluk çizgiler.
    const crackMat = new THREE.MeshBasicMaterial({ color: 0x8fd6f2, transparent: true, opacity: 0.55 });
    const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < 46; i++) {
      const a = rng() * Math.PI * 2;
      const d = 8 + rng() * REALM_R;
      const len = 30 + rng() * 120;
      const c = new THREE.Mesh(strip, crackMat);
      c.scale.set(0.35 + rng() * 0.5, 1, len);
      c.position.set(Math.sin(a) * d, 0.04, Math.cos(a) * d);
      c.rotation.y = rng() * Math.PI;
      group.add(c);
    }
    // Buz dikitleri: yakında seyrek, uzakta sık ve yüksek.
    const spireMat = new THREE.MeshLambertMaterial({ color: 0x7fb6d4, flatShading: true });
    const spire = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
    for (let i = 0; i < 110; i++) {
      const a = rng() * Math.PI * 2;
      const d = 26 + rng() * rng() * (REALM_R * 1.6);
      const h = 5 + rng() * 14 + (d / REALM_R) * 30 * rng();
      const s = new THREE.Mesh(spire, spireMat);
      s.scale.set(1 + h * 0.13, h, 1 + h * 0.13);
      s.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      s.rotation.set((rng() - 0.5) * 0.3, rng() * 6, (rng() - 0.5) * 0.3);
      s.castShadow = true;
      group.add(s);
    }
    // Kutup ışıkları: gökte dalgalanan soluk perdeler.
    for (const [color, y, r, rot] of [
      [0x5ff0c8, 210, 620, 0.3],
      [0x8a7cff, 260, 760, 2.1],
      [0x5fc8ff, 180, 540, 4.0],
    ] as const) {
      const geo = new THREE.PlaneGeometry(900, 150, 40, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 0.012 + rot) * 90);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.position.set(Math.sin(rot) * r, y, Math.cos(rot) * r);
      m.rotation.y = rot + Math.PI / 2;
      group.add(m);
      this.auroras.push(m);
    }
    // Ayaz: âlemin bekçisi; kırağı rengi pelerinli, ak saçlı bir insan.
    const guide = buildHumanoid(
      1.8,
      { skin: 0xe6eef2, top: 0xb8d4e2, sleeve: 0xb8d4e2, legs: 0x6f8a9a, boots: 0x4a5a66, hair: 0xf4fafc, hairStyle: 'ponytail', eye: 0x5fd8ff },
      { style: 'human', head: 1.03 },
    );
    group.add(guide.root);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, fog: false }));
    gem.position.y = 2.55 / 1.8;
    guide.root.add(gem);
    this.guide = guide;
    this.game.scene.add(group);
    this.group = group;
  }

  /** Âlemi açar: dünya donar, oyuncu buz ovasına geçer. */
  enterRealm() {
    const g = this.game;
    const p = g.player;
    if (this.inRealm || p.mode === 'titan') return;
    if (!this.group) this.build();
    const fog = g.scene.fog as THREE.Fog;
    this.saved = { fog: fog.color.getHex(), near: fog.near, far: fog.far, hemi: g.hemiLight.intensity, sun: g.sunLight.intensity, sky: g.world.sky.visible, mountains: g.world.mountains.visible };
    fog.color.setHex(ICE_FOG);
    fog.near = 40;
    fog.far = 620;
    g.hemiLight.intensity = 0.5;
    g.sunLight.intensity = 0.9;
    (g.scene.background as THREE.Color).setHex(ICE_FOG);
    g.world.sky.visible = false;
    g.world.mountains.visible = false;
    this.back.copy(p.pos);
    this.center.set(p.pos.x, REALM_Y, p.pos.z);
    this.group!.position.copy(this.center);
    this.group!.visible = true;
    g.world.realmY = REALM_Y;
    p.pos.set(this.center.x, REALM_Y, this.center.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.grapple.release();
    p.grapple2.release();
    p.moveTarget = null;
    // Ayaz oyuncunun baktığı yönde, birkaç adım ötede bekler.
    const yaw = p.faceYaw;
    this.guidePos.set(this.center.x + Math.sin(yaw) * 9, REALM_Y, this.center.z + Math.cos(yaw) * 9);
    this.guide!.root.position.set(Math.sin(yaw) * 9, 0, Math.cos(yaw) * 9);
    this.guide!.root.rotation.y = yaw + Math.PI;
    this.inRealm = true;
    this.talking = false;
    this.t = 0;
    g.hud.flash('#e8f6ff', 0.9, 1.2);
    g.audio.crystal();
    g.hud.banner('BUZ ÂLEMİ', 'Zaman dondu. Karşında biri bekliyor — yanına git ve E ile konuş');
  }

  /** Âlemden çıkar: dünya kaldığı yerden sürer. */
  private leaveRealm() {
    const g = this.game;
    const p = g.player;
    const s = this.saved;
    if (!this.inRealm || !s) return;
    const fog = g.scene.fog as THREE.Fog;
    fog.color.setHex(s.fog);
    fog.near = s.near;
    fog.far = s.far;
    g.hemiLight.intensity = s.hemi;
    g.sunLight.intensity = s.sun;
    (g.scene.background as THREE.Color).setHex(s.fog);
    g.world.sky.visible = s.sky;
    g.world.mountains.visible = s.mountains;
    g.world.realmY = null;
    this.group!.visible = false;
    p.pos.set(this.back.x, g.world.heightAt(this.back.x, this.back.z), this.back.z);
    p.vel.set(0, 0, 0);
    p.onGround = true;
    p.invuln = Math.max(p.invuln, 2);
    this.inRealm = false;
    this.talking = false;
    this.saved = null;
    this.cooldown = M.cooldown;
    g.hud.flash('#e8f6ff', 0.9, 1);
    g.audio.shatter();
  }

  /** Oyuncu Ayaz'ın yanındaysa konuşma penceresini açar. */
  tryTalk() {
    const p = this.game.player;
    if (!this.inRealm || p.mode !== 'foot') return false;
    if (Math.hypot(p.pos.x - this.guidePos.x, p.pos.z - this.guidePos.z) > TALK_REACH) return false;
    this.talking = true;
    p.moveTarget = null;
    this.game.audio.pickup();
    return true;
  }

  /** Pencere açıkken tuşlar: 1 yürüyüşü başlatır, 2 geri döndürür, E ya da Esc pencereyi kapatır. */
  keys() {
    const inp = this.game.input;
    if (!this.talking) return;
    if (inp.pressed('KeyE') || inp.pressed('Escape')) {
      this.talking = false;
    } else if (inp.pressed('Digit1')) {
      this.leaveRealm();
      this.begin();
    } else if (inp.pressed('Digit2')) {
      this.leaveRealm();
      this.game.hud.toast('Buz Âlemi kapandı — dünya kaldığı yerden sürüyor');
    }
  }

  view(): NpcView | null {
    if (!this.talking) return null;
    return {
      name: 'Ayaz',
      role: 'Buz Âlemi’nin Bekçisi',
      greet: 'Burada zaman donar. Dışarıda dağlar yürümeyi bekliyor; onları uyandırırsan durdurabilecek tek kişi sensin.',
      options: [
        {
          key: '1',
          text: 'Büyük Yürüyüş’ü başlat',
          sub: `Koruyucu Dev ve ${WALKER_SLOTS.length} Yürüyen Dev üstüne gelir · ${clock(M.time)} dayan ya da Koruyucu Dev’i öldür · ödül ◆ ${M.reward.coins}`,
          off: false,
        },
        { key: '2', text: 'Geri dön', sub: 'Hiçbir şey olmadan dünyana dönersin', off: false },
      ],
      note: 'Kaburgaların arasından Koruyucu Dev’in içine gir: göğüs tablasında nöbetçiler, ortada Buz Yürek var. Surlardaki topları da kullan (E).',
    };
  }

  // ---------------------------------------------------------------- Büyük Yürüyüş
  /** Yürüyüşü başlatır: Koruyucu Dev oyuncunun dışında bir hatta doğar, ardında devler sıralanır. */
  begin() {
    const g = this.game;
    const p = g.player.pos;
    this.clearGiants();
    // Devler oyuncunun dış yanından gelir; harita kenarına çok yakınsa iç yandan.
    const r = Math.hypot(p.x, p.z) || 1;
    let dx = p.x / r;
    let dz = p.z / r;
    if (r + M.dist > EDGE - 120) {
      dx = -dx;
      dz = -dz;
    }
    const lx = p.x + dx * M.dist;
    const lz = p.z + dz * M.dist;
    const leader = new Giant(BOSSES.kemik, lx, lz, g);
    this.enlist(leader);
    this.leader = leader;
    this.morphed = false;
    const c = Math.cos(leader.yaw);
    const s = Math.sin(leader.yaw);
    for (const [x, z] of WALKER_SLOTS) {
      const w = new Giant(BOSSES.yuruyen, lx + x * c + z * s, lz - x * s + z * c, g);
      this.enlist(w);
      w.yaw = leader.yaw;
      this.walkers.push(w);
    }
    this.lastPos.copy(leader.pos);
    this.pace = 8;
    this.lastYaw = leader.yaw;
    this.inside = false;
    this.waves = 0;
    leader.body.root.rotation.y = leader.yaw;
    leader.long!.rig.updateWorldMatrix(true, false);
    this.prev.copy(leader.long!.rig.matrixWorld);
    g.world.deck = (x, z) => this.leader?.long?.floorAt(x, z) ?? null;
    this.spawnGuards();
    this.active = true;
    this.result = null;
    this.timeLeft = M.time;
    this.alertT = 0;
    g.strikeAt(lx, leader.pos.y, lz, leader.h, 0xdff2ff);
    g.shakeCam(1.4);
    g.audio.roar();
    g.hud.banner('BÜYÜK YÜRÜYÜŞ', 'Koruyucu Dev ve Muazzam Dev’ler yürüyor — kaburgalarının arasından içine gir ya da toplara geç');
    g.hud.toast('Göğüs kafesinin içinde bir kemik güverte var: nöbetçileri kes, ortadaki Buz Yürek’e vur');
  }

  /** Göğüs tablasına yeni bir nöbetçi dalgası çıkarır. */
  private spawnGuards() {
    const L = this.leader?.long;
    if (!L) return;
    this.waves += 1;
    this.guardT = M.guardDelay;
    for (let i = 0; i < M.guards; i++) {
      const [x, z] = GUARD_SPOTS[i % GUARD_SPOTS.length];
      L.toWorld(v.set(x, 0, z), v);
      const gi = new Giant(MARCH_GUARD, v.x, v.z, this.game);
      gi.deck = L;
      gi.pos.y = L.floorY();
      this.enlist(gi);
      gi.home = null; // güverteyle birlikte yer değiştirir: bağlı olduğu bir yer yoktur
      this.guards.push(gi);
    }
  }

  /** Kemik gövde yürürken güvertesindekileri de taşır: nöbetçiler ve göğüs tablasında duran oyuncu onunla birlikte döner, ilerler. */
  private carry(dt: number) {
    const l = this.leader;
    const L = l?.long;
    if (!l || !L) return;
    const p = this.game.player;
    L.rig.updateWorldMatrix(true, false);
    const step = shift.copy(L.rig.matrixWorld).multiply(this.prev.invert());
    this.prev.copy(L.rig.matrixWorld);
    for (const gi of this.guards) {
      if (!gi.deck || gi.gone) continue;
      gi.pos.applyMatrix4(step);
      gi.yaw += l.yaw - this.lastYaw;
    }
    const floor = L.floorAt(p.pos.x, p.pos.z);
    if (floor !== null && p.onGround && Math.abs(p.pos.y - floor) < 3 && !p.dead) p.pos.applyMatrix4(step);
    this.lastYaw = l.yaw;
    if (dt > 0) this.pace += (Math.hypot(l.pos.x - this.lastPos.x, l.pos.z - this.lastPos.z) / dt - this.pace) * Math.min(1, dt * 2);
    this.lastPos.copy(l.pos);
    // İçeri ilk giriş.
    const now = L.contains(p.pos);
    if (now && !this.inside) {
      this.game.hud.banner('KEMİK KAFES', 'Koruyucu Dev’in içindesin — nöbetçileri kes, ortada asılı Buz Yürek’e kılıçla vur');
      this.inside = true;
    }
    this.guards = this.guards.filter((gi) => !gi.gone);
    if (this.waves < M.guardWaves && !this.guards.some((gi) => gi.alive)) {
      this.guardT -= dt;
      if (this.guardT <= 0) {
        this.spawnGuards();
        this.game.hud.toast('Kemik güvertede yeni nöbetçiler belirdi');
      }
    }
  }

  /** Yürüyen devlerin koldaki yerini Koruyucu Dev'in yürüyüşüne göre günceller. */
  private setSlots() {
    const l = this.leader;
    if (!l) return;
    const c = Math.cos(l.yaw);
    const s = Math.sin(l.yaw);
    this.walkers.forEach((w, i) => {
      const [x, z] = WALKER_SLOTS[i];
      w.slot = { x: l.pos.x + x * c + z * s, z: l.pos.z - x * s + z * c, yaw: l.yaw, speed: Math.max(4, this.pace) };
    });
  }

  /**
   * Koruyucu Dev'in canı yarıya indi: kemik gövde baştan kuyruğa dağılıp sise karışır, aynı anda göğsünün olduğu yerde
   * ayakta duran, uzun saçlı bir Muazzam Dev belirir. Yavaş yürür ama çok sert vurur; tekmesi surları yıkar.
   */
  private morph(old: Giant) {
    const g = this.game;
    const x = old.pos.x;
    const z = old.pos.z;
    const hp = old.hp;
    // Eski gövde aynı karede kalkar; nöbetçiler ve üstündekiler boşluğa düşer.
    old.boneDust(g, 46, 2.2);
    g.world.deck = null;
    for (const gi of this.guards) gi.leaveDeck();
    this.remove(old);
    const K = BOSSES.kemik;
    const Y = BOSSES.yikici;
    const gi = new Giant({ ...Y, name: 'Koruyucu Dev', minH: M.morphH, maxH: M.morphH, hair: { color: 0xdfe8ee, style: 'mane' }, hpBase: hp / CFG.giantPower.hp, hpPerM: 0, speed: Y.speed * M.morphSpeed, dmg: Y.dmg * M.morphDmg, aggro: K.aggro, napeCuts: 4, colossal: K.colossal, xp: K.xp }, x, z, g);
    gi.yaw = old.yaw;
    this.enlist(gi);
    this.leader = gi;
    this.morphed = true;
    g.strikeAt(x, gi.pos.y, z, gi.h, 0xfff0d0);
    for (let k = 0; k < 6; k++) {
      v.set(x + (Math.random() - 0.5) * 60, gi.pos.y + 10 + k * 9, z + (Math.random() - 0.5) * 60);
      g.smoke.burst(v, 26, 20, 5, 0xf0e8dc, 14, 4, 14, 2.4);
    }
    g.rings.spawn(x, gi.pos.y, z, 140, 0xfff0d0, 1.2);
    g.player.invuln = Math.max(g.player.invuln, 3); // içinden düşen oyuncuya toparlanma payı
    g.shakeCam(1.6);
    g.audio.explosion(x, z);
    g.audio.roar();
    g.hud.flash('#fff4e0', 0.8, 0.9);
    g.hud.banner('KORUYUCU DEV MUAZZAM FORMDA', 'Kemikler dağıldı, içinden ak saçlı bir Muazzam Dev çıktı; çok sert vuruyor, surları yıkabilir — ensesine dört temiz kesik gerek');
  }

  private enlist(gi: Giant) {
    const g = this.game;
    const p = g.player.pos;
    gi.persistent = true;
    gi.tag = 'march';
    gi.home = new THREE.Vector3(gi.pos.x, 0, gi.pos.z);
    gi.yaw = Math.atan2(p.x - gi.pos.x, p.z - gi.pos.z);
    g.giants.push(gi);
  }

  /** Devi oyundan bütünüyle kaldırır: listede tek kaydı bile kalmaz, saplı kancalar da çözülür. */
  private remove(gi: Giant) {
    const L = this.game.giants;
    for (let i = L.length - 1; i >= 0; i--) if (L[i] === gi) L.splice(i, 1);
    gi.gone = true;
    gi.dispose(this.game.scene);
  }

  private clearGiants() {
    const g = this.game;
    g.world.deck = null;
    // Ölenler eriyip kemik bırakır; hâlâ ayakta olanlar sahneden kalkar.
    for (const gi of [this.leader, ...this.walkers, ...this.guards]) if (gi?.alive && g.giants.includes(gi)) this.remove(gi);
    this.leader = null;
    this.walkers.length = 0;
    this.guards.length = 0;
  }

  private finish(end: MarchEnd) {
    const g = this.game;
    const p = g.player.pos;
    this.active = false;
    this.result = end;
    this.resultT = 12;
    this.cooldown = M.cooldown;
    if (end === 'won') {
      // Koruyucu Dev düşünce ardındaki devler de yıkılır.
      g.world.deck = null;
      for (const w of this.guards) w.leaveDeck();
      for (const w of [...this.walkers, ...this.guards]) if (w.alive) w.titanHit(1e7, g, true, p, true, { other: true });
      g.grantCoins(M.reward.coins);
      g.grantXp(M.reward.xp);
      g.meter.value = g.meter.max;
      g.audio.kill(true);
      g.hud.banner('YÜRÜYÜŞ DURDU', `Koruyucu Dev düştü, ardındakiler yıkıldı · +${M.reward.coins} puan · +${M.reward.xp} XP`);
      this.leader = null;
      this.walkers.length = 0;
      this.guards.length = 0;
    } else if (end === 'survived') {
      g.grantCoins(M.survive.coins);
      g.grantXp(M.survive.xp);
      g.hud.banner('YÜRÜYÜŞ GEÇTİ', `Sağ kaldın; devler ufukta kayboldu · +${M.survive.coins} puan · +${M.survive.xp} XP`);
      this.clearGiants();
    } else {
      g.hud.banner('YÜRÜYÜŞ SENİ EZDİ', 'Devler yoluna devam etti — Buz Âlemi yeniden açıldığında tekrar dene');
      this.clearGiants();
    }
  }

  /** Baskın panelinde gösterilecek durum (yürüyüş sürerken ve bittikten kısa bir süre sonra). */
  raidView() {
    if (!this.active && !(this.result && this.resultT > 0)) return null;
    const l = this.leader;
    const alive = this.walkers.filter((w) => w.alive).length;
    const line = this.active
      ? l?.state === 'downed'
        ? 'Koruyucu Dev yerde — ensesine vur!'
        : this.inside && !this.morphed
          ? `Kalan ${clock(this.timeLeft)} · Buz Yürek’e vur · ${this.guards.filter((w) => w.alive).length} nöbetçi`
          : `Kalan ${clock(this.timeLeft)} · ${alive} yürüyen dev`
      : this.result === 'won'
        ? 'Yürüyüş durdu'
        : this.result === 'survived'
          ? 'Sağ kaldın'
          : 'Ezildin';
    return { name: 'Büyük Yürüyüş', place: 'KORUYUCU', line, integrity: l && l.alive ? Math.max(0, l.hp / l.maxHp) : 0, over: !this.active, won: this.result === 'won' || this.result === 'survived' };
  }

  /** Haritada ve ışık sütununda gösterilecek hedef: Koruyucu Dev. */
  get target(): [number, number] | null {
    return this.active && this.leader?.alive ? [this.leader.pos.x, this.leader.pos.z] : null;
  }

  update(dt: number) {
    const g = this.game;
    const p = g.player;
    if (this.cooldown > 0 && !this.inRealm && !this.active) this.cooldown -= dt;
    if (this.resultT > 0) this.resultT -= dt;
    if (this.inRealm) {
      this.t += dt;
      // Oyuncu ovanın dışına çıkamaz.
      const dx = p.pos.x - this.center.x;
      const dz = p.pos.z - this.center.z;
      const d = Math.hypot(dx, dz);
      if (d > REALM_R) {
        p.pos.x = this.center.x + (dx / d) * REALM_R;
        p.pos.z = this.center.z + (dz / d) * REALM_R;
      }
      p.invuln = Math.max(p.invuln, 0.5);
      this.auroras.forEach((m, i) => ((m.material as THREE.MeshBasicMaterial).opacity = 0.16 + 0.1 * Math.sin(this.t * 0.5 + i * 2)));
      if (this.guide) this.guide.root.rotation.y = Math.atan2(p.pos.x - this.guidePos.x, p.pos.z - this.guidePos.z);
      // Hafif kar: oyuncunun çevresinde ağır ağır süzülen taneler.
      this.snowT -= dt;
      if (this.snowT <= 0) {
        this.snowT = 0.03;
        const a = Math.random() * Math.PI * 2;
        const r = 4 + Math.random() * 40;
        g.particles.emit(p.pos.x + Math.sin(a) * r, p.pos.y + 6 + Math.random() * 16, p.pos.z + Math.cos(a) * r, 1.5, -3 - Math.random() * 2, 0.5, 4, 0xffffff, 0, 1.2, 0, KIND.glow);
      }
      return;
    }
    if (!this.active) return;
    this.timeLeft -= dt;
    // Devler oyuncunun peşini bırakmaz.
    this.alertT -= dt;
    if (this.alertT <= 0) {
      this.alertT = 2;
      for (const gi of [this.leader, ...this.walkers, ...this.guards]) if (gi?.alive) gi.alert();
    }
    this.carry(dt);
    this.setSlots();
    const l = this.leader;
    if (l?.alive && !this.morphed && l.hp <= l.maxHp * M.morphAt) this.morph(l);
    const end = marchOutcome(this.leader?.alive ?? false, this.timeLeft, p.dead);
    if (end) this.finish(end);
  }
}
