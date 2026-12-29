import * as THREE from 'three';
import { rockMaterial } from '../core/masonry';
import type { Game } from '../game';
import type { Giant, TitanHitOpts } from '../enemies/giant';
import type { Player } from './player';
import type { Tether } from '../world/crystals';
import { angDiff, lerp } from '../core/rng';
import { CFG } from '../data/config';
import { FORMS, TITAN_IDS, type Ability, type FormId, type TitanDef, type TitanId, TITANS } from '../data/titans';
import { applyGait, autoBend, buildHumanoid, setLean, setMood, setTwist, setWings, settleHips, type Humanoid } from '../enemies/humanoid';
import { buildHaulerGear, recoilGun, type HaulerGear } from './haulerGear';
import type { Tree } from '../world/forest';
import { animateCollapse, newCollapse, resetPose, type Collapse } from '../enemies/collapse';
import { skinFor } from '../data/titanSkins';
import { RARITY, rareFor, claimRare, type RareSkin } from '../data/rareSkins';
import { FORM_TRAITS, rollSize, scaleDef } from '../data/formTraits';
import { carriedOf, fuseArmor, fuseHit, lentPowers, lentTraits, nextSet, powerSets } from '../systems/fusion';
import { addMastery, hasPower, MASTERY_GAIN, masteryLevel, masteryMult, NODE_EFFECT, upgradeAbility } from '../systems/mastery';
import { canLeapTo, leapHeight, leapPlan, NAPE_LEAP, napeHits } from '../systems/napeLeap';
import { WALL_HIT, WALL_TOTAL, wallPose, type WallPose } from '../systems/wallScene';
import { armDrop, standGap, wallCrumbs, wallFront, type WallFront } from '../world/wallFront';
import { wallPush } from '../world/layout';
import { storeSave } from '../core/save';
import { holeRadius } from '../systems/bricks';
import { gaitPose, landCrouch, noise1, runAmount, stepIndex, strideLength, type GaitPose } from '../systems/gait';

const v = new THREE.Vector3();
const look = new THREE.Vector3();
const LOG_UP = new THREE.Vector3(0, 1, 0);
const BOULDER_G = 40;
/** Dönüşüm: gövde buharın içinden RISE saniyede yükselir, ardından ROAR saniye kükrer. */
export const EMERGE = { rise: 1, roar: 0.9 };
const mouthOff = new THREE.Vector3(0, 0.042, 0.085);

interface Body {
  model: Humanoid;
  armBase: THREE.Color;
  /** Taşıyıcı Dev'in sırt yükü (yalnızca o formda). */
  gear?: HaulerGear;
}

/**
 * Oyuncunun dev formları. Hangi formda olunduğu `def` ile belirlenir;
 * yumruk, iki güç (Q/E) ve sıçrayıp ezme, formun verisindeki sayılarla çalışır.
 */
export class TitanForm {
  def: TitanDef = FORMS.ofke;
  punchT = -1;
  /** Q, E ve X (özel güç) güçlerinin bekleme süreleri. */
  qCd = 0;
  eCd = 0;
  xCd = 0;
  /** Q, E ve X'i veren dev: kendisi ya da çarkta gücü aktarılmış bir dev (Tab ile değişir). */
  setId: FormId = 'ofke';
  /** Seçili olmayan takımların bekleme süreleri. */
  private readonly bank = new Map<FormId, { q: number; e: number; x: number }>();
  /** Bu dönüşümde şansla çıkan (ya da giyili) özel görünüş ve gövdenin boy çarpanı. */
  rare: RareSkin | null = null;
  sizeK = 1;
  /** Nişanlı ense atlayışı: sürüyorsa yolu; bekleme süresi ve kırmızı imlecin gösterdiği hedef. */
  leap: { t: number; dur: number; rise: number; from: THREE.Vector3; to: THREE.Vector3; gi: Giant | null } | null = null;
  leapCd = 0;
  aimed: { gi: Giant | null; at: THREE.Vector3 } | null = null;
  private readonly aimAt = new THREE.Vector3();
  private readonly cursor: THREE.Group;
  private cursorMat: THREE.MeshBasicMaterial;
  /** Kanatlı form: çırpış evresi ve şu an yükselip yükselmediği. */
  private wingT = 0;
  flapping = false;
  /** Sur kırma sahnesi: `t` < 0 iken sura yürür; sonra bastırır, gerilir, tekmeler. */
  wall: { t: number; front: WallFront; hit: boolean; crumbT: number } | null = null;
  /** Güçlendirme (taş yumruk) kalan süresi. */
  buffT = 0;
  /** Atılım sürüyorsa kalan süre; oyuncu bu sırada ileri savrulur. */
  rushT = 0;
  rushSpeed = 0;
  jumped = false;
  /** Buhar (R): kalan süre ve bekleme süresi. */
  steamT = 0;
  steamCd = 0;
  private steamTick = 0;
  /** Isırık: süren animasyonun zamanı (yoksa -1) ve bekleme süresi. */
  biteT = -1;
  biteCd = 0;
  private biteDone = false;
  private biteVictim: Giant | null = null;
  private ventT = 0;
  /** Dönüşümden bu yana geçen süre; yükseliş ve kükreyiş bitince -1. */
  emergeT = -1;
  /** Ağızdan çıkan dumanın zamanlayıcısı ve soluk döngüsü. */
  private smokeT = 0;
  private breathT = 0;
  private exhaling = false;
  private buffMult = 1;
  private rush: Extract<Ability, { kind: 'rush' }> | null = null;
  private readonly rushHit = new Set<Giant>();
  private slamCd = 0;
  private punchDone = false;
  private punchArm = 1;
  /** Bu yumruğun süresi, hasar çarpanı, sersemletmesi ve seri bitirici olup olmadığı. */
  private punchDur = 0.5;
  private punchMult = 1;
  /** Kristal Dev: dönüşülen yerde kalan koza ve kablosu; güçlenince eldeki kristal çekiç. */
  private tether: Tether | null = null;
  private tetherWarnT = 0;
  private hammerMesh: THREE.Object3D | null = null;
  /** Dev yıkıcı: ayak izine kalan yol. */
  /** Kükreyiş: kalan süre ve efekt zamanlayıcısı (önce nefes alır, sonra kükrer). */
  roarT = 0;
  private roarFxT = 0;
  /** Çıldırma modu açık mı (bar yarıya inince; dönüşüm bitene dek sürer). */
  berserk = false;
  private rageSteamT = 0;
  /** Çıldırırken boyanan malzemeler ve özgün renkleri. */
  private readonly rageMats: { m: THREE.Material & { color?: THREE.Color; emissive?: THREE.Color }; color: number; emissive: number }[] = [];
  /** Ağızda taşınan dev, taşıma süresi ve sıradaki çiğneyişe kalan süre. */
  carried: Giant | null = null;
  private carryT = 0;
  private chompT = 0;
  /** Hücum Ruhu: art arda isabetlerle biriken yük ve sönmesine kalan süre. */
  heat = 0;
  private heatT = 0;
  /** Tekme ya da ısırık gardda (ya da karşı saldırı penceresinde) mı başladı. */
  private kickGuard = false;
  private biteGuard = false;
  private punchStun = 0;
  private finisher = false;
  /** Gard (G basılıyken): kollar yüzün önünde, önden gelen darbelerin çoğu engellenir. */
  guarding = false;
  /** Gardda art arda atılan yumrukların sırası; seriyi sürdürmek için kalan süre. */
  combo = 0;
  private comboT = 0;
  /** Bir darbe engellendikten sonraki karşı saldırı penceresi. */
  counterT = 0;
  /** Tekme (V): süren animasyonun zamanı (yoksa -1), süresi ve bekleme süresi. */
  kickT = -1;
  kickCd = 0;
  private kickDur = 0.7;
  private kickDone = false;
  /** Taşıyıcı Dev: kalan mermi, fıçıdaki kütük sayısı, fıçı takılı mı, tüfeğin geri tepmesi. */
  ammo = 0;
  wood = 0;
  barrelOn = false;
  private recoilT = 0;
  private phase = 0;
  /** İnsansı duruş: havadaydı mı, inişten beri geçen süre (yoksa -1), dönüşe yatış ve önceki yön, dururken geçen süre. */
  private wasAir = false;
  private landT = -1;
  private leanZ = 0;
  private gaze = 0;
  private stepNo = 0;
  private prevYaw = 0;
  private idleT = 0;
  private warnT = 0;
  /** Kurulmuş gövdeler: form ve giydiği kostüme göre saklanır. */
  private readonly bodies = new Map<string, Body>();
  private readonly armStone = new THREE.Color(0xb9d3e6);
  /** Terk edilen dev gövdesi: oyuncu çıktıktan sonra yıkılır ve buharlaşır. */
  private husk: { body: Body; t: number; fall: Collapse; height: number; boned: boolean } | null = null;
  /** Uçmakta olan mermi: kaya ya da (Trol Dev'de) kökünden sökülmüş ağaç. */
  private boulder: THREE.Object3D;
  private readonly rock: THREE.Mesh;
  private log: THREE.Object3D | null = null;
  private readonly boulderVel = new THREE.Vector3();
  private boulderAb: Extract<Ability, { kind: 'throw' }> | null = null;

  /** Canavar Dev şu an sura tırmanıyor mu. */
  climbing = false;

  constructor(private readonly game: Game) {
    const geo = new THREE.DodecahedronGeometry(2.4, 0);
    this.rock = this.boulder = new THREE.Mesh(geo, rockMaterial({ color: 0xa09a8c }, 0.5, 0));
    this.rock.castShadow = true;
    this.rock.visible = false;
    game.scene.add(this.rock);
    // Atlayış imleci: kırmızı halka, içinde nokta, dört yanında çentik.
    this.cursorMat = new THREE.MeshBasicMaterial({ color: 0xff2a1e, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.cursor = new THREE.Group();
    const part = (geo: THREE.BufferGeometry, x = 0, y = 0) => {
      const m = new THREE.Mesh(geo, this.cursorMat);
      m.position.set(x, y, 0);
      m.renderOrder = 30;
      m.raycast = () => {};
      this.cursor.add(m);
    };
    part(new THREE.RingGeometry(0.82, 1, 40));
    part(new THREE.CircleGeometry(0.13, 16));
    for (const [x, y] of [[1.12, 0], [-1.12, 0], [0, 1.12], [0, -1.12]]) part(new THREE.PlaneGeometry(x ? 0.42 : 0.1, x ? 0.1 : 0.42), x, y);
    this.cursor.visible = false;
    game.scene.add(this.cursor);
  }

  /** Formun modeli ilk dönüşümde kurulur, sonra saklanır. */
  private ensureBody(id: FormId) {
    // Şansla çıkan özel görünüş, satın alınmış kostümün yerine geçer.
    const skin = this.rare?.form === id ? this.rare : skinFor(this.game.save, id);
    const key = `${id}:${skin?.id ?? ''}`;
    let b = this.bodies.get(key);
    if (!b) {
      const d = FORMS[id];
      // Kostüm yalnızca görünüşü değiştirir: formun renklerinin ve gövde seçeneklerinin üstüne yazar.
      const model = buildHumanoid(d.height, { ...d.palette, ...skin?.palette }, { ...d.opts, ...skin?.opts });
      model.root.visible = false;
      this.game.scene.add(model.root);
      b = { model, armBase: model.armMat.color.clone() };
      if (d.hauler) {
        b.gear = buildHaulerGear(d.hauler.wood);
        model.torso.add(b.gear.root);
      }
      this.bodies.set(key, b);
    }
    return b;
  }

  get body() {
    return this.ensureBody(this.def.id).model;
  }

  /** Güçlendirme açık mı (yumruklar zırh kırar). */
  get stone() {
    return this.buffT > 0;
  }

  enter(id: FormId) {
    if (this.husk) this.clearHusk(); // eski gövde hâlâ yerdeyse kaldır
    const save = this.game.save;
    this.rare = rareFor(save, id, Math.random());
    this.sizeK = rollSize(FORM_TRAITS[id].size, Math.random(), Math.random()) * (this.rare?.size ?? 1);
    this.setId = id;
    this.bank.clear();
    this.def = this.tuned(id);
    this.xCd = 0;
    this.leap = null;
    this.leapCd = 0;
    this.wall = null;
    this.ensureBody(id).model.root.visible = true;
    this.punchT = -1;
    this.qCd = 0;
    this.eCd = 0;
    this.buffT = 0;
    this.rushT = 0;
    this.slamCd = 0;
    this.biteT = -1;
    this.biteCd = 0;
    this.steamT = 0;
    this.steamCd = 0;
    this.guarding = false;
    this.combo = 0;
    this.comboT = 0;
    this.counterT = 0;
    this.heat = 0;
    this.heatT = 0;
    this.setBerserk(false);
    this.roarT = 0;
    this.dropCrystal();
    if (this.def.crystal) {
      const pp = this.game.player.pos;
      this.tether = this.game.crystals.makeTether(pp.x, pp.z, this.def.crystal.tether);
    }
    this.kickT = -1;
    this.kickCd = 0;
    this.jumped = false;
    this.emergeT = 0;
    this.breathT = 0;
    this.setStone(false);
    this.ammo = this.def.hauler?.ammo ?? 0;
    this.wood = 0;
    this.barrelOn = false;
    this.recoilT = 0;
    const gear = this.ensureBody(id).gear;
    if (gear) {
      gear.root.visible = true;
      gear.barrel.visible = false;
      for (const l of gear.logs) l.visible = false;
      recoilGun(gear, 0);
    }
  }

  /** Formun bu dönüşümdeki hâli: boyu, açılmış güçleri ve ustalıkları işlenmiş sayılar. */
  private tuned(id: FormId): TitanDef {
    const s = this.game.save;
    const has = (n: Parameters<typeof hasPower>[2]) => hasPower(s, id, n);
    const d = scaleDef(FORMS[id], this.sizeK);
    const hard = (has('vur') ? NODE_EFFECT.vur : 1) * fuseHit(s.fused, id);
    // Güçler seçili takımdan gelir; ustalıkları da o devin kendi açılmış ustalıklarıdır.
    const src = this.setId;
    const set = src === id ? d : lentPowers(src);
    const lent = (n: Parameters<typeof hasPower>[2]) => hasPower(s, src, n);
    return {
      ...d,
      ...(src === id ? {} : lentTraits(d, src)),
      q: lent('q') ? upgradeAbility(set.q) : set.q,
      e: lent('e') ? upgradeAbility(set.e) : set.e,
      x: lent('ozel') ? FORM_TRAITS[src].special : undefined,
      armor: fuseArmor(s.fused, id) * (has('deri') ? NODE_EFFECT.deri : 1),
      drain: d.drain * (has('soluk') ? NODE_EFFECT.soluk : 1),
      punch: { ...d.punch, dmg: d.punch.dmg * hard },
      slam: { ...d.slam, dmg: d.slam.dmg * hard },
    };
  }

  /** Dev Güçleri sayfasında bir güç açılınca, dönüşmüş form da hemen güçlenir. */
  refreshPowers() {
    this.def = this.tuned(this.def.id);
  }

  /** Dönüşülen devin elindeki güç takımları (ilki kendisininki). */
  get sets() {
    return powerSets(this.game.save.fused, this.def.id);
  }

  /** Güç takımını değiştirir: verilmezse sıradakine geçer. Her takımın bekleme süresi ayrı işler. */
  switchSet(to?: FormId) {
    const g = this.game;
    const s = g.save.fused;
    if (carriedOf(s, this.def.id).length === 0) {
      g.hud.toast('Aktarılmış güç yok — insan formunda Tab ile çarkı aç, bir devi bu devin üstüne sürükle');
      return;
    }
    const next = to ?? nextSet(s, this.def.id, this.setId);
    if (next === this.setId || !this.sets.includes(next) || this.rushT > 0 || this.leap || this.carried) return;
    this.bank.set(this.setId, { q: this.qCd, e: this.eCd, x: this.xCd });
    const b = this.bank.get(next);
    this.qCd = b?.q ?? 0;
    this.eCd = b?.e ?? 0;
    this.xCd = b?.x ?? 0;
    this.setId = next;
    this.def = this.tuned(this.def.id);
    const f = FORMS[next];
    const p = g.player;
    const H = this.def.height;
    this.ring(p, H * 0.9, H * 0.5, f.color);
    this.ring(p, H * 0.5, 1, 0xffffff);
    v.set(p.pos.x, p.pos.y + H * 0.55, p.pos.z);
    g.particles.burst(v, 46, 16, 0.9, f.color, H * 0.3, 5);
    g.audio.crystal();
    g.hud.callout(next === this.def.id ? 'KENDİ GÜCÜ' : `${f.name.toLocaleUpperCase('tr')} GÜCÜ`);
  }

  /** Güç takımının rengi: halkalar ve ışınlar gücü veren devin rengiyle parlar. */
  private get hue() {
    return FORMS[this.setId].color;
  }

  /** Üstündeki özel görünüş henüz alınmamış mı (L ile alınır). */
  get claimable() {
    return this.rare !== null && !this.game.save.rareOwned.includes(this.rare.id);
  }

  /** L: üstündeki özel görünüşü kalıcı olarak alır. */
  claim() {
    const r = this.rare;
    const g = this.game;
    if (!r || !claimRare(g.save, r.id)) return false;
    storeSave(g.save);
    g.audio.pickup();
    g.hud.flash(RARITY[r.rarity].color, 0.3, 0.5);
    g.hud.banner(`${r.name.toLocaleUpperCase('tr')} SENİN`, `${RARITY[r.rarity].name} görünüş kaydedildi — L ile Dev Güçleri sayfasından giy, hep bu görünüşle dönüş`);
    return true;
  }

  /** Ustalık: ısırdıkça ve güç kullandıkça formun puanı artar; seviye atlayınca darbeler sertleşir. */
  gain(kind: keyof typeof MASTERY_GAIN) {
    const g = this.game;
    const up = addMastery(g.save, this.def.id, MASTERY_GAIN[kind]);
    if (up <= 0) return;
    const lv = masteryLevel(g.save.mastery[this.def.id] ?? 0);
    g.hud.callout(`USTALIK ${lv}`);
    g.hud.toast(`${this.def.name} ustalığı ${lv} — darbeler +%${Math.round((masteryMult(g.save.mastery[this.def.id] ?? 0) - 1) * 100)}, 1 güç puanı kazandın (L)`);
    g.audio.pickup();
    storeSave(g.save);
  }

  /** Dönüşüm sürüyor mu (gövde yükselir ve kükrer; bu sırada hareket ve güç yok). */
  get emerging() {
    return this.emergeT >= 0;
  }

  /** Yükselişin 0..1 boyutu: hızlı büyür, sona doğru hafifçe taşıp yerine oturur. */
  private emergeScale() {
    const t = Math.min(1, this.emergeT / EMERGE.rise);
    const c = 1.9;
    const back = 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
    return 0.06 + 0.94 * back;
  }

  /** Ağzın dünyadaki konumu (v'ye yazar). */
  private mouth() {
    return this.body.head.localToWorld(v.copy(mouthOff));
  }

  /** Ağızdan duman: ileri ve yukarı savrulup yayılan gri buhar. */
  private puff(p: Player, n: number, speed: number, size: number) {
    const d = this.def;
    const m = this.mouth();
    const fx = Math.sin(p.faceYaw);
    const fz = Math.cos(p.faceYaw);
    for (let i = 0; i < n; i++) {
      const sp = speed * (0.6 + Math.random() * 0.6);
      const spread = speed * 0.25;
      this.game.smoke.emit(
        m.x + (Math.random() - 0.5) * d.height * 0.02,
        m.y,
        m.z + (Math.random() - 0.5) * d.height * 0.02,
        fx * sp + (Math.random() - 0.5) * spread,
        sp * 0.25 + Math.random() * spread * 0.5,
        fz * sp + (Math.random() - 0.5) * spread,
        1.4 + Math.random() * 1.2,
        Math.random() < 0.4 ? 0xd2d0cc : 0xa9a6a1,
        2 + d.height * 0.08,
        size * (0.7 + Math.random() * 0.6),
        2.4,
      );
    }
  }

  /** Dönüşüm sahnesi: buhar sütunu, gövdeden çatırdayan kıvılcımlar, sonra ağızdan fışkıran duman. */
  private updateEmerge(dt: number, p: Player) {
    const g = this.game;
    const d = this.def;
    const before = this.emergeT;
    this.emergeT += dt;
    const t = this.emergeT;
    const s = this.emergeScale();
    if (t < EMERGE.rise * 0.85) {
      // Gövdeyi saran buhar: dışa doğru açılır ki dev içinden görünsün.
      const n = Math.random() < 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = d.radius * (1.1 + Math.random() * 0.9);
        g.particles.emit(p.pos.x + Math.sin(a) * r, p.pos.y + Math.random() * d.height * s * 0.7, p.pos.z + Math.cos(a) * r, Math.sin(a) * (4 + d.height * 0.3), 3 + Math.random() * d.height * 0.4, Math.cos(a) * (4 + d.height * 0.3), 0.9 + Math.random() * 0.6, 0x6e6e6e, 4 + d.height * 0.15, 1 + d.height * 0.07, 1.6);
      }
      // Formun renginde çatırdayan kıvılcımlar.
      if (Math.random() < 0.35) {
        v.set(p.pos.x + (Math.random() - 0.5) * d.radius * 2, p.pos.y + Math.random() * d.height * s, p.pos.z + (Math.random() - 0.5) * d.radius * 2);
        g.particles.burst(v, 6, 14, 0.35, Math.random() < 0.5 ? 0xffffff : d.color, 1, 0, 0.6, -0.5);
      }
    }
    if (before < EMERGE.rise && t >= EMERGE.rise) {
      // Kükreyiş başlar: yer sarsılır, çevrede toz halkası, ağızdan büyük bir duman bulutu.
      g.shakeCam(1.4);
      g.rings.spawn(p.pos.x, p.pos.y, p.pos.z, d.height * 2.4 + 20, 0xd8cdb4, 0.8);
      g.hud.flash('#ffffff', 0.25, 0.35);
      this.puff(p, 24, 8 + d.height * 0.9, 1.2 + d.height * 0.1);
    }
    if (t >= EMERGE.rise && t < EMERGE.rise + EMERGE.roar) {
      this.puff(p, 2, 6 + d.height * 0.8, 1 + d.height * 0.08);
      if (Math.random() < 0.3) g.shakeCam(0.25);
    }
    if (t >= EMERGE.rise + EMERGE.roar) {
      this.emergeT = -1;
      this.smokeT = 0.2;
    }
  }

  /** Dönüştükten sonra ağızdan sürekli duman sızar; her soluk verişte bir bulut çıkar. */
  private updateSmoke(dt: number, p: Player, resting: boolean) {
    const d = this.def;
    // Dinlenirken solunum yavaş ve derin, hareket ederken hızlı ve kısa.
    this.breathT += dt * (resting ? 1.6 : 2.6);
    const exhale = Math.sin(this.breathT) > 0.35;
    if (exhale && !this.exhaling) {
      this.puff(p, 6, 3 + d.height * 0.3, 0.5 + d.height * 0.038);
      if (resting) this.game.audio.exhale(Math.min(1.4, d.height / 14));
    }
    this.exhaling = exhale;
    this.smokeT -= dt;
    if (this.smokeT > 0) return;
    this.smokeT = exhale ? 0.09 : 0.3; // ince: yüz ifadesi dumanın ardında kaybolmaz
    this.puff(p, 1, exhale ? 2.5 + d.height * 0.22 : 1 + d.height * 0.08, 0.32 + d.height * 0.026);
  }

  /** Formdan çıkış: gövde olduğu yerde kalır ve ölen bir dev gibi yıkılır. */
  exit() {
    // Taşıyıcı: fıçıdaki odun teslim edilir, sırt yükü gövdeyle birlikte kalmaz.
    const gear = this.ensureBody(this.def.id).gear;
    if (gear) gear.root.visible = false;
    if (this.def.hauler && this.wood > 0) {
      const coins = this.wood * this.def.hauler.coin;
      this.game.grantCoins(coins);
      this.game.hud.toast(`Odun teslim edildi: ${this.wood} kütük  +${coins} av puanı`);
      this.wood = 0;
    }
    this.setBerserk(false);
    this.dropCrystal();
    if (this.carried) {
      this.carried.fling(this.game, this.game.player.faceYaw, 6);
      this.carried = null;
    }
    this.setStone(false);
    this.rushT = 0;
    this.guarding = false;
    this.kickT = -1;
    this.leap = null;
    this.wall = null;
    this.aimed = null;
    this.cursor.visible = false;
    this.emergeT = -1;
    const body = this.ensureBody(this.def.id);
    body.model.root.scale.setScalar(this.def.height);
    for (const b of this.bodies.values()) b.model.root.visible = b === body;
    for (const m of body.model.mats) m.transparent = true;
    this.husk = { body, t: 0, fall: newCollapse(1), height: this.def.height, boned: false };
  }

  private clearHusk() {
    const h = this.husk;
    if (!h) return;
    h.body.model.root.visible = false;
    for (const m of h.body.model.mats) {
      m.opacity = 1;
      m.transparent = false;
    }
    resetPose(h.body.model);
    this.husk = null;
  }

  /** Boş gövdenin yıkılışı; her karede çağrılır. */
  tickHusk(dt: number) {
    const h = this.husk;
    if (!h) return;
    const g = this.game;
    h.t += dt;
    const m = h.body.model;
    const r = animateCollapse(m, h.t, dt, h.height, h.fall);
    const pos = m.root.position;
    const yaw = m.root.rotation.y;
    if (r.kneeHit || r.impactHit) {
      const force = r.impactHit ? 1 : 0.4;
      g.audio.stomp((h.height / 16) * force);
      g.shakeCam(Math.min(1.3, h.height / 12) * force);
      g.rings.spawn(pos.x + Math.sin(yaw) * h.height * (r.impactHit ? 0.45 : 0.1), pos.y, pos.z + Math.cos(yaw) * h.height * (r.impactHit ? 0.45 : 0.1), (h.height * 0.7 + 4) * (0.5 + force * 0.5), 0xd8cdb4, 0.7);
      for (let i = 0; i < 40 * force; i++) {
        const along = Math.random() * h.height * (r.impactHit ? 0.95 : 0.2);
        const side = Math.random() < 0.5 ? -1 : 1;
        const sp = 6 + Math.random() * (6 + h.height * 0.6);
        g.particles.emit(pos.x + Math.sin(yaw) * along, pos.y + 0.6, pos.z + Math.cos(yaw) * along, Math.cos(yaw) * side * sp, 2 + Math.random() * 3, -Math.sin(yaw) * side * sp, 1.3, 0xa39a86);
      }
    }
    // Buhar: önce enseden, yere serilince tüm gövdeden.
    const along = r.since > 0 ? Math.random() * h.height * 0.9 : 0;
    const y = r.since > 0 ? pos.y + h.height * 0.08 : m.nape.getWorldPosition(v).y;
    g.particles.emit(pos.x + Math.sin(yaw) * along + (Math.random() - 0.5) * 3, y, pos.z + Math.cos(yaw) * along + (Math.random() - 0.5) * 3, 0, 3 + h.height * 0.12, 0, 2, 0xd0d0d0, 8);
    // Boş gövde de devler gibi yavaşça buhara dönüşüp erir; geriye iskeleti kalır.
    const DS = CFG.dissolve;
    if (r.since > DS.start) {
      if (!h.boned) {
        h.boned = true;
        g.remains.spawn(pos.x, pos.z, yaw, h.height, 1);
      }
      const u = Math.min(1, (r.since - DS.start) / DS.time);
      for (const mat of m.mats) mat.opacity = 1 - u * u;
      if (u < 1 && Math.random() < dt * 16) {
        const a2 = Math.random() * h.height * 0.92;
        v.set(pos.x + Math.sin(yaw) * a2 + (Math.random() - 0.5) * h.height * 0.2, pos.y + h.height * 0.07, pos.z + Math.cos(yaw) * a2 + (Math.random() - 0.5) * h.height * 0.2);
        g.smoke.burst(v, 2, 1.5 + h.height * 0.05, 2.6, u < 0.3 ? 0xf2d8cc : 0xe8e8e8, h.height * 0.14, 2.2 + h.height * 0.14, 1.6 + h.height * 0.14, 1.7);
      }
      if (u >= 1) this.clearHusk();
    }
  }

  private setStone(on: boolean) {
    const b = this.ensureBody(this.def.id);
    b.model.armMat.color.copy(on ? this.armStone : b.armBase);
    b.model.armMat.emissive.setHex(on ? 0x2a4458 : 0x000000);
  }

  /** Güç bedelini bardan öder; yetmiyorsa uyarır. */
  private pay(cost: number) {
    if (this.game.meter.spend(cost)) return true;
    if (this.warnT <= 0) {
      this.warnT = 1.5;
      this.game.hud.toast('Bu güç için yeterli bar yok');
    }
    return false;
  }

  /** Bir dairenin içindeki canlı devlere vurur; vurulan sayısını döner. */
  private hitArea(p: Player, x: number, z: number, radius: number, dmg: number, armorBreak: boolean, stun = 0, once?: Set<Giant>, hit: TitanHitOpts = {}) {
    const g = this.game;
    // Yıkık evler: darbe yalnızca değdiği yeri oyar; güçlü darbe daha büyük delik açar.
    g.bricks.hit(x, z, holeRadius(radius), p.pos.y, p.pos.y + this.def.height * 0.9);
    // Ensene gelen karşı birlik avcıları da bu darbeyle savrulur.
    if (hit.melee) {
      g.hunters.swat(x, z, radius);
      // Dev yumruğu insanları da ezer; gizli dönüşümcü o anda deve dönüşür.
      if (g.villagers.crush(x, z, radius * 0.7) > 0) g.hud.toast('İnsanları ezdin');
    }
    let n = 0;
    for (const gi of g.giants) {
      if (!gi.alive || once?.has(gi)) continue;
      if (Math.hypot(gi.pos.x - x, gi.pos.z - z) > radius + gi.radius) continue;
      once?.add(gi);
      // Gardda karşılanan darbe sayılmaz: dev sersemlemez, kıvılcım yerine engel efekti çıkar.
      if (gi.titanHit(dmg, g, armorBreak, p.pos, false, hit) === 'blocked') continue;
      if (stun > 0 && gi.alive) gi.stun(gi.heavy ? stun * 0.5 : stun);
      v.set(gi.pos.x, gi.pos.y + Math.min(gi.h, this.def.height) * 0.7, gi.pos.z);
      g.particles.burst(v, 22, 18, 0.8, armorBreak ? 0xbfe0ff : this.def.color, 2);
      n++;
    }
    return n;
  }

  private ring(p: Player, radius: number, y: number, color: number) {
    const g = this.game;
    g.rings.spawn(p.pos.x, g.world.heightAt(p.pos.x, p.pos.z), p.pos.z, radius, color, 0.45 + Math.min(0.5, radius / 90));
    const n = Math.round(40 + radius);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.particles.emit(p.pos.x, p.pos.y + y, p.pos.z, Math.sin(a) * radius * 1.1, 3, Math.cos(a) * radius * 1.1, 1.1, color);
    }
  }

  /** Bir saldırı animasyonu sürüyor mu (yumruk, ısırık, atılım, tekme). */
  get busy() {
    return this.punchT >= 0 || this.biteT >= 0 || this.rushT > 0 || this.kickT >= 0 || this.leap !== null || this.wall !== null;
  }

  /** G basılı mı: yerdeyken ve başka bir saldırı (yumruk dışında) sürmüyorken gard alınır. */
  setGuard(on: boolean, p: Player) {
    this.guarding = on && !this.def.hauler && !this.emerging && p.onGround && this.biteT < 0 && this.rushT <= 0 && this.kickT < 0;
  }

  /**
   * Yumruk. Gardda atılan yumruklar seriye bağlanır: daha hızlı çıkar, her vuruş bir öncekinden sert vurur,
   * her dördüncüsü gardı kıran ve sersemleten bir aparkattır. Engellenen bir darbeden hemen sonraki yumruklar da sert vurur.
   */
  punch(p: Player) {
    const pn = this.def.punch;
    const G = CFG.guard;
    if (this.busy || !this.pay(pn.cost)) return;
    this.punchT = 0;
    this.punchDone = false;
    this.punchArm *= -1;
    this.punchDur = pn.time * this.speedMul;
    this.punchMult = this.counterT > 0 ? G.counter : 1;
    // Hücum Ruhu: yumruk sert; gardda ya da gardla karşıladıktan hemen sonra daha da sert.
    const os = this.def.onslaught;
    if (os) this.punchMult *= os.melee * (this.guarding || this.counterT > 0 ? os.guard : 1);
    this.punchStun = 0;
    this.finisher = false;
    if (this.guarding) {
      this.combo = this.comboT > 0 ? this.combo + 1 : 1;
      this.comboT = 0;
      this.punchDur = pn.time * G.punchTime * this.speedMul;
      this.punchMult *= 1 + G.step * Math.min(this.combo - 1, 6);
      if (this.combo % G.finishEvery === 0) {
        this.finisher = true;
        this.punchMult *= G.finisher;
        this.punchStun = G.finisherStun;
        this.punchDur = pn.time * 0.9;
      }
      if (this.combo >= 2) this.game.hud.callout(this.finisher ? 'APARKAT' : `SERİ ×${this.combo}`);
    } else {
      this.combo = 0;
    }
    p.faceYaw = this.game.aimYaw();
    this.game.audio.swing();
    // Önündeki devler yumruğun geldiğini görür; bazıları gardını alır.
    const reach = pn.reach + pn.range + 6;
    for (const gi of this.game.giants) {
      if (!gi.alive) continue;
      const dx = gi.pos.x - p.pos.x;
      const dz = gi.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d - gi.radius > reach || Math.abs(angDiff(Math.atan2(dx, dz), p.faceYaw)) > 1.1) continue;
      gi.threat(this.game);
    }
  }

  /** Tekme (V): yumruktan uzağa uzanır; devi geri iter, sersemletir ve gardını kırar. */
  kick(p: Player) {
    const K = CFG.kick;
    if (this.def.hauler) return; // Taşıyıcı yalnızca kol savurur ve ısırır
    if (this.busy || this.kickCd > 0 || !p.onGround || this.emerging) return;
    if (!this.pay(K.cost)) return;
    // Dev yıkıcı surun önündeyse: önce ellerini sura dayayıp bastırır, sonra bacağını gerip tekmeler.
    if (this.def.colossal) {
      const f = wallFront(p.pos.x, p.pos.z, this.def.punch.reach * K.reach + this.def.radius + 18);
      if (f && Math.abs(angDiff(f.yaw, this.game.aimYaw())) < 1.3) {
        this.wall = { t: -1, front: f, hit: false, crumbT: 0 };
        this.guarding = false;
        this.kickGuard = false;
        this.kickCd = K.cd + WALL_TOTAL;
        this.game.audio.giant('growl', this.def.height, p.pos.x, p.pos.z, 2.4);
        return;
      }
    }
    this.kickT = 0;
    this.kickDone = false;
    this.kickCd = K.cd;
    this.kickDur = Math.min(K.maxTime, Math.max(K.minTime, this.def.punch.time * 1.3));
    this.kickGuard = this.guarding || this.counterT > 0;
    this.guarding = false;
    p.faceYaw = this.game.aimYaw();
    this.game.audio.kick();
  }

  /**
   * Gardda önden gelen bir darbe: engellenen oranı döner (0 = engellenmedi). `pierce` gardı delen oran (tekme gibi).
   * Engellenen her darbe kısa bir karşı saldırı penceresi açar.
   */
  blockFrom(p: Player, from: THREE.Vector3, pierce = 0) {
    if (!this.guarding) return 0;
    const yawTo = Math.atan2(from.x - p.pos.x, from.z - p.pos.z);
    if (Math.abs(angDiff(yawTo, p.faceYaw)) > CFG.guard.arc) return 0;
    const g = this.game;
    const d = this.def;
    this.counterT = CFG.guard.counterT;
    g.audio.block();
    v.set(p.pos.x + Math.sin(p.faceYaw) * d.radius * 1.2, p.pos.y + d.height * 0.72, p.pos.z + Math.cos(p.faceYaw) * d.radius * 1.2);
    g.particles.burst(v, 16, 10 + d.height * 0.4, 0.45, 0xfff0d0, d.radius * 0.6);
    g.smoke.burst(v, 5, 4, 1.2, 0x9a948a, d.radius * 0.5, 2, 2 + d.height * 0.12, 1.2);
    return (this.def.onslaught?.block ?? CFG.guard.block) * (1 - pierce);
  }

  /** Önündeki en yakın dev: ısırığın hedefi. */
  private biteTarget(p: Player, slack = 1) {
    const yaw = this.game.aimYaw();
    const reach = (this.def.height * 0.55 + 2) * slack;
    let best: Giant | null = null;
    let bestD = Infinity;
    for (const gi of this.game.giants) {
      if (!gi.alive) continue;
      const dx = gi.pos.x - p.pos.x;
      const dz = gi.pos.z - p.pos.z;
      const d = Math.hypot(dx, dz);
      if (d - gi.radius > reach || d >= bestD) continue;
      if (d > 1 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d < 0.2) continue; // arkadaki ısırılmaz
      best = gi;
      bestD = d;
    }
    return best;
  }

  /**
   * Isırık (F): önündeki deve atılıp dişlerini geçirir. Tek hedefe ağır, zırh delen hasar;
   * hedef ölürse bir miktar bar geri kazanılır.
   */
  bite(p: Player) {
    const B = CFG.titan.bite;
    if (this.biteT >= 0 || this.punchT >= 0 || this.rushT > 0 || this.biteCd > 0 || this.carried) return;
    const corpse = this.corpseNear(p);
    if (corpse) {
      this.devour(p, corpse);
      return;
    }
    // Yakında insan varsa onu kapıp yer: bar dolar; dönüşümcüyse gücü (iğnesi) sana geçer.
    const man = this.game.villagers.devour(p.pos, this.def.punch.reach + 5);
    if (man) {
      const gm = this.game;
      this.biteCd = 1.2;
      gm.meter.value = Math.min(gm.meter.max, gm.meter.value + CFG.maim.eatGain);
      gm.audio.hit();
      if (man.shifter) {
        gm.meter.addNeedle(man.shifter);
        const fresh = this.learn(man.shifter);
        gm.hud.callout('GÜÇ SENDE');
        gm.hud.toast(`Yediğin insan bir dönüşümcüydü — ${TITANS[man.shifter].name} ${fresh ? 'artık senin: bar dolunca iğnesiz dönüşürsün' : 'iğnesi kazandın'}`);
      } else gm.hud.toast('Bir insanı yedin — dev barı doldu');
      return;
    }
    const gi = this.biteTarget(p);
    if (!gi) {
      if (this.warnT <= 0) {
        this.warnT = 1.5;
        this.game.hud.toast('Isıracak kadar yakın dev yok');
      }
      return;
    }
    if (!this.pay(B.cost)) return;
    this.biteGuard = this.guarding || this.counterT > 0;
    this.biteT = 0;
    this.biteDone = false;
    this.biteCd = B.cd;
    this.biteVictim = gi;
    p.faceYaw = Math.atan2(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z);
    this.game.audio.giant('growl', this.def.height, p.pos.x, p.pos.z, 1.6);
  }

  /** Yakında, henüz erimemiş, yenilmiş bir düşman dönüşümcü gövdesi var mı. */
  corpseNear(p: Player) {
    for (const gi of this.game.giants) {
      if (gi.alive || gi.gone || gi.eaten || gi.ally || !gi.powerOf) continue;
      if (Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z) < this.def.height * 0.7 + gi.h * 0.8) return gi;
    }
    return null;
  }

  /** Yenen devin formunu kalıcı olarak öğrenir; zaten varsa false döner. */
  private learn(id: FormId) {
    const g = this.game;
    if (!g.meter.learn(id)) return false;
    storeSave(g.save);
    return true;
  }

  /** Yenilmiş dönüşümcüyü yer: gövde yok olur, gücü oyuncuya geçer. */
  private devour(p: Player, gi: Giant) {
    const g = this.game;
    const D = CFG.devour;
    const f = FORMS[gi.powerOf!];
    gi.eaten = true;
    gi.gone = true;
    p.faceYaw = Math.atan2(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z);
    this.biteT = 0;
    this.biteDone = true; // yalnızca ısırma hareketi
    this.biteVictim = null;
    this.biteCd = CFG.titan.bite.cd;
    v.set(gi.pos.x, gi.pos.y + 2, gi.pos.z);
    g.particles.burst(v, 70, 20, 1.1, 0xb01820, gi.h * 0.3, 2);
    g.particles.burst(v, 40, 14, 1.4, f.color, gi.h * 0.3, 6);
    g.smoke.burst(v, 20, 6, 2.2, 0xe6e6e6, gi.h * 0.25, 3, 2 + gi.h * 0.1, 1.5);
    g.audio.bite(1.4);
    g.audio.giant('growl', this.def.height, p.pos.x, p.pos.z, 2);
    g.shakeCam(0.8);
    g.meter.value = g.meter.max;
    this.buffT = Math.max(this.buffT, D.dur);
    this.buffMult = Math.max(this.buffMult, D.buff);
    this.setStone(true);
    this.gain('devour');
    const fresh = this.learn(f.id);
    let gain: string;
    if ((TITAN_IDS as string[]).includes(f.id)) {
      g.meter.addNeedle(f.id as TitanId);
      gain = `bir ${f.needle} daha`;
    } else {
      g.grantCoins(D.coins);
      gain = `+${D.coins} av puanı`;
    }
    if (fresh) gain = `${f.name} artık senin: dolu barla iğnesiz dönüşürsün (Tab)`;
    g.hud.banner(`${f.name.toLocaleUpperCase('tr')}’Nİ YEDİN`, `Gücü sana geçti: bar doldu · ${D.dur} sn darbelerin ${String(D.buff).replace('.', ',')} kat sert · ${gain}`);
  }

  /** Buhar etki alanının yarıçapı (forma göre). */
  get steamRadius() {
    return this.def.height * CFG.titan.steam.radius + 8;
  }

  /**
   * Buhar (R): gövdenin her yerinden kaynar buhar fışkırır. Süre boyunca çevredeki devler
   * haşlanır, geri itilir ve sersemler; zırhlılar daha az etkilenir.
   */
  steam(p: Player) {
    const S = CFG.titan.steam;
    if (this.def.hauler) return; // Taşıyıcı buhar çıkaramaz
    if (this.steamT > 0 || this.steamCd > 0 || !this.pay(S.cost)) return;
    this.steamT = S.dur;
    this.steamCd = S.cd;
    this.steamTick = 0;
    const g = this.game;
    g.audio.steam(S.dur);
    g.shakeCam(0.5);
    g.rings.spawn(p.pos.x, p.pos.y, p.pos.z, this.steamRadius, 0xeeeeee, 0.6);
    g.hud.toast(`${S.name.toLocaleUpperCase('tr')} — çevrendeki devler haşlanıyor`);
  }

  private updateSteam(dt: number, p: Player) {
    const S = CFG.titan.steam;
    if (this.steamCd > 0) this.steamCd -= dt;
    if (this.steamT <= 0) return;
    this.steamT -= dt;
    const g = this.game;
    const d = this.def;
    const R = this.steamRadius;
    const fade = Math.min(1, this.steamT / 0.6);
    // Buhar gövdeden fışkırır ve dışa doğru yayılarak alanı doldurur.
    const n = Math.round((3 + d.height * 0.18) * fade);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = p.pos.y + Math.random() * d.height * 0.9;
      const r0 = d.radius * (0.4 + Math.random() * 0.6);
      const sp = R * (0.8 + Math.random() * 0.8);
      const sx = Math.sin(a);
      const sz = Math.cos(a);
      g.smoke.emit(p.pos.x + sx * r0, y, p.pos.z + sz * r0, sx * sp, 2 + Math.random() * 6, sz * sp, 1.1 + Math.random() * 0.8, Math.random() < 0.5 ? 0xf2f2f0 : 0xd6d6d2, 4, 2 + d.height * 0.12, 3);
      if (i % 3 === 0) g.particles.emit(p.pos.x + sx * r0, y, p.pos.z + sz * r0, sx * sp * 0.7, 3, sz * sp * 0.7, 0.8, 0xbfbfbf, 6, 2 + d.height * 0.1, 2);
    }
    this.steamTick -= dt;
    if (this.steamTick > 0) return;
    this.steamTick = S.tick;
    for (const gi of g.giants) {
      if (!gi.alive) continue;
      const dist = Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z);
      if (dist > R + gi.radius) continue;
      // Merkeze yakın olan daha çok haşlanır.
      const k = 1 - Math.min(0.6, dist / (R + gi.radius));
      gi.titanHit(S.dps * S.tick * k * (d.colossal ? CFG.colossus.steamMult : 1), g, false, p.pos, true);
      gi.napeWorld(v);
      g.particles.emit(v.x, v.y, v.z, 0, 5, 0, 0.8, 0xffffff, 6, 2.4, 1.8);
    }
  }

  /** Q, E ya da X (özel) gücünü kullanır. */
  cast(slot: 'q' | 'e' | 'x', p: Player) {
    const ab = this.def[slot];
    const cd = slot === 'q' ? this.qCd : slot === 'e' ? this.eCd : this.xCd;
    const g = this.game;
    if (!ab) {
      g.hud.toast(`Özel güç kapalı: ${FORM_TRAITS[this.setId].special.name} — L ile Dev Güçleri sayfasından aç`);
      return;
    }
    if (cd > 0 || this.rushT > 0 || this.biteT >= 0 || this.leap || this.wall) return;
    // Taşıyıcı: mermi yoksa ya da sökülecek ağaç yoksa bar harcanmaz.
    let tree: Tree | null = null;
    if (ab.kind === 'shot' && this.ammo <= 0) {
      g.hud.toast('Mermi bitti');
      return;
    }
    if (ab.kind === 'load' && this.barrelOn) {
      if (this.punchT >= 0) return;
      if (this.wood >= (this.def.hauler?.wood ?? 0)) {
        g.hud.toast('Fıçı dolu — formdan çıkınca odunlar av puanına döner');
        return;
      }
      tree = g.world.nearestTree(p.pos.x, p.pos.z, ab.reach);
      if (!tree) {
        g.hud.toast('Yakında sökülecek ağaç yok');
        return;
      }
    }
    if (!this.pay(ab.cost)) return;
    if (slot === 'q') this.qCd = ab.cd;
    else if (slot === 'e') this.eCd = ab.cd;
    else {
      this.xCd = ab.cd;
      g.hud.callout(ab.name.toLocaleUpperCase('tr'));
    }
    this.gain('power');
    const H = this.def.height;
    switch (ab.kind) {
      case 'stun': {
        let called = 0;
        for (const gi of g.giants) {
          if (!gi.alive) continue;
          const d = Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z);
          if (d < ab.radius) gi.stun(gi.heavy ? ab.stun * 0.5 : ab.stun);
          else if (ab.call && d < ab.call && !gi.heavy) {
            // Uzaktaki devler kükreyişi duyar ve koşarak gelir.
            gi.alert();
            called++;
          }
        }
        g.shakeCam(ab.fill ? 1.4 : 1);
        this.ring(p, ab.radius * 0.8, H * 0.85, this.hue);
        // Taç Soyu: kükreyiş (ışık ya da sis değil) bazen yanında dost dönüşümcüleri uyandırır.
        if (this.setId === 'coban') {
          // Canavar Dev: kükreyişi yakındaki gizli dönüşümcü köylüleri uyandırır; hepsi baktığın deve saldırır.
          const woke = g.villagers.rally(p.pos.x, p.pos.z, ab.radius);
          const target = this.biteTarget(p, 8);
          for (const a of g.blood.allies) a.order(target);
          if (woke > 0) g.hud.banner('BUYRUK', `${woke} köylü deve dönüştü — senin için savaşacaklar`);
          else if (g.blood.allies.length > 0) g.hud.toast(target ? `Emir verildi: ${target.type.name} hedefte` : 'Emir verildi: en yakın deve saldırın');
        }
        if (ab.name.includes('Kükre')) {
          g.blood.onRoar();
          this.roarT = CFG.roar.titan;
          this.roarFxT = 0;
        }
        if (ab.fill) {
          // Haykırış: dev barı sonuna kadar dolar; ikinci, daha geniş bir halka yayılır.
          g.meter.value = g.meter.max;
          g.audio.warcry();
          this.ring(p, ab.radius * 1.6, H * 0.6, 0xffffff);
          g.hud.callout('BAR DOLDU');
          g.hud.toast(`${ab.name.toLocaleUpperCase('tr')} — devler sersemledi, barın doldu${called ? `; ${called} dev sesini duyup geliyor` : ''}`);
        } else {
          g.audio.roar();
          g.hud.toast(`${ab.name.toLocaleUpperCase('tr')} — devler sersemledi`);
        }
        break;
      }
      case 'buff':
        this.buffT = ab.dur;
        this.buffMult = ab.mult;
        this.setStone(true);
        if (this.def.hammer && !this.hammerMesh) {
          // Kristal çekiç: elde kristalden dev bir çekiç oluşur.
          this.hammerMesh = g.crystals.makeHammer();
          this.body.handR.add(this.hammerMesh);
          g.crystals.burst(p.pos.x, p.pos.z, 6, 6, H * 0.25);
        }
        g.audio.clang();
        g.hud.toast(`${ab.name.toLocaleUpperCase('tr')} — zırh kırılır`);
        break;
      case 'rush':
        this.rush = ab;
        this.rushT = ab.time;
        this.rushSpeed = ab.speed;
        this.rushHit.clear();
        p.faceYaw = g.aimYaw();
        g.audio.gas();
        g.audio.swing();
        break;
      case 'burst':
        if (FORMS[this.setId].crystal) g.crystals.burst(p.pos.x, p.pos.z, ab.radius, 34, H * 0.55);
        this.hitArea(p, p.pos.x, p.pos.z, ab.radius, ab.dmg * this.mult, ab.armorBreak || this.stone, ab.stun);
        g.audio.stomp();
        g.shakeCam(1.1);
        this.ring(p, ab.radius, 1, this.hue);
        this.ring(p, ab.radius * 0.6, 0.6, 0xa39a86);
        break;
      case 'beam': {
        // Ağızdan çıkan ışın: bakılan yönde uzun, dar bir hattaki her deve vurur.
        p.faceYaw = g.aimYaw();
        const sx = Math.sin(p.faceYaw);
        const sz = Math.cos(p.faceYaw);
        for (const gi of [...g.giants]) {
          if (!gi.alive) continue;
          const rx = gi.pos.x - p.pos.x;
          const rz = gi.pos.z - p.pos.z;
          const along = rx * sx + rz * sz;
          if (along < 0 || along > ab.length + gi.radius) continue;
          if (Math.abs(rx * sz - rz * sx) > ab.width / 2 + gi.radius) continue;
          gi.titanHit(ab.dmg * this.mult, g, ab.armorBreak || this.stone, p.pos);
        }
        const y = p.pos.y + H * 0.82;
        for (let i = 0; i < 90; i++) {
          const d = 3 + (i / 90) * ab.length;
          g.particles.emit(p.pos.x + sx * d, y - d * 0.02 + (Math.random() - 0.5) * 2, p.pos.z + sz * d, sx * 30, (Math.random() - 0.5) * 6, sz * 30, 0.5 + Math.random() * 0.4, i % 3 === 0 ? 0xffffff : this.hue);
        }
        v.set(p.pos.x + sx * 8, y, p.pos.z + sz * 8);
        look.set(sx, 0, sz);
        g.slashes.spawn(v, look, 7, this.hue, Math.PI / 2, 0.45);
        g.audio.beam();
        g.shakeCam(0.9);
        g.hud.flash('#ffffff', 0.18, 0.3);
        break;
      }
      case 'throw': {
        // Kaya, elden nişan alınan noktaya balistik bir yay çizer.
        this.boulder.visible = false;
        const b = (this.boulder = ab.log ? (this.log ??= g.timber.model(19)) : this.rock);
        b.position.set(p.pos.x + Math.sin(p.faceYaw) * 3, p.pos.y + H * 0.85, p.pos.z + Math.cos(p.faceYaw) * 3);
        const aim = g.aimPoint;
        let dx = aim.x - p.pos.x;
        let dz = aim.z - p.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        const range = Math.min(240, Math.max(25, d));
        dx = (dx / d) * range;
        dz = (dz / d) * range;
        const tx = p.pos.x + dx;
        const tz = p.pos.z + dz;
        const ty = g.world.heightAt(tx, tz);
        const T = Math.max(0.6, range / ab.speed);
        this.boulderVel.set((tx - b.position.x) / T, (ty - b.position.y) / T + 0.5 * BOULDER_G * T, (tz - b.position.z) / T);
        b.visible = true;
        this.boulderAb = ab;
        p.faceYaw = Math.atan2(dx, dz);
        this.punchT = 0;
        this.punchDone = true; // yalnızca fırlatma animasyonu; yumruk hasarı yok
        this.punchArm = 1;
        g.audio.swing();
        break;
      }
      case 'shot': {
        // Sırt tüfeği: bakılan hattaki ilk devi vurur; mermi namludan hedefe iz bırakır.
        const gear = this.ensureBody(this.def.id).gear;
        p.faceYaw = g.aimYaw();
        const sx = Math.sin(p.faceYaw);
        const sz = Math.cos(p.faceYaw);
        if (gear) gear.muzzle.getWorldPosition(v);
        else v.set(p.pos.x, p.pos.y + H * 0.8, p.pos.z);
        let target: Giant | null = null;
        let best = ab.range;
        for (const gi of g.giants) {
          if (!gi.alive) continue;
          const rx = gi.pos.x - p.pos.x;
          const rz = gi.pos.z - p.pos.z;
          const along = rx * sx + rz * sz;
          if (along < 3 || along > best) continue;
          if (Math.abs(rx * sz - rz * sx) > ab.width / 2 + gi.radius) continue;
          best = along;
          target = gi;
        }
        if (target) look.set(target.pos.x, target.pos.y + target.h * 0.72, target.pos.z);
        else look.set(p.pos.x + sx * ab.range, v.y, p.pos.z + sz * ab.range);
        const len = v.distanceTo(look);
        const n = Math.min(120, Math.ceil(len / 2.5));
        for (let i = 1; i <= n; i++) {
          const k = i / n;
          g.particles.emit(v.x + (look.x - v.x) * k, v.y + (look.y - v.y) * k, v.z + (look.z - v.z) * k, 0, 0, 0, 0.3 + k * 0.35, i % 4 === 0 ? 0xffffff : 0xffe2a0, 0, 1.5);
        }
        g.particles.burst(v, 24, 20, 0.45, 0xffd27a, 1.4);
        if (target) {
          target.titanHit(ab.dmg * this.mult, g, ab.armorBreak || this.stone, p.pos);
          g.particles.burst(look, 34, 26, 0.8, 0xffffff, 2);
          g.audio.hit();
        }
        this.ammo--;
        this.recoilT = 0.3;
        g.audio.cannonFire();
        g.shakeCam(0.8);
        g.hud.flash('#fff2c0', 0.12, 0.2);
        g.hud.toast(target ? `${ab.name.toLocaleUpperCase('tr')} — isabet · kalan mermi ${this.ammo}` : `Iska · kalan mermi ${this.ammo}`);
        break;
      }
      case 'load': {
        const gear = this.ensureBody(this.def.id).gear;
        if (!this.barrelOn) {
          // İlk basış: fıçı sırta takılır.
          this.barrelOn = true;
          if (gear) gear.barrel.visible = true;
          g.audio.clang();
          g.hud.toast('FIÇI TAKILDI — bir ağacın yanında E: ağacı sök, odunu yükle');
          break;
        }
        if (!tree || !g.world.uproot(tree)) break;
        this.wood++;
        if (gear && gear.logs[this.wood - 1]) gear.logs[this.wood - 1].visible = true;
        // Kol ağaca uzanır; kök topraktan kopar, yapraklar saçılır.
        p.faceYaw = Math.atan2(tree.x - p.pos.x, tree.z - p.pos.z);
        this.punchT = 0;
        this.punchDone = true; // yalnızca uzanma animasyonu; hasar yok
        this.punchArm = 1;
        this.punchDur = this.def.punch.time;
        v.set(tree.x, tree.y + 1, tree.z);
        g.particles.burst(v, 30, 14, 0.9, 0x6b5a3a, 2);
        v.y = tree.y + tree.h * 0.6;
        g.particles.burst(v, 40, 16, 1.1, tree.kind === 0 ? 0x2f5a34 : 0x4a7a3a, 3);
        g.audio.crumble(tree.x, tree.z, 0.7);
        g.shakeCam(0.5);
        g.hud.toast(`AĞAÇ SÖKÜLDÜ — fıçıda ${this.wood}/${this.def.hauler?.wood ?? this.wood} kütük`);
        break;
      }
    }
  }

  /** Kükreyişin efektleri: ağızdan öne fışkıran buhar, yayılan ses halkaları, ayakların çevresinde toz. */
  private updateRoar(dt: number, p: Player) {
    if (this.roarT <= 0) return;
    this.roarT -= dt;
    const R = CFG.roar;
    if (CFG.roar.titan - this.roarT < R.inhale) return; // nefes alıyor
    const g = this.game;
    const d = this.def;
    const fx = Math.sin(p.faceYaw);
    const fz = Math.cos(p.faceYaw);
    this.body.jaw.getWorldPosition(v);
    v.x += fx * d.height * 0.05;
    v.z += fz * d.height * 0.05;
    // Buhar ağzın önünden ileri fışkırır (yüzü örtmesin diye biraz önden başlar).
    v.x += fx * d.height * 0.06;
    v.z += fz * d.height * 0.06;
    for (let i = 0; i < 2; i++) {
      const sp = 10 + d.height * 0.8;
      g.particles.emit(v.x, v.y, v.z, fx * sp + (Math.random() - 0.5) * 5, 1 + Math.random() * 3, fz * sp + (Math.random() - 0.5) * 5, 0.6, 0xece6da, 0, 0.5 + d.height * 0.035, 0.4);
    }
    this.roarFxT -= dt;
    if (this.roarFxT <= 0) {
      this.roarFxT = 0.25;
      g.rings.spawn(v.x, v.y, v.z, d.height * 2 + 10, this.berserk ? 0xff5a3a : 0xfff0d8, 0.45);
      g.rings.spawn(p.pos.x, p.pos.y + 0.3, p.pos.z, d.height * 1.4 + 8, 0xb8ab92, 0.6);
      g.smoke.burst(v.set(p.pos.x, p.pos.y + 0.5, p.pos.z), 6, 7 + d.height * 0.3, 1.4, 0xa39a86, d.radius * 1.5, 1, 2 + d.height * 0.15, 1.6);
      g.shakeCam(0.45);
    }
  }

  /** Isırılan devi ağıza alır. */
  private startCarry(gi: Giant) {
    const g = this.game;
    gi.hold();
    this.carried = gi;
    this.carryT = 0;
    this.chompT = this.def.carry!.chomp;
    g.hud.callout('AĞZINDA');
    g.hud.toast(`${gi.type.name} ağzında — F basılıyken çiğnersin, bırakınca fırlatırsın`);
  }

  /** Ağızdaki dev: ağızla birlikte taşınır, aralıklarla çiğnenir; F bırakılınca fırlatılır. */
  private updateCarry(dt: number, p: Player) {
    const gi = this.carried;
    const C = this.def.carry;
    if (!gi) return;
    if (!gi.alive || gi.state !== 'held' || !C) {
      this.carried = null;
      return;
    }
    const g = this.game;
    const d = this.def;
    this.carryT += dt;
    // Ağzın önü: dev beliyle dişlerin arasında, gövdesi iki yana uzanır.
    this.body.head.getWorldPosition(v);
    v.x += Math.sin(p.faceYaw) * d.height * 0.1;
    v.z += Math.cos(p.faceYaw) * d.height * 0.1;
    v.y -= d.height * 0.025;
    gi.heldAt(v, p.faceYaw);
    this.chompT -= dt;
    if (this.chompT <= 0) {
      this.chompT = C.chomp;
      gi.titanHit(d.punch.dmg * C.dmg * this.mult, g, true, p.pos, true);
      g.audio.bite(0.7);
      g.particles.burst(v, 10, 6, 0.5, 0xc8322a, d.height * 0.03);
      if (!gi.alive) {
        this.carried = null;
        g.meter.refund(CFG.titan.bite.refund);
        g.hud.toast(`Çiğnendi — bar +${CFG.titan.bite.refund}`);
        return;
      }
    }
    const tired = !g.meter.spend(C.drain * dt);
    if (!g.input.down('KeyF') || this.carryT >= C.time || tired) {
      // Bırak: baktığı yöne savurur.
      gi.fling(g, p.faceYaw, C.throw);
      this.carried = null;
      g.audio.swing();
      g.audio.kick();
      g.shakeCam(0.5);
      g.hud.callout('FIRLAT');
    }
  }

  /** Kristal Dev: kablo gövdeyi kozaya bağlar, kablonun boyundan öteye gidilemez. */
  private updateCrystal(dt: number, p: Player) {
    if (!this.tether) return;
    if (this.tetherWarnT > 0) this.tetherWarnT -= dt;
    this.body.nape.getWorldPosition(v);
    if (this.game.crystals.holdTether(this.tether, p.pos, v)) {
      p.vel.x *= 0.3;
      p.vel.z *= 0.3;
      if (this.tetherWarnT <= 0) {
        this.tetherWarnT = 3;
        this.game.hud.toast('Kablo yetmiyor — kozadan daha uzağa gidemezsin');
      }
    }
  }

  private dropHammer() {
    if (!this.hammerMesh) return;
    this.hammerMesh.parent?.remove(this.hammerMesh);
    this.hammerMesh = null;
  }

  private dropCrystal() {
    this.dropHammer();
    if (this.tether) {
      this.game.crystals.dropTether(this.tether);
      this.tether = null;
    }
  }

  /** Dev formunun ayağı yere bastı: bastığı yerden toz kalkar; dev yıkıcı form ayak izi de bırakır. */
  private stepDust(p: Player, right: boolean) {
    const d = this.def;
    const g = this.game;
    (right ? this.body.footR : this.body.footL).getWorldPosition(v);
    v.y = p.pos.y + 0.3;
    const h = d.height;
    if (h >= 8) {
      g.smoke.burst(v, 3, 2.5 + h * 0.13, 1.2, 0xa39a86, h * 0.055, 0.8, 1.5 + h * 0.12, 1.4);
      g.particles.burst(v, 5, 3 + h * 0.22, 0.6, 0x8c8272, h * 0.045, -6);
    }
    if (d.colossal) g.footprints.add(v.x, v.z, h * 0.11 * ((d.opts.feet as number | undefined) ?? 1), p.faceYaw);
  }

  private get mult() {
    const os = this.def.onslaught;
    const rage = this.berserk && this.def.berserk ? this.def.berserk.dmg : 1;
    return (this.stone ? this.buffMult : 1) * (os ? 1 + os.chain * this.heat : 1) * rage * masteryMult(this.game.save.mastery[this.def.id] ?? 0);
  }

  /** Çıldırırken yumruk süresinin katı (küçük = hızlı). */
  get speedMul() {
    return this.berserk && this.def.berserk ? this.def.berserk.speed : 1;
  }
  /** Çıldırırken koşu hızının katı. */
  get moveMul() {
    return this.berserk && this.def.berserk ? this.def.berserk.move : 1;
  }
  /** Çıldırırken barın yanma hızının katı. */
  get drainMul() {
    return this.berserk && this.def.berserk ? this.def.berserk.drain : 1;
  }

  /** Çıldırmayı açar ya da kapatır: gözler ve çatlaklar kızıla döner, ten kızarır. */
  private setBerserk(on: boolean) {
    if (on === this.berserk) return;
    this.berserk = on;
    if (on) {
      const glow = this.def.palette.glow;
      this.rageMats.length = 0;
      for (const mat of this.body.mats) {
        const m = mat as THREE.Material & { color?: THREE.Color; emissive?: THREE.Color };
        const isGlow = mat instanceof THREE.MeshBasicMaterial && glow !== undefined && mat.color.getHex() === glow;
        // Kolların rengini taş yumruk yönetir; onlar boyanmaz.
        if ((!isGlow && !m.emissive) || mat === this.body.armMat) continue;
        this.rageMats.push({ m, color: m.color?.getHex() ?? 0, emissive: m.emissive?.getHex() ?? 0 });
        if (isGlow) m.color!.setHex(0xff2a14);
        else m.emissive!.setHex(0x3a0a04);
      }
    } else {
      for (const r of this.rageMats) {
        if (r.m instanceof THREE.MeshBasicMaterial) r.m.color.setHex(r.color);
        else r.m.emissive?.setHex(r.emissive);
      }
      this.rageMats.length = 0;
    }
  }

  /** Bar eşiğin altına inince form çıldırır; çıldırırken gövdeden kızıl buhar tüter. */
  private updateBerserk(dt: number, p: Player) {
    const B = this.def.berserk;
    if (!B || this.emerging) return;
    const g = this.game;
    if (!this.berserk && g.meter.value <= g.meter.max * B.at) {
      this.setBerserk(true);
      g.audio.warcry();
      g.shakeCam(1.2);
      g.hud.callout('ÇILDIRDI');
      g.hud.toast(`${this.def.name} çıldırdı — darbeler +%${Math.round((B.dmg - 1) * 100)}, yumruklar ve koşu hızlı; bar daha çabuk yanar`);
      v.set(p.pos.x, p.pos.y + this.def.height * 0.6, p.pos.z);
      g.particles.burst(v, 60, 18, 1.2, 0xff4a2a, this.def.height * 0.3);
      this.ring(p, this.def.height * 2.4, this.def.height * 0.5, 0xff3a20);
    }
    if (!this.berserk) return;
    this.rageSteamT -= dt;
    if (this.rageSteamT <= 0) {
      this.rageSteamT = 0.12;
      const a = Math.random() * Math.PI * 2;
      const r = this.def.radius * 0.8;
      g.particles.emit(p.pos.x + Math.sin(a) * r, p.pos.y + this.def.height * (0.3 + Math.random() * 0.5), p.pos.z + Math.cos(a) * r, Math.sin(a) * 1.5, 3 + Math.random() * 2, Math.cos(a) * 1.5, 1.1, 0xff6a4a, 0, 0.8 + this.def.height * 0.04, 0.25);
    }
  }

  /** Yakın dövüş darbesinin Hücum Ruhu katı: her zaman sert, gardda başladıysa daha sert. */
  private melee(fromGuard: boolean) {
    const os = this.def.onslaught;
    return os ? os.melee * (fromGuard ? os.guard : 1) : 1;
  }

  /** Yakın dövüş isabeti: Hücum Ruhu yükü artar (en çok `max`), sönme süresi yenilenir. */
  private landed() {
    const os = this.def.onslaught;
    if (!os) return;
    this.heatT = os.hold;
    if (this.heat >= os.max) return;
    this.heat++;
    if (this.heat >= 2) this.game.hud.callout(this.heat >= os.max ? 'HÜCUM DORUKTA' : `HÜCUM ×${this.heat}`);
  }

  /** Sıçrayıştan inerken (ya da zıplayamayan formda Space ile) çevreyi ezer. */
  slam(p: Player) {
    const g = this.game;
    const s = this.def.slam;
    if (this.def.hauler) return; // Taşıyıcı tepinmez
    if (this.slamCd > 0 || !g.meter.spend(s.cost)) return;
    this.slamCd = 1.2;
    if (this.def.crystal) {
      // Dev diken: önünde yerden kocaman bir kristal fırlar, çevresinde küçükleri.
      const fx = p.pos.x + Math.sin(p.faceYaw) * s.radius * 0.6;
      const fz = p.pos.z + Math.cos(p.faceYaw) * s.radius * 0.6;
      g.crystals.spike(fx, fz, this.def.height * 2.2, 0.16);
      g.crystals.burst(fx, fz, s.radius * 0.5, 10, this.def.height * 0.6);
      this.hitArea(p, fx, fz, s.radius, s.dmg * this.mult, true);
    } else this.hitArea(p, p.pos.x, p.pos.z, s.radius, s.dmg * this.mult, this.stone || this.def.punch.armorBreak);
    g.demolition.smash(p.pos.x, p.pos.z, s.radius * 0.7, p.pos);
    // Ezme çevredeki ağaçları da devirir.
    if (!g.raid.active && !g.trials.active) g.timber.fellNear(p.pos.x, p.pos.z, s.radius * 0.8, p.pos, 5);
    g.audio.stomp();
    g.shakeCam(1);
    this.ring(p, s.radius * 0.7, 0.5, 0x9a8f7a);
  }

  update(dt: number, p: Player) {
    const g = this.game;
    const d = this.def;
    if (this.emerging) {
      this.updateEmerge(dt, p);
      return;
    }
    this.updateSteam(dt, p);
    if (this.recoilT > 0) {
      this.recoilT = Math.max(0, this.recoilT - dt);
      const gear = this.ensureBody(d.id).gear;
      if (gear) recoilGun(gear, this.recoilT / 0.3);
    }
    if (this.qCd > 0) this.qCd -= dt;
    if (this.eCd > 0) this.eCd -= dt;
    if (this.xCd > 0) this.xCd -= dt;
    for (const b of this.bank.values()) {
      b.q = Math.max(0, b.q - dt);
      b.e = Math.max(0, b.e - dt);
      b.x = Math.max(0, b.x - dt);
    }
    if (this.leapCd > 0) this.leapCd -= dt;
    this.updateCursor(p);
    this.updateWall(dt, p);
    if (this.slamCd > 0) this.slamCd -= dt;
    if (this.warnT > 0) this.warnT -= dt;
    if (this.kickCd > 0) this.kickCd -= dt;
    if (this.counterT > 0) this.counterT -= dt;
    if (this.heatT > 0) {
      this.heatT -= dt;
      if (this.heatT <= 0) this.heat = 0;
    }
    this.updateCarry(dt, p);
    this.updateBerserk(dt, p);
    this.updateRoar(dt, p);
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.combo = 0;
    }
    if (this.buffT > 0) {
      this.buffT -= dt;
      if (this.buffT <= 0) {
        this.setStone(false);
        this.dropHammer();
      }
    }
    this.updateCrystal(dt, p);
    if (this.rushT > 0 && this.rush) {
      this.rushT -= dt;
      const hits = this.hitArea(p, p.pos.x, p.pos.z, this.rush.hitRadius, this.rush.dmg * this.mult, this.rush.armorBreak || this.stone, 0, this.rushHit);
      if (hits > 0) {
        g.audio.hit();
        g.shakeCam(0.7);
      }
      g.particles.emit(p.pos.x, p.pos.y + 1, p.pos.z, 0, 4, 0, 0.7, 0xa39a86);
      // Atılımın yolundaki evler ve yapılar yıkılır.
      g.demolition.smash(p.pos.x, p.pos.z, d.radius + 2, p.pos);
    }
    if (this.punchT >= 0) {
      this.punchT += dt;
      if (!this.punchDone && this.punchT >= this.punchDur * 0.45) {
        this.punchDone = true;
        // Kristal çekiçle yumruk geniş bir savuruştur: daha uzağa yetişir, devleri savurur, gardı kırar.
        const hm = this.hammerMesh && this.def.hammer ? this.def.hammer : null;
        const reachP = d.punch.reach * (hm ? 1.4 : 1);
        const cx = p.pos.x + Math.sin(p.faceYaw) * reachP;
        const cz = p.pos.z + Math.cos(p.faceYaw) * reachP;
        const hits = this.hitArea(p, cx, cz, d.punch.range * (hm ? hm.range : 1), d.punch.dmg * this.mult * this.punchMult, d.punch.armorBreak || this.stone, this.punchStun, undefined, { melee: true, guardBreak: this.finisher || !!hm, push: hm ? hm.push : this.finisher ? 6 : this.combo > 0 ? 1.2 : undefined });
        if (hm) g.crystals.burst(cx, cz, d.punch.range * 0.6, 5, d.height * 0.25);
        // Yumruk değdiği evleri ve yapıları da yıkar.
        g.demolition.smash(cx, cz, d.punch.range * 0.6, p.pos);
        if (hits > 0) {
          this.landed();
          this.gain('punch');
          g.audio.hit();
          g.shakeCam(this.finisher ? 0.9 : 0.6);
          // Sert yumruk devi yere serebilir: aparkat her zaman, sıradan yumruk ara sıra.
          let floored = 0;
          for (const gi of g.giants) {
            if (!gi.alive || Math.hypot(gi.pos.x - cx, gi.pos.z - cz) > d.punch.range + gi.radius) continue;
            // Çevik dönüşümcü: sıradan devler ikinci yumrukta ölür.
            if (p.char.twoHit && gi.type.kind !== 'boss' && !gi.form && ++gi.punched >= CFG.perk.twoHit) {
              gi.titanHit(1e7, g, true, p.pos);
              continue;
            }
            if ((this.finisher || Math.random() < CFG.knock.chance * (d.height >= gi.h ? 1 : 0.4)) && gi.knockDown(CFG.knock.down)) floored++;
          }
          if (floored > 0) g.hud.callout('YERE SERİLDİ');
          // Yumruğun savrulduğu yönde bir darbe izi (aparkat yukarı doğru savrulur).
          v.set(cx, p.pos.y + d.height * 0.62, cz);
          look.set(Math.sin(p.faceYaw), this.finisher ? 0.8 : 0, Math.cos(p.faceYaw));
          g.slashes.spawn(v, look, d.height * (this.finisher ? 0.3 : 0.2) + 1.5, this.stone ? 0xbfe0ff : d.color, this.finisher ? 1.4 : this.punchArm * 0.5, 0.26);
        }
      }
      if (this.punchT >= this.punchDur) {
        this.punchT = -1;
        if (this.combo > 0) this.comboT = CFG.guard.window;
      }
    }
    if (this.kickT >= 0) {
      const K = CFG.kick;
      this.kickT += dt;
      if (!this.kickDone && this.kickT >= this.kickDur * 0.5) {
        this.kickDone = true;
        this.landKick(p);
      }
      if (this.kickT >= this.kickDur) this.kickT = -1;
    }
    if (this.biteCd > 0) this.biteCd -= dt;
    if (this.biteT >= 0) {
      const B = CFG.titan.bite;
      this.biteT += dt;
      if (!this.biteDone && this.biteT >= B.time * 0.55) {
        this.biteDone = true;
        const gi = this.biteVictim;
        this.body.head.getWorldPosition(v);
        v.x += Math.sin(p.faceYaw) * d.height * 0.12;
        v.z += Math.cos(p.faceYaw) * d.height * 0.12;
        // Hedef bu arada uzaklaştıysa dişler boşa kapanır.
        if (gi && gi.alive && Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z) - gi.radius < (d.height * 0.55 + 2) * 1.5) {
          g.biteFx(v, p.faceYaw, d.height * 0.16 + 1, d.color);
          // F basılı tutuluyorsa dev ısırılıp öldürülmez, ağıza alınır (çiğnenir, bırakınca fırlatılır).
          const grab = !!d.carry && g.input.down('KeyF') && gi.canBeHeld(d.height * d.carry.maxH);
          if (grab) this.startCarry(gi);
          else {
            gi.titanHit(d.punch.dmg * B.dmgMult * this.mult * this.melee(this.biteGuard), g, true, p.pos);
            if (d.carry && g.input.down('KeyF') && gi.alive) g.hud.toast(`${gi.type.name} ağzına sığmaz`);
          }
          this.landed();
          this.gain('bite');
          if (!gi.alive) {
            g.meter.refund(B.refund);
            g.hud.toast(`Isırık — bar +${B.refund}`);
          }
          g.shakeCam(0.8);
        } else {
          g.audio.bite(0.5);
        }
        this.biteVictim = null;
      }
      if (this.biteT >= B.time) this.biteT = -1;
    }
    this.updateBoulder(dt, p);
  }

  /** Tekmenin değdiği an: önündekini savurur, gardı kırar, yapıları yıkar; dev yıkıcının tekmesi suru deler. */
  private landKick(p: Player) {
    const K = CFG.kick;
    const g = this.game;
    const d = this.def;
    const reach = d.punch.reach * K.reach;
    const cx = p.pos.x + Math.sin(p.faceYaw) * reach;
    const cz = p.pos.z + Math.cos(p.faceYaw) * reach;
    const hits = this.hitArea(p, cx, cz, d.punch.range * K.range, d.punch.dmg * K.dmg * this.mult * this.melee(this.kickGuard), d.punch.armorBreak || this.stone, K.stun, undefined, { melee: true, guardBreak: true, push: K.push });
    if (hits > 0) {
      this.landed();
      this.gain('kick');
    }
    v.set(cx, p.pos.y + d.height * 0.35, cz);
    if (hits > 0) {
      g.audio.hit();
      g.audio.stomp();
      g.shakeCam(0.8);
      look.set(Math.sin(p.faceYaw), 0.25, Math.cos(p.faceYaw));
      g.slashes.spawn(v, look, d.height * 0.25 + 1.5, this.stone ? 0xbfe0ff : d.color, 0, 0.3);
    }
    g.smoke.burst(v, 6, 6, 1.1, 0xa39a86, d.radius, 1.5, 2 + d.height * 0.15, 1.3);
    // Tekme evlere ve yapılara da değer: değdiği yerleri yıkar.
    g.demolition.smash(cx, cz, d.punch.range * K.range * 0.8 + d.radius * 0.5, p.pos);
    // Dev yıkıcının tekmesi suru deler.
    if (d.colossal) {
      g.breaker.playerRam(cx, cz, d.radius + 18, null, Math.min(34, Math.max(24, d.height * 0.42)));
      g.rings.spawn(cx, p.pos.y, cz, d.height * 1.2, 0xd8cdb4, 0.7);
      g.shakeCam(1.4);
    }
  }

  // ---------------------------------------------------------------- sur kırma sahnesi
  /** Surun önünde: yürür, ellerini dayayıp bastırır, bacağını gerer, tekmeler. */
  private updateWall(dt: number, p: Player) {
    const w = this.wall;
    if (!w) return;
    const g = this.game;
    const H = this.def.height;
    p.faceYaw = w.front.yaw;
    if (p.footOffT > 0 || !p.onGround) {
      this.wall = null;
      return;
    }
    if (w.t < 0) {
      const f = wallFront(p.pos.x, p.pos.z, H * 1.2, false);
      if (!f) {
        this.wall = null;
        return;
      }
      w.front = f;
      if (f.gap <= standGap(H) + 0.6) {
        w.t = 0;
        g.audio.crumble(p.pos.x, p.pos.z, 0.8);
      }
      return;
    }
    w.t += dt;
    const q = wallPose(w.t);
    w.crumbT -= dt;
    if (q.push > 0.05 && w.crumbT <= 0) {
      w.crumbT = 0.07;
      wallCrumbs(g, this.body, w.front.yaw, H, q.push);
      if (Math.random() < 0.12) g.audio.crumble(p.pos.x, p.pos.z, 0.5);
    }
    if (!w.hit && w.t >= WALL_HIT) {
      w.hit = true;
      g.audio.kick();
      this.landKick(p);
      this.gain('power');
    }
    if (w.t >= WALL_TOTAL) this.wall = null;
  }

  /** Sahne sırasında gövdenin yatay hızı: sura yanaşır, sonra yerinde durur. */
  wallVel(out: THREE.Vector3) {
    const w = this.wall!;
    const sp = w.t < 0 ? Math.min(this.def.sprint * 1.6, 6 + Math.max(0, w.front.gap - standGap(this.def.height)) * 4) : 0;
    return out.set(Math.sin(w.front.yaw) * sp, 0, Math.cos(w.front.yaw) * sp);
  }

  // ---------------------------------------------------------------- nişanlı ense atlayışı
  /** Kırmızı imleç: bakılan devin ensesinde, dev yoksa bakılan yerde durur. */
  private updateCursor(p: Player) {
    const g = this.game;
    this.aimed = this.def.napeLeap && !this.leap && p.footOffT <= 0 ? this.findAim(p) : null;
    const a = this.aimed;
    this.cursor.visible = a !== null;
    if (!a) return;
    const cam = g.camera.position.distanceTo(a.at);
    const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.08;
    this.cursor.position.copy(a.at);
    if (a.gi) {
      this.cursor.quaternion.copy(g.camera.quaternion);
      this.cursor.scale.setScalar(Math.max(a.gi.napeRadius * 1.5, cam * 0.036) * pulse);
    } else {
      this.cursor.rotation.set(-Math.PI / 2, 0, 0);
      this.cursor.scale.setScalar((2.2 + cam * 0.02) * pulse);
    }
    this.cursorMat.opacity = this.leapCd > 0 ? 0.3 : 0.95;
  }

  /** Bakılan hatta en yakın dev (ensesi hedef olur), yoksa zemindeki nokta; atlama eriminin dışındaysa null. */
  private findAim(p: Player) {
    const g = this.game;
    const o = g.camera.position;
    const d = g.aimDir;
    let best: Giant | null = null;
    let bestK = 1;
    for (const gi of g.giants) {
      if (!gi.alive || gi.ally || !canLeapTo(Math.max(NAPE_LEAP.min, Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z) - gi.radius))) continue;
      // Işının devin gövdesine en yakın geçtiği yer.
      v.set(gi.pos.x - o.x, gi.pos.y + gi.h * 0.6 - o.y, gi.pos.z - o.z);
      const along = v.dot(d);
      if (along <= 0) continue;
      const off = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
      const k = off / (gi.h * 0.55 + 2 + along * 0.02);
      if (k < bestK) {
        bestK = k;
        best = gi;
      }
    }
    if (best) return { gi: best, at: best.napeWorld(this.aimAt) };
    if (!g.aimOnGround || this.def.flight) return null; // kanatlı formda Space boşluğa kanat çırpar
    const dist = Math.hypot(g.aimPoint.x - p.pos.x, g.aimPoint.z - p.pos.z);
    if (dist < NAPE_LEAP.min || dist > NAPE_LEAP.max * 2.5) return null;
    this.aimAt.copy(g.aimPoint);
    if (dist > NAPE_LEAP.max) {
      // Erimin ötesine bakılıyor: imleç o yönde atlanabilecek en uzak yerde durur.
      const k = NAPE_LEAP.max / dist;
      this.aimAt.x = p.pos.x + (g.aimPoint.x - p.pos.x) * k;
      this.aimAt.z = p.pos.z + (g.aimPoint.z - p.pos.z) * k;
      this.aimAt.y = g.world.heightAt(this.aimAt.x, this.aimAt.z);
    }
    this.aimAt.y += 0.4;
    return { gi: null, at: this.aimAt };
  }

  /** Space: imlecin gösterdiği yere atlar; atlanamıyorsa false (olağan zıplayış). */
  tryLeap(p: Player) {
    const a = this.aimed;
    if (!a || this.leapCd > 0 || this.busy || this.guarding || this.roarT > 0) return false;
    if (!p.onGround && !this.def.flight) return false;
    if (!this.game.meter.spend(NAPE_LEAP.cost)) return false;
    const to = a.at.clone();
    const dist = Math.hypot(to.x - p.pos.x, to.z - p.pos.z);
    const plan = leapPlan(dist, this.def.height);
    this.leap = { t: 0, dur: plan.time, rise: plan.rise, from: p.pos.clone(), to, gi: a.gi };
    this.leapCd = NAPE_LEAP.cd + plan.time;
    p.onGround = false;
    p.moveTarget = null;
    p.faceYaw = Math.atan2(to.x - p.pos.x, to.z - p.pos.z);
    const g = this.game;
    g.audio.swing();
    g.audio.giant('shriek', this.def.height, p.pos.x, p.pos.z, 1.6);
    g.rings.spawn(p.pos.x, p.pos.y + 0.2, p.pos.z, this.def.height * 0.9, 0xff4a3a, 0.4);
    v.set(p.pos.x, p.pos.y + 0.6, p.pos.z);
    g.smoke.burst(v, 12, 9, 1.4, 0xa39a86, this.def.radius, 1.2, 2.5, 1.5);
    return true;
  }

  /** Atlayışın bir karesi: yay boyunca ilerler, tepeden hedefin ensesine iner. */
  stepLeap(dt: number, p: Player) {
    const l = this.leap!;
    const g = this.game;
    const H = this.def.height;
    l.t += dt;
    const u = Math.min(1, l.t / l.dur);
    if (l.gi && l.gi.alive) {
      // Hedef yürürse yay onu izler; ağız ensenin arkasına gelir.
      l.gi.napeWorld(l.to);
      const dx = l.to.x - l.from.x;
      const dz = l.to.z - l.from.z;
      const n = Math.hypot(dx, dz) || 1;
      l.to.x -= (dx / n) * H * 0.3;
      l.to.z -= (dz / n) * H * 0.3;
      l.to.y = Math.max(g.world.heightAt(l.to.x, l.to.z), l.to.y - H * 0.55);
    }
    const px = p.pos.x;
    const py = p.pos.y;
    const pz = p.pos.z;
    p.pos.x = l.from.x + (l.to.x - l.from.x) * u;
    p.pos.z = l.from.z + (l.to.z - l.from.z) * u;
    p.pos.y = Math.max(g.world.heightAt(p.pos.x, p.pos.z), leapHeight(l.from.y, l.to.y, l.rise, u));
    if (dt > 0) p.vel.set((p.pos.x - px) / dt, (p.pos.y - py) / dt, (p.pos.z - pz) / dt);
    if (Math.random() < 0.6) g.particles.emit(p.pos.x, p.pos.y + H * 0.4, p.pos.z, 0, 0, 0, 0.5, this.def.color, 0, 0.8, 0);
    // Sura çarparsa atlayış orada biter ve düşer.
    if (p.pos.y < CFG.world.wallH - 0.6 && wallPush(p.pos, Math.max(this.def.radius, H * 0.24), p.pos.y)) {
      this.leap = null;
      p.vel.set(0, Math.min(0, p.vel.y), 0);
      this.jumped = true;
      return;
    }
    if (u < 1) return;
    this.leap = null;
    if (!l.gi) {
      // Boş yere atlayış: indiği yeri ezer.
      p.vel.set(0, -12, 0);
      this.jumped = true;
      return;
    }
    this.landNape(p, l.gi);
  }

  /** Enseye varış: yarı yarıya tutar. Tutarsa sıradan dev ölür, ağır devin ense payından düşer; tutmazsa sekip savrulur. */
  private landNape(p: Player, gi: Giant) {
    const g = this.game;
    const back = p.faceYaw;
    this.jumped = false;
    this.biteT = CFG.titan.bite.time * 0.5;
    this.biteDone = true;
    this.biteVictim = null;
    if (gi.alive && napeHits(Math.random())) {
      gi.napeWorld(v);
      g.biteFx(v, back, this.def.height * 0.2 + 1, 0xff3a2a);
      g.audio.bite(1.2);
      g.shakeCam(1);
      const res = gi.napeBite(g, p.pos);
      g.hud.callout('ENSEYİ TUTTU');
      if (res === 'kill') g.meter.refund(CFG.titan.bite.refund);
      this.landed();
      this.gain('leap');
      p.vel.set(-Math.sin(back) * 9, 13, -Math.cos(back) * 9);
      return;
    }
    g.hud.callout('ISKA');
    g.audio.swing();
    g.audio.kick();
    gi.alert();
    v.set(p.pos.x, p.pos.y + this.def.height * 0.6, p.pos.z);
    g.smoke.burst(v, 6, 7, 1, 0xb0a894, 2, 1, 2, 1.4);
    const side = Math.random() < 0.5 ? -1 : 1;
    p.vel.set(-Math.sin(back) * 10 + Math.cos(back) * side * 12, 9, -Math.cos(back) * 10 - Math.sin(back) * side * 12);
  }

  /** Kanatlı form havada mı (kanatlar açık). */
  flying(p: Player) {
    return !!this.def.flight && !p.onGround && !this.emerging;
  }

  private updateBoulder(dt: number, p: Player) {
    const b = this.boulder;
    const ab = this.boulderAb;
    if (!b.visible || !ab) return;
    const g = this.game;
    this.boulderVel.y -= BOULDER_G * dt;
    b.position.addScaledVector(this.boulderVel, dt);
    if (ab.log) b.quaternion.setFromUnitVectors(LOG_UP, look.copy(this.boulderVel).normalize());
    else {
      b.rotation.x += dt * 5;
      b.rotation.z += dt * 3;
    }
    if (b.position.y > g.world.heightAt(b.position.x, b.position.z) + 1) return;
    // Çarpma: geniş alan hasarı; kaya her zırhı kırar.
    b.visible = false;
    this.boulderAb = null;
    this.hitArea(p, b.position.x, b.position.z, ab.radius, ab.dmg, true);
    if (ab.log) g.particles.burst(b.position, 50, 18, 1.6, 0x35603a, 4);
    g.audio.stomp();
    const dist = Math.hypot(b.position.x - p.pos.x, b.position.z - p.pos.z);
    g.shakeCam(Math.max(0.2, 1 - dist / 200));
    g.particles.burst(b.position, 70, 26, 1.4, 0xa39a86, 3, 3, 3, 1.8);
    g.rings.spawn(b.position.x, b.position.y, b.position.z, ab.radius * 1.5, 0xe0d4b8, 0.6);
    g.particles.burst(b.position, 30, 16, 0.9, this.def.color, 2);
  }

  animate(dt: number, p: Player, moving: boolean) {
    const b = this.body;
    const d = this.def;
    b.root.position.copy(p.pos);
    b.root.rotation.y = p.faceYaw;
    b.root.scale.setScalar(d.height * (this.emerging ? this.emergeScale() : 1));
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (moving && p.onGround) this.phase += d.crawl ? (hs * dt) / (d.height * 0.2) : (hs * dt * Math.PI * 2) / strideLength(hs, d.height);
    const stepNo = stepIndex(this.phase);
    if (stepNo !== this.stepNo) {
      this.stepNo = stepNo;
      if (moving && p.onGround && !this.emerging && !d.crawl) this.stepDust(p, (stepNo & 1) === 0);
    }
    const swing = moving && p.onGround ? Math.sin(this.phase) * 0.7 : 0;
    let aL = -swing * 0.6;
    let aR = swing * 0.6;
    let lL = swing;
    let lR = -swing;
    let tilt = Math.min(0.3, hs / 70);
    if (!p.onGround) {
      aL = aR = -2.6;
      lL = lR = 0.4;
      tilt = 0.25;
    }
    const air = this.flying(p);
    if (air && !this.leap) {
      // Uçuş: gövde öne yatık, kollar geride, bacaklar arkada uzanmış.
      tilt = this.flapping ? 0.75 : Math.min(1.15, 0.7 + hs / 60);
      aL = aR = 0.5;
      lL = lR = 0.3;
    }
    const baseLL = lL;
    const baseLR = lR;
    if (this.rushT > 0) {
      // Atılım: omuz önde, kollar geride.
      tilt = 0.55;
      aL = aR = 0.9;
    }
    let punchElbow: number | undefined;
    let guardElbowL: number | undefined;
    let guardElbowR: number | undefined;
    let inL = 0;
    let inR = 0;
    let kneeR: number | undefined;
    let tiltRate = 8;
    if (this.guarding) {
      // Gard: yumruklar çenenin önünde, dirsekler kapalı, çene göğüste, ayaklar biri önde.
      aL = aR = -1.15;
      guardElbowL = guardElbowR = -2.15;
      // Kollar kendi ekseninde içe döner: önkollar yüzün önünde birleşir.
      inL = 0.55;
      inR = -0.55;
      tilt = 0.14;
      if (!moving) {
        lL = -0.22;
        lR = 0.18;
      } else {
        lL *= 0.6;
        lR *= 0.6;
      }
    }
    if (this.punchT >= 0) {
      const t = this.punchT / this.punchDur;
      let a: number;
      if (this.finisher) {
        // Aparkat: kol aşağıdan yukarı savrulur, gövde arkaya yaslanır.
        a = t < 0.4 ? lerp(-0.6, 0.4, t / 0.4) : lerp(0.4, -2.5, Math.min(1, (t - 0.4) / 0.3));
        punchElbow = t < 0.4 ? -1.9 : -0.7;
        tilt = t < 0.4 ? 0.3 : -0.12;
        tiltRate = 16;
      } else if (this.guarding) {
        // Gardda kısa düz yumruk: gard yüksekliğinden çıkıp gard yüksekliğine döner.
        a = t < 0.45 ? lerp(-1.15, -1.62, t / 0.45) : lerp(-1.62, -1.15, (t - 0.45) / 0.55);
        punchElbow = t < 0.25 ? -2.1 : t < 0.7 ? -0.08 : -1.6;
        tilt = 0.2;
      } else {
        a = t < 0.45 ? lerp(0.9, -1.6, t / 0.45) : lerp(-1.6, -0.6, (t - 0.45) / 0.55);
        tilt = 0.25;
        // Kol önce bükülür, vuruş anında açılır.
        punchElbow = t < 0.3 ? -1.7 : -0.15;
      }
      if (this.punchArm > 0) {
        aR = a;
        inR = 0;
        guardElbowR = undefined;
      } else {
        aL = a;
        inL = 0;
        guardElbowL = undefined;
      }
    }
    if (this.kickT >= 0) {
      // Tekme: diz göğse çekilir, bacak ileri açılır, sonra geri toplanır; kollar dengeyi tutar.
      const t = this.kickT / this.kickDur;
      tiltRate = 16;
      lL = 0.12;
      aL = -0.7;
      aR = 0.5;
      if (t < 0.4) {
        lR = lerp(0, -1.35, t / 0.4);
        kneeR = 1.9;
        tilt = -0.1;
      } else if (t < 0.7) {
        lR = -1.6;
        kneeR = 0.04;
        tilt = -0.26;
      } else {
        lR = lerp(-1.6, 0, (t - 0.7) / 0.3);
        kneeR = 1.1;
        tilt = -0.1;
      }
    }
    let headX = this.guarding ? 0.22 : air ? -0.65 : 0;
    let jaw = 0;
    let kneeL: number | undefined;
    let wp: WallPose | null = null;
    const resting = !moving && p.onGround && !this.busy && !this.guarding;
    if (resting) {
      // Dinlenme: derin nefes alır, omuzlar inip kalkar, ensesinden buhar sızar.
      const br = Math.sin(performance.now() * 0.0016);
      tilt = 0.05 + br * 0.03;
      aL = 0.08 + br * 0.05;
      aR = 0.08 - br * 0.03;
      headX = 0.1 - br * 0.05;
      jaw = 0.08 + Math.max(0, -br) * 0.12;
      this.ventT -= dt;
      if (this.ventT <= 0) {
        this.ventT = 0.3;
        b.nape.getWorldPosition(v);
        this.game.particles.emit(v.x + (Math.random() - 0.5) * d.radius, v.y, v.z + (Math.random() - 0.5) * d.radius, 0, 1.5 + d.height * 0.05, 0, 1.8, 0x7c7c7c, 5, 1.4, 1.2);
      }
    }
    if (this.emerging) {
      tiltRate = 10;
      if (this.emergeT < EMERGE.rise) {
        // Yükseliş: kambur, baş önde, kollar sarkık; sonra doğrulur.
        const t = this.emergeT / EMERGE.rise;
        tilt = lerp(0.75, 0.2, t);
        headX = lerp(0.6, 0.1, t);
        aL = aR = lerp(0.7, 0.2, t);
        lL = lR = 0;
        jaw = 0.1;
      } else {
        // Kükreyiş: göğüs dışarı, baş geride, çene sonuna kadar açık, kollar geriye gerilmiş.
        const shiver = Math.sin(performance.now() * 0.06) * 0.03;
        tilt = -0.22 + shiver;
        headX = -0.6 + shiver;
        jaw = 1;
        aL = aR = 0.55;
        lL = -0.12;
        lR = 0.12;
      }
    } else if (p.mode === 'titan') {
      if (!this.def.hauler) this.updateSmoke(dt, p, resting); // Taşıyıcı buhar çıkarmaz
    }
    if (this.biteT >= 0) {
      // Isırık: baş geri çekilir, çene açılır; sonra gövde öne atılır ve çene kapanır.
      const t = this.biteT / CFG.titan.bite.time;
      tiltRate = 22;
      if (t < 0.4) {
        tilt = -0.18;
        headX = -0.5;
        jaw = 0.95;
        aL = aR = 0.7;
      } else {
        tilt = 0.6;
        headX = 0.3;
        jaw = t < 0.55 ? 0.95 : 0;
        aL = aR = 0.9;
        // Atılırken bir ayak öne basar, öbürü geride kalır.
        lL = -0.75;
        lR = 0.45;
      }
    }
    let armOut = 0;
    if (this.def.crawl && p.onGround && !this.emerging && this.punchT < 0 && this.biteT < 0 && this.kickT < 0 && !this.guarding) {
      // Dört ayak: gövde öne yatık, kollar ön bacak gibi yere basar, bacaklar karnın altında kırık.
      const sw = moving ? Math.sin(this.phase * 1.3) : 0;
      tilt = 1.1;
      tiltRate = 10;
      headX = -0.9;
      aL = -1.2 - sw * 0.7;
      aR = -1.2 + sw * 0.7;
      lL = -1.9 + sw * 0.5;
      lR = -1.9 - sw * 0.5;
      kneeR = 1.9;
    }
    if (this.def.erratic && moving && p.onGround && this.punchT < 0) {
      // Anormal: kollar gelişigüzel savrulur, gövde öne yatık, baş sallanır.
      aL = -1.4 + Math.sin(this.phase * 1.7) * 1.1;
      aR = 0.5 + Math.cos(this.phase * 1.3) * 1.2;
      tilt = 0.35 + Math.sin(this.phase * 0.9) * 0.1;
      headX = 0.2 + Math.sin(this.phase * 2.3) * 0.25;
      jaw = 0.6;
    }
    if (this.roarT > 0 && !this.emerging && this.biteT < 0) {
      const R = CFG.roar;
      const since = R.titan - this.roarT;
      tiltRate = 12;
      if (since < R.inhale) {
        // Nefes: gövde öne eğilir, omuzlar kalkar, baş göğse iner.
        tilt = 0.28;
        headX = 0.45;
        jaw = 0.15;
        aL = aR = 0.3;
      } else {
        // Kükreyiş: göğüs dışarı, baş geride, çene sonuna kadar açık, kollar iki yana gergin; gövde titrer.
        const sh = Math.sin(performance.now() * 0.05) * 0.035;
        tilt = -0.25 + sh;
        headX = -0.7 + sh;
        jaw = 1;
        aL = aR = 0.35;
        armOut = 0.85;
        lL = -0.2;
        lR = 0.2;
      }
    }
    // İnsansı duruş: başka bir hareket (yumruk, tekme, ısırık, gard, atılım, kükreme, çıkış) bacakları yönetmiyorsa uygulanır.
    const plain = p.onGround && !this.busy && !this.guarding && !this.emerging && this.roarT <= 0 && !d.crawl && lL === baseLL && lR === baseLR;
    const G = CFG.titanGait;
    if (p.onGround && this.wasAir) this.landT = 0;
    this.wasAir = !p.onGround;
    if (this.landT >= 0) {
      this.landT += dt / G.land;
      if (this.landT >= 1 || !p.onGround) this.landT = -1;
    }
    if (this.leap) {
      // Atlayış: önce toplanır, tepeyi aşınca pençeleri ve çenesi öne uzanır.
      const u = this.leap.t / this.leap.dur;
      tiltRate = 14;
      if (u < 0.5) {
        tilt = 0.45;
        headX = -0.5;
        aL = aR = 0.9;
        lL = lR = 0.55;
        kneeL = kneeR = 0.5;
        jaw = 0.3;
      } else {
        tilt = 0.85;
        headX = -0.7;
        aL = aR = -2.1;
        guardElbowL = guardElbowR = -0.5;
        lL = lR = -0.5;
        kneeL = kneeR = 1.5;
        jaw = 1;
      }
    }
    if (this.wall && this.wall.t >= 0) {
      // Sur kırma sahnesi: eller surda, bacak geriye gerilir, tekme iner.
      wp = wallPose(this.wall.t);
      const drop = wp.phase === 'press' || wp.phase === 'wind' ? armDrop(d.height) : 0;
      const shake = wp.push * Math.sin(performance.now() * 0.05) * 0.012;
      tilt = wp.tilt + shake;
      tiltRate = 16;
      headX = wp.head;
      jaw = wp.jaw;
      aL = aR = wp.arm + drop;
      guardElbowL = guardElbowR = wp.elbow;
      lL = wp.legL;
      lR = wp.legR;
      kneeL = wp.kneeL;
      kneeR = wp.kneeR;
    }
    let gaitKneeR: number | undefined;
    let gait: GaitPose | null = null;
    let bobY = 0;
    let rollZ = 0;
    let twistY = 0;
    let headY = 0;
    let leanTo = 0;
    const heavyK = Math.min(1, d.height / 14);
    // Bacaklar adım eğrilerini izler; yumruk atarken ve gardda yürürken de adımlar sürer, yalnızca kollar ayrılır.
    const legsFree = p.onGround && moving && !this.emerging && this.roarT <= 0 && !d.crawl && this.kickT < 0 && this.biteT < 0 && (this.guarding || (lL === baseLL && lR === baseLR));
    if (legsFree) {
      this.idleT = 0;
      const run = this.rushT > 0 ? 1 : runAmount(hs, d.height);
      gait = gaitPose(this.phase, run, Math.min(1, hs / (d.height * 0.16)));
      if (plain && !d.erratic) {
        aL = gait.armL;
        aR = gait.armR;
        guardElbowL = gait.elbowL;
        guardElbowR = gait.elbowR;
        armOut = 0.1;
        tilt = gait.lean;
      }
      // Ağırlık: gövde yük taşıyan bacağa yatar; iri form daha çok salınır.
      const heavy = 1 + heavyK * 0.5;
      gait.x *= heavy;
      gait.roll *= heavy;
      gait.chestRoll *= heavy;
      const rate = dt > 0 ? angDiff(p.faceYaw, this.prevYaw) / dt : 0;
      leanTo = Math.max(-G.lean, Math.min(G.lean, -rate * 0.07));
    } else if (plain && !moving) {
      // Dururken: ağırlığını bir bacaktan öbürüne verir, yük taşımayan diz gevşer, baş ağır ağır çevreyi tarar.
      this.idleT += dt;
      const sway = Math.sin(this.idleT * 0.45) * G.idleSway;
      rollZ = sway;
      twistY = noise1(this.idleT * 0.3) * 0.1;
      kneeL = 0.1 + Math.max(0, sway) * 6;
      gaitKneeR = 0.1 + Math.max(0, -sway) * 6;
      lL = 0.03;
      lR = -0.07;
      headY = Math.sin(this.idleT * 0.31) * G.idleLook;
      armOut = 0.1 + Math.sin(this.idleT * 1.3) * 0.03;
    }
    // Yumrukta omuzlar vuran kolun arkasından döner: önce geri çekilir, sonra savrulur.
    if (this.punchT >= 0) {
      const u = this.punchT / this.punchDur;
      const wind = u < 0.3 ? -(u / 0.3) * 0.32 : u < 0.55 ? lerp(-0.32, 0.5, (u - 0.3) / 0.25) : lerp(0.5, 0, (u - 0.55) / 0.45);
      twistY = this.punchArm > 0 ? wind : -wind;
    }
    if (plain && this.landT >= 0) {
      // İniş: dizler darbeyi karşılar, gövde öne çöker, kollar dengeye açılır.
      const c = landCrouch(this.landT);
      gait = null;
      lL = lR = -c * 0.55;
      kneeL = gaitKneeR = c * 1.2;
      tilt += c * 0.28;
      bobY = -c * G.landDip;
      aL = aR = lerp(aL, 0.5, c);
      armOut = Math.max(armOut, c * 0.35);
    }
    this.prevYaw = p.faceYaw;
    this.leanZ = lerp(this.leanZ, leanTo, 1 - Math.exp(-dt * 4));
    const k = 1 - Math.exp(-dt * 18);
    if (gait) {
      if (twistY) gait.chestYaw = twistY;
      applyGait(b, gait, k, { arms: false, bank: this.leanZ, lean: tilt - gait.lean });
    } else {
      settleHips(b, k, bobY);
      setTwist(b, twistY, rollZ + this.leanZ, k);
      setLean(b, tilt, 1 - Math.exp(-dt * tiltRate));
      b.legL.rotation.x = lerp(b.legL.rotation.x, lL, k);
      b.legR.rotation.x = lerp(b.legR.rotation.x, lR, k);
    }
    // Baş, omuzların dönüşünü dengeleyip ileri bakar.
    this.gaze = lerp(this.gaze, headY, 1 - Math.exp(-dt * 6));
    b.head.rotation.y = this.gaze - (b.tilt.rotation.y + b.chest.rotation.y) * 0.85;
    b.head.rotation.z = lerp(b.head.rotation.z, gait ? -(b.tilt.rotation.z + b.chest.rotation.z) * 0.8 : 0, k);
    b.armL.rotation.x = lerp(b.armL.rotation.x, aL, k);
    b.armR.rotation.x = lerp(b.armR.rotation.x, aR, k);
    // Kopan ayak: sağ baldır ve ayak yeniden çıkana dek görünmez.
    b.shinR.scale.setScalar(p.footOffT > 0 ? 0.001 : 1);
    b.head.rotation.x = lerp(b.head.rotation.x, headX, k);
    b.jaw.rotation.x = lerp(b.jaw.rotation.x, jaw, 1 - Math.exp(-dt * 26));
    // Yüz: saldırırken, kükrerken ve çıldırınca kaşlar çatılır; dinlenirken gevşer.
    const angry = this.berserk || this.busy || this.roarT > 0 || (this.emerging && this.emergeT > EMERGE.rise);
    setMood(b, angry ? 1.25 : p.footOffT > 0 || p.blindT > 0 ? -0.9 : resting ? b.mood * 0.6 : b.mood, 1 - Math.exp(-dt * 10));
    if (b.wings.length) {
      const open = air || this.leap ? 1 : this.emerging && this.emergeT > EMERGE.rise ? 1 : 0;
      this.wingT += dt * (this.flapping ? 11 : 2.2);
      setWings(b, open, Math.sin(this.wingT) * (this.flapping ? 1 : 0.16), 1 - Math.exp(-dt * 12));
    }
    b.armL.rotation.z = lerp(b.armL.rotation.z, -armOut, k);
    b.armR.rotation.z = lerp(b.armR.rotation.z, armOut, k);
    b.armL.rotation.y = lerp(b.armL.rotation.y, inL, k);
    b.armR.rotation.y = lerp(b.armR.rotation.y, inR, k);
    autoBend(b, k, {
      elbowL: this.punchArm > 0 ? guardElbowL : (punchElbow ?? guardElbowL),
      elbowR: this.punchArm > 0 ? (punchElbow ?? guardElbowR) : guardElbowR,
      kneeL: gait?.kneeL ?? kneeL,
      kneeR: gait?.kneeR ?? kneeR ?? gaitKneeR,
      ankleL: gait?.ankleL,
      ankleR: gait?.ankleR,
    });
  }
}
