import * as THREE from 'three';
import type { Game } from '../game';
import { CFG } from '../data/config';
import { angDiff, lerp, turnToward } from '../core/rng';
import type { Player } from '../player/player';
import { rollVoice, type IdleVoice } from '../core/audioMath';
import type { GiantSound } from '../core/audio';
import { DISTRICTS, inSafe, wallBetween, wallDist, wallPush, HALF_T } from '../world/layout';
import { pickMove, poundArc, poundHit, poundRadius, RAMPAGE } from '../systems/rampage';
import type { Tether } from '../world/crystals';
import { trunkR } from '../world/world';
import type { Tree } from '../world/forest';
import { animateCollapse, newCollapse, type Collapse } from './collapse';
import { pickMelee } from './attacks';
import { applyGait, autoBend, buildHumanoid, disposeHumanoid, rollFace, setLean, setMood, setTwist, setWings, settleHips, type HairStyle, type Humanoid } from './humanoid';
import type { GiantType } from './giantTypes';
import { FORMS, type Ability, type FormId, type TitanDef } from '../data/titans';
import { FORM_TRAITS, rollSize } from '../data/formTraits';
import { rollRare } from '../data/rareSkins';
import { WALL_HIT, wallPose } from '../systems/wallScene';
import { armDrop, standGap, wallCrumbs, wallFront, type WallFront } from '../world/wallFront';
import { ignoresTitan, LOW_REACH, lowArms } from './giantTypes';
import { buildLongBones, type LongBones } from './longBones';
import { gaitPose, HOP_LAND, hopPose, noise1, runAmount, stepIndex, strideLength, type GaitPose } from '../systems/gait';

export type GiantState = 'wander' | 'chase' | 'windup' | 'recover' | 'stunned' | 'downed' | 'rising' | 'leap' | 'grab' | 'rush' | 'guard' | 'climb' | 'held' | 'dead';
/** Dev formundaki oyuncunun vuruşunun nitelikleri: yakın dövüş mü (gard yalnızca buna işler), gardı kırar mı, ne kadar iter. */
export interface TitanHitOpts {
  /** Darbe oyuncudan değil, bir dev yıkıcıdan geldi: ölürse puan, XP ve seri kazandırmaz. */
  other?: boolean;
  melee?: boolean;
  guardBreak?: boolean;
  push?: number;
}
export type NapeResult = 'kill' | 'hit' | 'blocked' | 'dull' | 'none';
export type LegResult = 'down' | 'hit' | 'dull' | 'none';
export type EyeResult = 'blind' | 'blocked' | 'dull' | 'none';

const v = new THREE.Vector3();
const LEAP_G = 30;
const OBSTACLES = { trees: true, buildings: true };
/** Ağzın başa göre yeri (dev ağzından çıkan duman için). */
const MOUTH = new THREE.Vector3(0, 0.042, 0.085);

export class Giant {
  readonly body: Humanoid;
  readonly pos: THREE.Vector3;
  readonly h: number;
  readonly radius: number;
  readonly napeRadius: number;
  readonly legRadius: number;
  private _maxHp: number;
  get maxHp() {
    return this._maxHp;
  }
  yaw: number;
  state: GiantState = 'wander';
  stateT = 0;
  hp: number;
  slowT = 0;
  marked = false;
  gone = false;
  home: THREE.Vector3 | null = null;
  /** Hikâye görevinin doğurduğu devlerin etiketi. */
  tag = '';
  /** Şehre girebilir mi (Büyük Baskın'da surun içinde dövüşen dev). */
  townFree = false;
  /** Baskın senaryosu: dev surun (x, z) noktasına koşar, tırmanır ve tepesinde bekler. */
  perch: { x: number; z: number; top: number; phase: 'run' | 'up' | 'top' } | null = null;
  /** Hasar almaz (surun tepesinde beklerken). */
  immune = false;
  /** Oyuncu uzaklaşsa da kaldırılmaz (bölüm sonu devleri). */
  persistent = false;
  private attackCd = 0;
  private leapCd = 2;
  private attackKind: 'swipe' | 'stomp' | 'grab' | 'throw' | 'bite' | 'kick' | 'smash' | 'charge' | 'boulder' | 'shard' | 'command' | 'power' | 'wallkick' | 'dive' | 'pound' | 'hurl' | 'bash' = 'swipe';
  /** Kapaklanma: avının üstüne boylu boyunca atılır; bekleme süresi ve yerde kalma süresi (0: türün kendi süresi). */
  private diveCd = 4 + Math.random() * 8;
  private downFor = 0;
  /** Canavar Dev'in yeniden kükremesine kalan süre. */
  private commandCd = 8;
  /** Canavar Dev'in buyruğu altında kalan süre: avına koşar, hızlanır, kolay vazgeçmez. */
  commandT = 0;
  private readonly handsV = new THREE.Vector3();
  /** Tırmanıcının sarıldığı dev ağaç. */
  private climbTree: Tree | null = null;
  /** Toslayanın yeniden toslamasına kalan süre. */
  private chargeCd = 3;
  /**
   * Baskın: devin yürüdüğü hedef ve varınca yıktığı yer. `siege` ise hedef surdur (yıkıcı).
   * Avı yakındaysa ona saldırır, uzaklaşınca hedefine döner.
   */
  raid: { x: number; z: number; r: number; siege: boolean; march?: boolean; focus?: boolean } | null = null;
  /** Sura toslayışı sürüyor: sura değdiği an gedik açılır. */
  breaching = false;
  /** Anormal: ani yön değiştirme ve birden hızlanma zamanlayıcıları. */
  private jinkT = 0;
  private jinkSign = 1;
  private burstT = 0;
  /** Dev yıkıcı: sura takıldığından beri geçen süre ve buharın sıradaki yakışına kalan süre. */
  private wallBlockT = 0;
  private auraT = 0;
  /** Dev yıkıcı: avı gözünün önünde ne kadar süredir görüyor. */
  private seenT = 0;
  /** Kristal Dev'in kozası ve kablosu. */
  private tether: Tether | null = null;
  /** Kükreyiş: kalan süre ve sıradaki ses halkasına kalan süre (gövde kükreme duruşunda kalır). */
  roarT = 0;
  private roarRingT = 0;
  /** İşaret fişeği: yandığı yer ve kalan süre; o sürece dev oraya yürür (av çok yakına gelmedikçe). */
  private lureX = 0;
  private lureZ = 0;
  lureT = 0;
  /** Kolları kesildi: yeniden çıkana dek kalan süre; o sürece yakalayamaz, vuramaz, kaya atamaz. */
  armlessT = 0;
  /** Dost dönüşümcü (Taç Soyu): oyuncunun yanında düşman devlerle savaşır; `allyT` sn sonra buharlaşır. */
  ally = false;
  /** Yenilmiş dönüşümcünün gövdesi oyuncunun devi tarafından yendi mi. */
  eaten = false;
  allyT = 0;
  private allyTarget: Giant | null = null;
  /** Çakılma: bekleme süresi, şu an havada mı, ineceği yer; avı yokken mi sıçradı. */
  private poundCd = 3 + Math.random() * 6;
  private pounding = false;
  private readonly poundAt = new THREE.Vector3();
  private wildAct = false;
  private markT = 0;
  /** Ağaç fırlatma ve ev yumruklama: ortak bekleme, sökülecek ağaç, sıradaki bakışa kalan süre. */
  private throwCd = 4 + Math.random() * 8;
  private tree: Tree | null = null;
  private scanT = 0;
  /** Havada kesilen sıçrayıştan sonra düşüş hızı. */
  private fallV = 0;
  /** Çömelme (0..1): sıçramadan önce ve çakılınca. */
  private squatK = 0;
  /** Yürürken evleri ezip geçmesinin bir sonraki denetimine kalan süre. */
  private trampleT = Math.random() * 0.3;
  /** Fırlatıldı: yere çarpınca devrilir. */
  private thrown = false;
  /** Gözleri kesildi: iyileşene dek kalan süre (sn). Körken avını yalnızca çok yakından sezer. */
  blindT = 0;
  readonly eyeRadius: number;
  /** Dev formundaki oyuncunun yumruğuna gard alma olasılığı, gardın süresi ve yeniden gard için bekleme. */
  private guardChance = 0;
  private guardDur = 0;
  private guardCd = 0;
  /** Türünün olağan boyundan iri doğdu. */
  readonly big: boolean = false;
  /** Düşman dönüşümcünün formu (sıradan devlerde null). */
  readonly form: TitanDef | null;
  /** Dönüşümcünün sıradaki gücü ve bekleme süresi. */
  private power: Ability | null = null;
  private powerCd = 5;
  private buffT = 0;
  private rushSpeed = 0;
  private rushTime = 0;
  private rushHit = false;
  /** Doğuş sahnesi: gövde buharın içinden büyür, sonra kükrer (dönüşümcüler). */
  private introT = 0;
  private smokeT = 0;
  private lookYaw = 0;
  /** Darbe alınca gövdenin bir an parlaması için kalan süre. */
  private flashT = 0;
  private screamed = false;
  private screamT = 0;
  /** Yakalanan oyuncuyu ağza götürme süresi (sn). */
  readonly eatTime: number;
  private readonly grabChance: number;
  /** Koruyucu Dev'in kemik gövdesi (yalnızca onda). */
  long: LongBones | null = null;
  /** Bu dev Koruyucu Dev'in güvertesinde mi: yere değil göğüs tablasına basar, kenarından taşmaz. */
  deck: LongBones | null = null;
  /** Yürüyüş kolundaki yeri: avı uzaktayken buraya yürür, `yaw` yönüne bakar; `speed` kolun hızı (m/sn). */
  slot: { x: number; z: number; yaw: number; speed: number } | null = null;
  private stunDur = 0;
  private phase = Math.random() * 6;
  private wanderYaw = Math.random() * 6.28;
  private wanderT = 0;
  /** Durup etrafına bakma: kalan ve toplam süre. */
  private lookT = 0;
  private lookDur = 0;
  /** Yerinde dönüş: yeni yönüne dönene dek yürümez, ayaklarını yerinde basar. */
  private pivot = false;
  private turning = false;
  /** Tepinme: kalan sıçrayış sayısı, sürmekte olan sıçrayışın zamanı (0..1) ve bir sonrakine kalan bekleme. */
  hopN = 0;
  private hopT = 0;
  private hopCd = 4 + Math.random() * 8;
  private prevYaw = 0;
  private leanZ = 0;
  private leapHit = false;
  private steamT = 0;
  private readonly vel = new THREE.Vector3();
  private moving = false;
  private avoidT = 0;
  private avoidSign = 1;
  private lying = false;
  /** Bu devin kendine özgü sesi ve bir sonraki ses çıkarışına kalan süre. */
  readonly voice: IdleVoice = rollVoice(Math.random(), Math.random());
  private talkT = 1 + Math.random() * 8;
  private stepNo = 0;
  /** Son yürüyüş hızı (m/sn), yürüyüş pozunun ağırlığı ve ava uzanan kolların ağırlığı (0..1). */
  private pace = 0;
  private gaitW = 0;
  private reachW = 0;
  private gaze = 0;
  private impacted = false;
  private fallDir: 1 | -1 = 1;
  /** İskelet bırakıldı mı; eriyen gövdenin buhar sayacı. */
  private boned = false;
  private meltT = 0;
  private fall: Collapse = newCollapse(1);
  private napeCuts: number;
  private legCuts: number;
  private avoidLen = 1.2;
  private sinceAvoid = 99;

  constructor(
    readonly type: GiantType,
    x: number,
    z: number,
    private readonly game: Game,
    form: TitanDef | null = null,
  ) {
    const r = Math.random;
    const P = CFG.giantPower;
    this.form = form;
    let h = lerp(type.minH, type.maxH, r() * r() * 0.6 + r() * 0.4);
    // Dönüşümcüler ve bölüm sonu devleri de hep aynı boyda değildir.
    if (form) h = type.maxH * rollSize(FORM_TRAITS[form.id].size, r(), r());
    else if (type.kind === 'boss') h = lerp(type.minH, type.maxH, r());
    // Küçük türler (tırmanıcı, sürü) iri doğmaz.
    else if (!type.crawl && !type.climber && !type.pack && r() < P.bigChance) {
      h *= lerp(P.big[0], P.big[1], r());
      this.big = true;
    }
    // Sıradan devlerin huyu ve duruşu zarla belirlenir (bölüm sonu devleri, dönüşümcüler ve sürünenler hariç).
    if (!form && type.kind !== 'boss' && !type.crawl && !type.climber && !type.flies && !type.snapsHook) {
      const G = CFG.gait;
      const roll = r();
      this.gait = roll < G.stalk ? 'stalk' : roll < G.stalk + G.rush ? 'rush' : roll < G.stalk + G.rush + G.slow ? 'slow' : roll < G.stalk + G.rush + G.slow + G.fast ? 'fast' : 'plain';
      this.stalkT = lerp(G.stalkT[0], G.stalkT[1], r());
      this.sitting = !type.pack && !type.erratic && type.kind !== 'runner' && r() < G.sit;
      this.lyingDown = this.sitting && r() < CFG.mood.lie;
      const mr = r();
      if (!type.erratic && !type.screamer) this.mood = mr < CFG.mood.calm ? 'calm' : mr < CFG.mood.calm + CFG.mood.watch ? 'watch' : '';
    }
    // Oyuncu dev formundayken doğan anormaller çok daha iridir.
    if (type.kind === 'abnormal' && game.player?.mode === 'titan') h *= P.abnormalTitan;
    this.h = h;
    const like = type.asForm ? FORMS[type.asForm] : null;
    if (type.long) {
      const built = buildLongBones(this.h);
      this.body = built.body;
      this.long = built.long;
    } else if (like) {
      // Dev yıkıcı: oyuncunun dönüştüğü formun gövdesinin aynısı; ensesi işaretli, istenirse saçlı.
      this.body = buildHumanoid(this.h, { ...like.palette, nape: 0xc2372f, ...(type.hair ? { hair: type.hair.color, hairStyle: type.hair.style } : null) }, { ...like.opts, ...type.look });
    } else if (form) {
      // Dönüşümcü: oyuncunun girebildiği formun gövdesi; ensesi işaretli.
      const rare = rollRare(form.id, r());
      this.body = buildHumanoid(this.h, { ...form.palette, ...rare?.palette, nape: 0xc2372f }, { ...form.opts, ...rare?.opts });
      this.introT = 2.8;
    } else {
      // Ten rengi her devde biraz farklı; bazıları şişman, bazıları sıska; kol boyu da değişir.
      const skin = new THREE.Color(type.skins[Math.floor(r() * type.skins.length)]).offsetHSL((r() - 0.5) * 0.03, (r() - 0.5) * 0.12, (r() - 0.5) * 0.08).getHex();
      const hairRoll = r();
      const bald = type.hairChance !== undefined ? hairRoll >= type.hairChance : hairRoll < 0.3;
      const hairStyle: HairStyle = type.hair ? type.hair.style : type.plating || type.fur || bald ? 'none' : (type.hairChance !== undefined ? hairRoll < type.hairChance * 0.5 : hairRoll < 0.75) ? 'short' : 'long';
      // Saç renkleri: kara, kahve, kumral, kır ve sarı; sakal saçla aynı renktedir (kel devler de sakallı olabilir).
      const hairColors = [0x2a2220, 0x4a3524, 0x6b5a48, 0x8a8478, 0xd9b860, 0xe6cc7a, 0xc9a04a];
      const hairColor = hairColors[Math.floor(r() * hairColors.length)];
      const beardRoll = r();
      const bearded = !type.plating && !type.fur && !type.hair && type.kind !== 'boss' && type.kind !== 'dummy' && !type.sightless && beardRoll < (bald ? 0.4 : 0.25);
      const fat = !type.armored && type.kind !== 'runner' && r() < 0.28;
      this.body = buildHumanoid(
        this.h,
        {
          skin,
          top: skin,
          legs: skin,
          hair: type.hair ? type.hair.color : hairStyle === 'none' ? undefined : hairColor,
          hairStyle,
          nape: 0xc2372f,
          eye: 0x1a1210,
        },
        {
          style: 'giant',
          bulk: lerp(type.bulk[0], type.bulk[1], r()) * (fat ? 1.12 : 1),
          head: lerp(type.head[0], type.head[1], r()),
          arm: type.arm * lerp(0.92, 1.14, r()),
          // Plaka zırhlı dev, sıradan zırh plakaları yerine baştan aşağı metal giyer.
          armor: type.armored && !type.plating,
          plating: type.plating,
          fur: type.fur,
          beard: bearded ? { color: hairColor, long: beardRoll < 0.1 } : undefined,
          horns: type.horns,
          face: type.face ?? (type.screamer ? 1 : rollFace(r())),
          belly: fat && !type.colossal ? 0.4 + r() * 0.6 : 0,
          ...type.look,
        },
      );
    }
    this.pos = this.body.root.position;
    this.pos.set(x, game.world.heightAt(x, z), z);
    this.yaw = r() * 6.28;
    this.radius = this.h * 0.14;
    this.napeRadius = this.h * 0.05 + 0.45;
    this.legRadius = this.h * 0.08 + 0.6;
    this.eyeRadius = this.h * 0.03 + 0.5;
    this._maxHp = (type.hpBase + type.hpPerM * this.h) * (form ? 1 : P.hp) * (this.big ? 1.6 : 1);
    this.hp = this.maxHp;
    this.legCuts = type.legCuts;
    this.napeCuts = type.napeCuts;
    this.eatTime = CFG.grab.eatBase + CFG.grab.eatPerM * this.h;
    // Büyük devler daha sık yakalar; bölüm sonu devi yakalamaz.
    this.grabChance = type.kind === 'boss' || form || type.crawl || this.h < CFG.grab.minHeight || this.h >= CFG.maim.noGrabH ? 0 : Math.min(0.85, 0.3 + (this.h - CFG.grab.minHeight) * 0.07);
    // Gard: sürünenler alamaz; ağır devler ve zırhlılar sık, çevikler seyrek alır.
    const GG = CFG.giantGuard;
    const k = type.kind;
    this.guardChance = type.crawl ? 0 : this.heavy ? GG.heavy : type.armored ? GG.armored : k === 'runner' || k === 'leaper' || k === 'screamer' || k === 'pack' || k === 'climber' ? GG.fast : GG.normal;
    if (this.big && this.guardChance > 0) this.guardChance += 0.1;
    this.body.root.traverse((o) => (o.userData.giant = this));
    game.scene.add(this.body.root);
    if (type.flies) {
      this.airborne = true;
      this.alt = type.flies.alt * (0.6 + r() * 0.4);
      this.pos.y += this.alt;
    }
  }

  // ---------------------------------------------------------------- uçuş
  /** Kanatlı anormal: yerden yüksekliği (m), havada mı ve bu evrenin kalan süresi. */
  alt = 0;
  private airborne = false;
  private flyT = 3;
  private wingT = Math.random() * 6;

  /** Yüksekten süzülür, avına yaklaşınca dalar; bir süre yerde savaşıp yeniden havalanır. Sersemleyince düşer. */
  private fly(dt: number, game: Game, dist: number) {
    const F = this.type.flies!;
    const down = this.state === 'downed' || this.state === 'stunned' || this.state === 'rising' || this.state === 'held' || this.state === 'grab';
    const free = this.state === 'wander' || this.state === 'chase';
    this.flyT -= dt;
    if (down) {
      this.airborne = false;
      this.flyT = Math.max(this.flyT, 1.5);
    } else if (this.airborne) {
      const P = this.type.pounds;
      if (this.state === 'chase' && P && this.flyT <= 0 && this.poundCd <= 0 && dist < P.reach && this.canLand(game.player.pos.x, game.player.pos.z)) {
        // Kanatlarını toplayıp gökten avının üstüne çakılır.
        const p = game.player;
        this.flyT = F.ground;
        this.wildAct = false;
        this.say('shriek', 2);
        this.launch(p.pos.x + p.vel.x * 0.8, p.pos.z + p.vel.z * 0.8, 6);
        return;
      }
      if (this.state === 'chase' && dist < 42 && this.flyT <= 0) {
        // Dalış: kanatlarını toplayıp avının üstüne iner.
        this.airborne = false;
        this.flyT = F.ground;
        this.say('shriek', 1.8);
      }
    } else if (free && this.flyT <= 0) {
      this.airborne = true;
      this.flyT = F.air;
      this.say('growl', 1.2);
      v.set(this.pos.x, this.pos.y + 0.5, this.pos.z);
      game.smoke.burst(v, 8, 9, 1.4, 0xa39a86, this.radius, 1, 2.5, 1.5);
    }
    const before = this.alt;
    if (this.airborne) this.alt = Math.min(F.alt, this.alt + 11 * dt);
    else this.alt = Math.max(0, this.alt - (down ? 30 : 20) * dt);
    if (before > 0 && this.alt === 0) {
      this.pos.y = game.world.heightAt(this.pos.x, this.pos.z);
      if (down) {
        game.audio.stomp(0.6);
        game.shakeCam(Math.max(0, 0.6 - dist / 90));
      } else this.crash(game, 0.7);
    }
    if (this.alt > 2.5) {
      // Havadayken vuramaz.
      this.attackCd = Math.max(this.attackCd, 0.15);
      this.leapCd = Math.max(this.leapCd, 1);
      this.diveCd = Math.max(this.diveCd, 1);
    }
  }

  // ---------------------------------------------------------------- yıkıp dökme
  /** (x, z)'ye çakılabilir mi: arada sur yok, güvenli bölge değil. */
  private canLand(x: number, z: number) {
    return !inSafe(x, z, 14) && wallDist(x, z) > HALF_T + 6 && !wallBetween(this.pos.x, this.pos.z, x, z, this.pos.y + 2);
  }

  /** Çömelir: birazdan (x, z)'ye sıçrayacak. */
  private startPound(x: number, z: number, wild: boolean) {
    this.poundAt.set(x, 0, z);
    this.wildAct = wild;
    this.attackKind = 'pound';
    this.setState('windup');
    this.say('growl', 1.8);
  }

  /** Göğe fırlar: `rise` m tepeden geçip (x, z)'ye çakılacak yayı kurar. */
  private launch(x: number, z: number, rise: number) {
    const ty = this.game.world.heightAt(x, z);
    const a = poundArc(x - this.pos.x, z - this.pos.z, ty - this.pos.y, rise, LEAP_G);
    this.poundAt.set(x, ty, z);
    this.vel.set(a.vx, a.vy, a.vz);
    if (Math.hypot(a.vx, a.vz) > 0.5) this.yaw = Math.atan2(a.vx, a.vz);
    const C = this.type.pounds?.cd ?? [9, 15];
    this.poundCd = C[0] + Math.random() * (C[1] - C[0]);
    this.airborne = false;
    this.alt = 0;
    this.leapHit = false;
    this.attackKind = 'pound';
    this.setState('leap');
    this.pounding = true;
    this.markT = 0;
  }

  /** Ara sahnede: buyrulan yere sıçrayıp çakılır. */
  perform(x: number, z: number, rise: number) {
    if (!this.alive || this.state === 'leap') return;
    this.wildAct = true;
    this.say('shriek', 2);
    this.launch(x, z, rise);
  }

  /**
   * Çakıldı: çevresindeki evler, yapılar ve ağaçlar kırılır, yer çatlar, taş toprak savrulur;
   * yakındaki av ortadan kenara azalan bir darbe yer. `k` gücü ve alanı kısar.
   */
  private crash(game: Game, k = 1) {
    const p = game.player;
    const r = poundRadius(this.h) * k;
    const { x, y, z } = this.pos;
    const d = Math.hypot(p.pos.x - x, p.pos.z - z);
    const dmg = (this.type.dmg + this.h) * CFG.giantPower.dmg;
    const broke = game.demolition.rampage(x, z, r * 0.85, this.pos, 8);
    game.rings.spawn(x, y, z, r * 1.5, 0xe0d4b8, 0.6);
    // Ara sahnede görüntü kameraya, oyunda oyuncuya göre seçilir.
    const eye = game.cinema.active ? game.camera.position : p.pos;
    const e = Math.hypot(eye.x - x, eye.z - z);
    if (e < 320) {
      game.blasts.dustRing(x, z, this.radius, 9 + this.h * 0.6);
      game.decals.add('crack', x, z, r * 1.7, 45);
      v.set(x, y + 1, z);
      game.smoke.burst(v, 12, 12, 2, 0xa39a86, r * 0.5, 1.5, 4 + this.h * 0.25, 1.7);
      game.particles.burst(v, 46, 22, 1.2, 0x8c8272, r * 0.4, -10);
      game.audio.stomp(Math.max(0.3, 1.5 * k * (1 - e / 340)));
    }
    game.shakeCam(Math.max(0, 1.3 * k - d / 110));
    // Kopan taşlar avına doğru savrulur.
    if (!p.dead && d < 80 && d > r * 0.5) {
      v.set(x, y + 2, z);
      game.boulders.spray(v, p.pos.x + p.vel.x * 0.5, p.pos.z + p.vel.z * 0.5, broke > 0 ? 9 : 4, 13, dmg * 0.12, game);
    }
    const hit = poundHit(d - (p.mode === 'titan' ? p.titan.def.radius : 0), p.pos.y - y, this.h);
    if (hit > 0 && !p.dead) this.hurt(p, dmg * 1.25 * hit * k, this.pos, 22);
  }

  /** Avı uzaktayken: üstüne sıçrar, ağaç söküp fırlatır ya da yanındaki evi yumruklayıp molozunu savurur. */
  private tryRampage(game: Game, dist: number, dy: number, armed: boolean) {
    const T = this.type;
    if (this.attackCd > 0 || this.scanT > 0 || (this.poundCd > 0 && this.throwCd > 0)) return false;
    const p = game.player;
    if (this.raid || this.form || T.colossal || T.shepherd || (this.lowArms && p.mode !== 'titan' && dy >= LOW_REACH) || T.kind === 'dummy' || game.raid.active || game.trials.active) return false;
    this.scanT = 0.25;
    const { x, z } = this.pos;
    const hands = armed && this.throwCd <= 0 && !T.crawl;
    const tree = hands && !T.thrower && this.h >= RAMPAGE.hurl.minH ? game.world.nearestTree(x, z, this.h * 0.5 + 6) : null;
    const house = hands ? game.world.housesNear(x, z, this.h * 0.5 + 2)[0] : undefined;
    const tx = p.pos.x + p.vel.x * 0.9;
    const tz = p.pos.z + p.vel.z * 0.9;
    const move = pickMove({ h: this.h, dist, dy, pound: T.pounds?.reach ?? 0, poundReady: this.poundCd <= 0 && this.canLand(tx, tz), throwReady: hands, tree: tree !== null, house: house !== undefined });
    if (!move) return false;
    if (move === 'pound') {
      this.startPound(tx, tz, false);
      return true;
    }
    const C = move === 'hurl' ? RAMPAGE.hurl.cd : RAMPAGE.bash.cd;
    this.throwCd = C[0] + Math.random() * (C[1] - C[0]);
    if (move === 'hurl') this.tree = tree;
    else this.poundAt.set((house!.minX + house!.maxX) / 2, 0, (house!.minZ + house!.maxZ) / 2);
    this.attackKind = move;
    this.setState('windup');
    this.say('grunt', 1.8);
    return true;
  }

  /** Boşta gezen anormal: yakınındaki bir evin ya da ağacın üstüne sıçrar. */
  private wildSmash(game: Game, dist: number) {
    const P = this.type.pounds;
    if (!P?.wild || this.poundCd > 0) return false;
    this.poundCd = 3;
    if (dist > RAMPAGE.wild.seen || this.sits || game.raid.active || game.trials.active) return false;
    const { x, z } = this.pos;
    const R = RAMPAGE.wild.look;
    const homes = game.world.housesNear(x, z, R).filter((b) => !b.town);
    const b = homes[Math.floor(Math.random() * homes.length)];
    const a = Math.random() * 6.28;
    const t = b ? null : game.world.nearestTree(x + Math.sin(a) * 26, z + Math.cos(a) * 26, 30);
    const tx = b ? (b.minX + b.maxX) / 2 : t?.x;
    const tz = b ? (b.minZ + b.maxZ) / 2 : t?.z;
    if (tx === undefined || tz === undefined || !this.canLand(tx, tz)) return false;
    if (this.alt > 2) {
      this.wildAct = true;
      this.flyT = this.type.flies?.ground ?? 5;
      this.say('shriek', 1.6);
      this.launch(tx, tz, 6);
    } else this.startPound(tx, tz, true);
    return true;
  }

  // ---------------------------------------------------------------- kanca koparma
  private yankT = 0;
  private warned = false;

  /** Üstüne saplanan kancayı yakalayıp koparır ve avına atılır. */
  snapHook() {
    this.yankT = 0.45;
    this.provoked = true;
    this.attackCd = Math.min(this.attackCd, 0.4);
    this.say('shriek', 2);
    if (this.state === 'wander') this.setState('chase');
  }

  // ---------------------------------------------------------------- sur kırma sahnesi
  /** Sura dayanmış yıkıcının önündeki sur: önce elleriyle bastırır, sonra bacağını gerip tekmeler. */
  private wallScene: WallFront | null = null;
  private crumbT = 0;

  /** Sahnenin şu anki zamanı; sahne yoksa null. */
  private get sceneT() {
    if (!this.wallScene) return null;
    return this.state === 'windup' ? this.stateT : WALL_HIT + this.stateT;
  }

  /** Sahne sürerken gövde surdan el uzunluğu kadar açıkta durur, ellerin altından kırıntılar dökülür. */
  private playWall(dt: number, game: Game) {
    const f = wallFront(this.pos.x, this.pos.z, this.h * 1.2, false);
    if (f) {
      const step = Math.max(-1, Math.min(1, f.gap - standGap(this.h))) * this.h * 0.16 * dt;
      this.pos.x += Math.sin(f.yaw) * step;
      this.pos.z += Math.cos(f.yaw) * step;
      this.wallScene = f;
    }
    const q = wallPose(this.stateT);
    this.crumbT -= dt;
    if (q.push > 0.05 && this.crumbT <= 0) {
      this.crumbT = 0.07;
      wallCrumbs(game, this.body, this.wallScene!.yaw, this.h, q.push);
      if (Math.random() < 0.12) game.audio.crumble(this.pos.x, this.pos.z, 0.6);
    }
  }

  /** Yönü kilitli, hızlı bir koşuyla (x, z)'ye toslar; sura değerse gedik açar. */
  charge(x: number, z: number, speed: number) {
    const d = Math.hypot(x - this.pos.x, z - this.pos.z);
    this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z);
    this.rushSpeed = speed;
    this.rushTime = d / speed + 1.5;
    this.rushHit = false;
    this.breaching = true;
    this.raid = null;
    this.setState('rush');
  }

  /** Dev formundaki oyuncu önünde yumruk savurdu: dev belli bir olasılıkla gardını alır. */
  threat(game: Game) {
    if (!this.alive || this.guardCd > 0 || this.guardChance <= 0 || game.player.mode !== 'titan') return;
    if (this.state !== 'chase' && this.state !== 'recover') return;
    this.guardCd = 0.6; // aynı seride her yumrukta yeniden zar atılmasın
    if (Math.random() >= this.guardChance) return;
    const G = CFG.giantGuard;
    this.guardDur = G.dur[0] + Math.random() * (G.dur[1] - G.dur[0]);
    this.guardCd = this.guardDur + G.cd[0] + Math.random() * (G.cd[1] - G.cd[0]);
    this.setState('guard');
  }

  /** Gardda mı ve darbe önden mi geliyor. */
  private guardsFrom(from: THREE.Vector3) {
    return this.state === 'guard' && Math.abs(angDiff(Math.atan2(from.x - this.pos.x, from.z - this.pos.z), this.yaw)) < 1.6;
  }

  get alive() {
    return this.state !== 'dead';
  }

  /** Kükreyişi başlatır: `t` sn sürer; gövde kükreme duruşuna geçer, ağızdan buhar ve ses halkaları yayılır. */
  roar(game: Game, t: number) {
    this.roarT = t;
    game.audio.giantRoar(this.h, this.pos.x, this.pos.z, !!this.type.shepherd || this.form?.id === 'coban');
    this.roarRingT = 0;
    const d = Math.hypot(game.player.pos.x - this.pos.x, game.player.pos.z - this.pos.z);
    game.shakeCam(Math.max(0, 1 - d / (this.h * 12)));
  }

  /** Kükreyişin efektleri: ağızdan öne fışkıran buhar, yayılan ses halkaları, ayakların çevresinde kalkan toz. */
  private roarFx(dt: number, game: Game) {
    this.roarT -= dt;
    const fx = Math.sin(this.yaw + this.lookYaw);
    const fz = Math.cos(this.yaw + this.lookYaw);
    this.body.jaw.getWorldPosition(v);
    v.x += fx * this.h * 0.04;
    v.z += fz * this.h * 0.04;
    for (let i = 0; i < 2; i++) {
      const sp = 6 + this.h * 0.6;
      game.particles.emit(v.x, v.y, v.z, fx * sp + (Math.random() - 0.5) * 4, 1 + Math.random() * 3, fz * sp + (Math.random() - 0.5) * 4, 0.7, 0xece6da, 0, 0.6 + this.h * 0.05, 0.4);
    }
    this.roarRingT -= dt;
    if (this.roarRingT <= 0) {
      this.roarRingT = 0.28;
      game.rings.spawn(v.x, v.y, v.z, this.h * 1.6 + 8, 0xfff0d8, 0.45);
      game.rings.spawn(this.pos.x, this.pos.y + 0.3, this.pos.z, this.h * 1.2 + 6, 0xb8ab92, 0.6);
      game.smoke.burst(v.set(this.pos.x, this.pos.y + 0.5, this.pos.z), 6, 6 + this.h * 0.3, 1.4, 0xa39a86, this.h * 0.3, 1, 2 + this.h * 0.15, 1.6);
      const d = Math.hypot(game.player.pos.x - this.pos.x, game.player.pos.z - this.pos.z);
      game.shakeCam(Math.max(0, 0.6 - d / (this.h * 14)));
    }
  }

  /** İşaret fişeğinin yandığı yere yönelir. */
  lureTo(x: number, z: number, t: number) {
    if (!this.alive || this.heavy) return;
    this.lureX = x;
    this.lureZ = z;
    this.lureT = t;
    if (this.state === 'wander' || this.state === 'guard') this.setState('chase');
  }

  /** Önkolların dünyadaki yeri (kol kesme hedefi). */
  armWorld(i: number, out: THREE.Vector3) {
    return (i === 0 ? this.body.foreL : this.body.foreR).getWorldPosition(out);
  }

  /**
   * Kılıç kolları kesti: önkollar kopar (buhar tüter), dev bir an sendeler ve elindeki avı bırakır.
   * Kollar yeniden çıkana dek yakalayamaz, vuramaz, kaya atamaz.
   */
  cutArms(game: Game) {
    if (!this.alive || this.armlessT > 0 || this.heavy) return false;
    this.armlessT = CFG.skills.armRegrow;
    this.body.foreL.scale.setScalar(0.001);
    this.body.foreR.scale.setScalar(0.001);
    game.boulders.drop(this);
    for (let i = 0; i < 2; i++) {
      (i === 0 ? this.body.armL : this.body.armR).getWorldPosition(v);
      game.particles.burst(v, 18, 8, 0.7, 0xc8322a, this.h * 0.04);
      game.smoke.burst(v, 4, 3, 1.6, 0xe8e4dc, this.h * 0.05, 2, 1 + this.h * 0.12, 1.4);
    }
    this.flash();
    this.say('pain', 1.4);
    if (this.state === 'grab' || this.state === 'windup' || this.state === 'chase' || this.state === 'wander' || this.state === 'guard') this.stun(0.9);
    return true;
  }

  /** Sert bir darbeyle yere serilir (ağır devler serilmez); `sec` sn yerde kalır. Serildiyse true döner. */
  knockDown(sec: number) {
    if (!this.alive || this.heavy || this.immune || this.perch) return false;
    if (this.state === 'held' || this.state === 'leap' || this.state === 'climb' || this.state === 'downed' || this.state === 'dead') return false;
    this.downFor = sec;
    this.setState('downed');
    this.say('pain', 1.2);
    return true;
  }

  /** Dost dönüşümcüye emir: verilen deve saldırır (null: en yakın düşmanı kendi seçer). */
  order(target: Giant | null) {
    if (this.ally) this.allyTarget = target;
  }

  /** Sura koşup tırmanır ve tepesinde bekler; inene kadar hasar almaz. */
  climbWall(x: number, z: number, top: number) {
    if (this.state === 'grab') this.game.player.releaseGrab(this);
    this.perch = { x, z, top, phase: 'run' };
    this.immune = true;
    this.state = 'chase';
    this.stateT = 0;
  }

  /** Surdan iner: (x, z) noktasına atlar ve avına döner. */
  descend(x: number, z: number) {
    this.perch = null;
    this.immune = false;
    this.pos.set(x, this.game.world.heightAt(x, z), z);
    this.state = 'chase';
    this.stateT = 0;
  }

  private updatePerch(dt: number, game: Game) {
    const P = this.perch!;
    const dx = P.x - this.pos.x;
    const dz = P.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    this.moving = false;
    if (P.phase === 'run') {
      this.yaw = Math.atan2(dx, dz);
      const stop = this.radius + CFG.world.wallT / 2 + 1;
      const s = Math.min(Math.max(0, d - stop), Math.max(26, this.type.speed * 2.4) * dt);
      this.pos.x += (dx / (d || 1)) * s;
      this.pos.z += (dz / (d || 1)) * s;
      this.pos.y = game.world.heightAt(this.pos.x, this.pos.z);
      this.moving = true;
      this.phase += dt * 9;
      if (d <= stop + 0.5) {
        P.phase = 'up';
        this.state = 'climb';
        this.stateT = 0;
        this.say('grunt', 2);
      }
    } else if (P.phase === 'up') {
      this.pos.y += 17 * dt;
      this.phase += dt * 8;
      if (this.pos.y >= P.top) {
        this.pos.set(P.x, P.top, P.z);
        P.phase = 'top';
        this.state = 'wander';
        this.stateT = 0;
        this.yaw += Math.PI;
        game.audio.stomp(1);
        this.say('growl', 2.5);
      }
    }
    this.animate(dt, 0, 999);
  }

  /** Canını `k` katına çıkarır (baskın zorluğu); can yeniden dolar. */
  scaleHp(k: number) {
    this._maxHp *= k;
    this.hp = this._maxHp;
  }

  /** Dev formundaki oyuncu bu devi ağzına alabilir mi (bölüm sonu devleri ve dönüşümcüler alınamaz). */
  canBeHeld(maxH: number) {
    return this.alive && !this.heavy && this.alt < 4 && this.h <= maxH && this.state !== 'leap' && this.state !== 'climb';
  }

  /** Oyuncunun dev formu bu devi ağzına aldı: dev çabalar ama kaçamaz. */
  hold() {
    if (this.state === 'grab') this.game.player.releaseGrab(this);
    this.game.boulders.drop(this);
    this.breaching = false;
    this.setState('held');
    this.body.root.rotation.order = 'YXZ';
  }

  /**
   * Ağızdaki devi yerleştirir: gövdesi yatay, beli `mouth` noktasında, ağız yönüne dik uzanır.
   * `yaw` taşıyanın baktığı yön.
   */
  heldAt(mouth: THREE.Vector3, yaw: number) {
    const r = this.body.root;
    this.yaw = yaw + Math.PI / 2;
    r.rotation.set(Math.PI / 2 - 0.15, this.yaw, Math.sin(this.stateT * 9) * 0.12);
    v.set(0, 1, 0).applyQuaternion(r.quaternion);
    this.pos.set(mouth.x - v.x * this.h * 0.5, mouth.y - v.y * this.h * 0.5, mouth.z - v.z * this.h * 0.5);
  }

  /** Ağızdan çıkar: gövde dikilir, ayakları yere iner. */
  private unhold(game: Game) {
    const r = this.body.root;
    r.rotation.set(0, this.yaw, 0);
    r.rotation.order = 'XYZ';
    this.pos.y = game.world.heightAt(this.pos.x, this.pos.z);
  }

  /** Ağızdaki dev fırlatılır: `yaw` yönünde savrulur, yere çarpınca devrilir. */
  fling(game: Game, yaw: number, speed: number) {
    if (this.state !== 'held') return;
    const r = this.body.root;
    // Gövde ağız hizasında dikilir, oradan savrulur.
    const y = this.pos.y + v.set(0, 1, 0).applyQuaternion(r.quaternion).y * this.h * 0.5 - this.h * 0.5;
    r.rotation.set(0, this.yaw, 0);
    r.rotation.order = 'XYZ';
    this.pos.y = Math.max(game.world.heightAt(this.pos.x, this.pos.z), y);
    this.vel.set(Math.sin(yaw) * speed, speed * 0.45, Math.cos(yaw) * speed);
    this.leapHit = true; // oyuncuya çarpmaz
    this.thrown = true;
    this.setState('leap');
  }
  get isElite() {
    return this.type.meter !== 'normal';
  }
  /** Bölüm sonu devi ya da dönüşümcü: sersemletme yarıya iner, darbeyle savrulmaz. */
  /** Sura karşı çarpışma yarıçapı: omuz ve kollarla birlikte gövdenin yarı genişliği. */
  get bodyR() {
    if (this.long) return this.h * 0.55;
    return this.radius * 1.75;
  }

  /** Gövdesi yenince oyuncuya geçen form (dönüşümcünün kendi formu ya da türün taşıdığı güç). */
  get powerOf(): FormId | null {
    return this.form?.id ?? this.type.grants ?? null;
  }

  get heavy() {
    return this.type.kind === 'boss' || this.form !== null;
  }

  /** İri dev: kolları havadaki avcıya kalkmaz. */
  get lowArms() {
    return lowArms(this.type);
  }
  /** Ellerinin yetiştiği en yüksek yer (ayağından, m). Dev formundaki oyuncuya bütün boyuyla uzanır. */
  private armTop(titan: boolean) {
    return this.lowArms && !titan ? LOW_REACH : this.h * 1.2;
  }

  /** Huy: sinsi önce yürür sonra koşar, atak doğrudan koşar, ağır hep yavaş, çevik hep hızlıdır. */
  gait: 'plain' | 'stalk' | 'rush' | 'slow' | 'fast' = 'plain';
  private stalkT = 0;
  /** Oturarak bekleyen dev (avını fark edince kalkar). */
  sitting = false;
  /** Oturmak yerine sırtüstü yatar. */
  lyingDown = false;
  /** Tavır: uysal saldırmaz, izleyen yalnızca bakar; dokunulunca (`provoked`) ikisi de öfkelenir. */
  mood: '' | 'calm' | 'watch' = '';
  provoked = false;
  /** İki yumrukta öldüren dönüşümcünün bu deve indirdiği yumruk sayısı. */
  punched = 0;
  /** Avını görse de kovalamaz mı (uysal ya da uzaktan izleyen). */
  private holdsBack(dist: number) {
    if (this.provoked || this.mood === '' || this.raid || this.tag !== '' || this.commandT > 0) return false;
    return this.mood === 'calm' || dist > this.h * 2 + 12;
  }
  private sitK = 0;
  get sits() {
    return this.sitting && this.state === 'wander' && !this.raid && this.tag === '' && !this.ally && this.lureT <= 0 && this.commandT <= 0;
  }
  /** Huyun yürüyüş hızına etkisi. */
  private gaitMul(dist: number) {
    const G = CFG.gait;
    if (this.gait === 'slow') return G.slowMul;
    if (this.gait === 'fast') return G.fastMul;
    if (this.state !== 'chase') return 1;
    if (this.gait === 'rush') return G.rushRun;
    if (this.gait === 'stalk') return this.stateT < this.stalkT && dist > this.h * 2 + 10 ? G.stalkWalk : G.stalkRun;
    return 1;
  }

  /** İri sıradan dev: uzağı iyi görmez, avını gözünün önünde arar (baskın ve bölüm sonu devleri hariç). */
  get shortSighted() {
    return this.h >= CFG.sight.bigH && !this.heavy && !this.raid && !this.ally;
  }

  napeWorld(out: THREE.Vector3) {
    return this.body.nape.getWorldPosition(out);
  }
  footWorld(i: number, out: THREE.Vector3) {
    return (i === 0 ? this.body.footL : this.body.footR).getWorldPosition(out);
  }
  eyesWorld(out: THREE.Vector3) {
    return this.body.eyes.getWorldPosition(out);
  }
  /** (x, z) noktası devin yüzünün önünde mi (başının baktığı yöne göre). */
  faces(x: number, z: number) {
    const a = this.yaw + this.lookYaw;
    return Math.sin(a) * (x - this.pos.x) + Math.cos(a) * (z - this.pos.z) > 0;
  }
  /** Kör devin avını sezdiği uzaklık. */
  private get blindSense() {
    return CFG.eyes.sense + this.h * 0.3;
  }
  /** Ense zırhı şu an açık mı (zırhlı devler yalnızca yere düşünce vurulabilir). */
  get napeOpen() {
    return !this.type.armored || this.state === 'downed';
  }

  private setState(s: GiantState) {
    // Yakalama herhangi bir nedenle kesilirse (sersemleme, düşme, ölüm) oyuncu bırakılır.
    if (this.state === 'grab' && s !== 'grab') this.game.player.releaseGrab(this);
    // Kaldırdığı kaya, saldırısı kesilirse elinden düşer.
    if (this.state === 'windup' && s !== 'recover' && (this.attackKind === 'boulder' || this.attackKind === 'shard')) this.game.boulders.drop(this);
    if (this.state === 'windup' && s !== 'recover' && this.attackKind === 'hurl') this.game.timber.drop(this);
    // Sıçrayışı havada kesilen dev olduğu yerden düşer.
    if (this.state === 'leap' && s !== 'leap' && s !== 'dead' && s !== 'held') {
      const up = this.pos.y - this.game.world.heightAt(this.pos.x, this.pos.z);
      if (up > 2) {
        this.alt = up;
        this.airborne = false;
        this.fallV = 4;
      }
    }
    if (s !== 'leap') this.pounding = false;
    // Ağaçtaki tırmanıcı sersemlerse ya da bacağı kesilirse tutunamaz, düşer.
    if (this.state === 'climb' && s !== 'climb' && s !== 'leap' && s !== 'dead') {
      this.vel.set(0, 0, 0);
      this.leapHit = true;
      s = 'leap';
    }
    if (s !== 'windup' && s !== 'recover') this.wallScene = null;
    this.state = s;
    this.stateT = 0;
  }

  /** Yakalanan oyuncunun ağza ne kadar yaklaştığı (0..1). */
  get grabProgress() {
    return this.state === 'grab' ? Math.min(1, this.stateT / this.eatTime) : 0;
  }
  /** Oyuncunun tutulduğu el konumu. */
  handWorld(out: THREE.Vector3) {
    return this.body.handR.getWorldPosition(out);
  }

  /** İki elin ortası (kaldırılan kayanın yeri). */
  handsWorld() {
    this.body.handL.getWorldPosition(this.handsV);
    this.body.handR.getWorldPosition(v);
    return this.handsV.add(v).multiplyScalar(0.5);
  }

  /** Canavar Dev'in buyruğu: `t` saniye avına koşar. */
  command(t: number) {
    if (!this.alive || this.heavy) return;
    this.commandT = t;
    if (this.state === 'wander' || this.state === 'guard') this.setState('chase');
  }

  /**
   * Dost dönüşümcü: en yakın düşman deve yürür ve yumruklar; düşman yoksa oyuncunun yanında durur.
   * Süresi bitince buhar olup kaybolur.
   */
  private updateAlly(dt: number, game: Game) {
    this.allyT -= dt;
    if (this.allyT <= 0) {
      this.napeWorld(v);
      game.particles.burst(v, 60, this.h * 0.8, 2.2, 0xdddddd, this.h * 0.25, 6);
      game.smoke.burst(v.set(this.pos.x, this.pos.y + this.h * 0.5, this.pos.z), 14, 6, 3, 0xe8e4dc, this.h * 0.4, 4, 4 + this.h * 0.3, 2);
      this.gone = true;
      return;
    }
    const p = game.player;
    let t = this.allyTarget;
    if (!t || !t.alive || t.gone) {
      t = null;
      let best: number = CFG.blood.tac.seek;
      for (const o of game.giants) {
        if (!o.alive || o.gone) continue;
        const d = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
        if (d < best) {
          best = d;
          t = o;
        }
      }
      this.allyTarget = t;
    }
    // Hedef yoksa oyuncunun birkaç adım yanında durur.
    const tx = t ? t.pos.x : p.pos.x + Math.cos(p.faceYaw) * 20;
    const tz = t ? t.pos.z : p.pos.z - Math.sin(p.faceYaw) * 20;
    const dx = tx - this.pos.x;
    const dz = tz - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const reach = this.h * 0.45 + 2 + (t ? t.radius : 0);
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.diveCd > 0) this.diveCd -= dt;
    let move = 0;
    if (this.state === 'windup') {
      if (this.stateT > 0.55) {
        if (t && t.alive && dist < reach * 1.2) {
          const dmg = (this.form?.punch.dmg ?? 120) * CFG.blood.tac.dmg;
          t.titanHit(dmg, game, this.form?.punch.armorBreak ?? false, this.pos, false, { melee: true, push: 2 });
          v.set(this.pos.x + (dx / (dist || 1)) * this.h * 0.35, this.pos.y + this.h * 0.6, this.pos.z + (dz / (dist || 1)) * this.h * 0.35);
          game.particles.burst(v, 12, 8, 0.4, 0xfff0d0, this.h * 0.05);
          game.audio.block();
        }
        this.attackCd = 1.1;
        this.setState('recover');
      }
    } else if (this.state === 'recover') {
      if (this.stateT > 0.5) this.setState('chase');
    } else {
      if (this.state !== 'chase') this.setState('chase');
      if (t && dist < reach && this.attackCd <= 0) {
        this.attackKind = 'swipe';
        this.setState('windup');
      } else if (dist > (t ? reach * 0.8 : 8)) {
        move = this.type.speed * (0.8 + this.h / 40) * CFG.giantPace.chase * (dist > 120 ? 1.5 : 1);
      }
    }
    this.yaw = turnToward(this.yaw, Math.atan2(dx, dz), 3 * dt);
    this.moving = move > 0;
    if (move > 0) {
      const step = move * dt;
      this.pos.x += Math.sin(this.yaw) * step;
      this.pos.z += Math.cos(this.yaw) * step;
      game.world.resolve(this.pos, this.radius, OBSTACLES);
      this.stride(step, dt);
    }
    wallPush(this.pos, this.bodyR, 0, this.h);
    this.pos.y = game.world.heightAt(this.pos.x, this.pos.z);
    this.body.root.rotation.y = this.yaw;
    this.lookYaw = 0;
    this.animate(dt, 0, dist);
  }

  /** `step` m yol alındı: evre, adım boyu hıza uyacak kadar ilerler (ayak yerde kaymaz). */
  private stride(step: number, dt: number) {
    this.pace = dt > 0 ? step / dt : this.pace;
    this.phase += this.long ? step / (this.h * 0.12) : this.type.crawl ? step / (this.h * 0.22) : (step * Math.PI * 2) / strideLength(this.pace, this.h);
  }

  /** Adım yere değdi: yakındaysa yer sarsılır, iri devin ayağından toz ve kırıntı kalkar. */
  private tremor(game: Game, dist: number) {
    const T = CFG.tremor;
    const reach = this.h * T.reach;
    if (dist > reach) return;
    const near = 1 - dist / reach;
    if (!game.save.calm) game.shakeCam(Math.min(T.max, this.h / 40) * near);
    if (this.h < T.dust) return;
    this.footWorld(this.stepNo & 1 ? 0 : 1, v);
    v.y = this.pos.y + 0.3;
    game.smoke.burst(v, 3, 3 + this.h * 0.15, 1.2, 0xa39a86, this.h * 0.06, 0.8, 1.5 + this.h * 0.12, 1.4);
    game.particles.burst(v, 6, 4 + this.h * 0.25, 0.6, 0x8c8272, this.h * 0.05, -6);
    if (this.h >= 16 && near > 0.4) game.rings.spawn(v.x, v.y, v.z, this.h * 0.5, 0xd8cdb4, 0.3);
  }

  /** Dev yıkıcının ayak izi: her adımda bastığı yerde iz kalır. */
  private footprint(game: Game) {
    this.footWorld(this.stepNo & 1 ? 0 : 1, v);
    game.footprints.add(v.x, v.z, this.h * 0.11 * ((this.type.look?.feet as number | undefined) ?? 1), this.yaw);
  }

  /**
   * Oyuncu bu dev yıkıcının üstünde mi (sırtına, omzuna ya da kemiklerine tutunmuş): yerden yeterince yüksekte ve gövdesinin hizasında.
   * Dev formundaki oyuncu sayılmaz.
   */
  ridden(p: Player) {
    if (!this.type.colossal || p.mode === 'titan') return false;
    if (this.long) return this.long.contains(p.pos);
    const up = p.pos.y - this.pos.y;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    return this.type.crawl ? up > this.h * 0.04 && d < this.h * 1.1 : up > this.h * 0.4 && d < this.bodyR + 14;
  }

  /** Oyuncuya hasar: dev yıkıcı, üstüne çıkmış oyuncuyu ezemez, tekmeleyemez, buharıyla yakamaz. */
  private hurt(p: Player, dmg: number, from: THREE.Vector3, knock: number, pierce?: number, steam = false) {
    // İri devlerin hiçbir vuruşu havadaki avcıya değmez; yalnızca ayaklarının dibindeki buhar yakar.
    if (!steam && this.lowArms && p.mode !== 'titan' && !p.onGround && p.pos.y - this.pos.y >= LOW_REACH) return;
    // Bir dev yıkıcının üstündeyken hiçbir dev (yanındaki öbür yürüyenler de) oyuncuya zarar veremez.
    // Güvertedeki nöbetçiler ise oradaki oyuncuyla dövüşür.
    if (!this.deck && (this.ridden(p) || p.ridingT > 0)) return;
    p.takeHit(dmg, from, knock, pierce);
  }

  /**
   * Dev yıkıcılar çok iridir: avını ancak gözünün önünden geçerse ve bir süre baktıktan sonra fark eder.
   * Diğer devler için hep doğrudur.
   */
  private eyesOn(dt: number, dx: number, dz: number) {
    if (!this.type.colossal) {
      // İri devler ayağının dibindeki küçük avı ancak gözünün önünden geçerse görür.
      const S = CFG.sight;
      if (!this.shortSighted || this.game.player.mode === 'titan') return true;
      if (Math.hypot(dx, dz) < this.h * S.near + 8) return true;
      return Math.abs(angDiff(Math.atan2(dx, dz), this.yaw + this.lookYaw)) <= S.cone;
    }
    const K = CFG.colossus;
    if (Math.abs(angDiff(Math.atan2(dx, dz), this.yaw)) > K.eyeCone) {
      this.seenT = Math.max(0, this.seenT - dt);
      return false;
    }
    this.seenT += dt;
    return this.seenT >= K.notice;
  }

  /**
   * Dev yıkıcının buharı: çevresine sürekli kaynar buhar salar; `aura` m içindeki oyuncuyu ve devleri haşlar.
   * O yüzden ona yaklaşmak zordur.
   */
  private steamAura(dt: number, game: Game) {
    const C = this.type.colossal!;
    if (this.long) {
      this.frost(game);
      return;
    }
    // Buhar bacaklardan ve belden kalkar: yüzü ve kolları görünür kalır.
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = this.radius * (0.9 + Math.random() * 0.8);
      game.particles.emit(this.pos.x + Math.sin(a) * r, this.pos.y + this.h * (0.06 + Math.random() * 0.5), this.pos.z + Math.cos(a) * r, Math.sin(a) * 4, 4 + Math.random() * 4, Math.cos(a) * 4, 1.7, 0xe8e4dc, 0, 1.6 + this.h * 0.034, 1.2);
    }
    this.auraT -= dt;
    if (this.auraT > 0) return;
    this.auraT = 0.5;
    const p = game.player;
    const d = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    // Oyuncuyu yalnızca ayaklarının dibinde yakar: uzaktan yaklaşmak serbest, altına girmek tehlikeli.
    if (!p.dead && d < this.bodyR + CFG.colossus.footSteam && p.pos.y < this.pos.y + this.h * 0.45) {
      this.hurt(p, C.dps * 0.5, this.pos, 6, undefined, true);
      game.hud.toast(`${this.type.name}${/[aeıioöuü]$/.test(this.type.name) ? '’nin' : '’in'} ayaklarının dibindesin — buharı yakıyor, çekil`);
    }
    for (const o of game.giants) {
      if (o === this || !o.alive || o.heavy || (o.tag === 'march' && this.tag === 'march')) continue;
      if (Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < C.aura) o.titanHit(C.dps * 4, game, false, this.pos, true, { push: 2, other: true });
    }
  }

  /** Koruyucu Dev buhar değil ayaz salar: ellerinin dibinden ve sırtındaki kristallerden soğuk sis süzülür. */
  private frost(game: Game) {
    if (Math.random() < 0.5) return;
    if (Math.random() < 0.5) this.footWorld(Math.random() < 0.5 ? 0 : 1, v);
    else this.long!.toWorld(v.set((Math.random() - 0.5) * 60, 118 + Math.random() * 26, (Math.random() - 0.5) * 250), v);
    game.particles.emit(v.x + (Math.random() - 0.5) * 16, v.y + 2, v.z + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 3, -1 - Math.random() * 2, (Math.random() - 0.5) * 3, 2.6, 0xdff4ff, 0, 5, 0.5);
  }

  /** Buz Yürek'e inen kılıç: canının bir payını götürür; her dördüncü kesikte dev sersemler. */
  hitHeart(sharp: boolean): 'none' | 'dull' | 'hit' {
    if (!this.long || !this.alive) return 'none';
    if (!sharp) return 'dull';
    this.flash();
    this.long.hurt();
    this.hp = Math.max(1, this.hp - this.maxHp * CFG.march.heart);
    this.heartHits += 1;
    if (this.heartHits % 4 === 0 && this.state !== 'downed') this.stun(3);
    return 'hit';
  }
  private heartHits = 0;
  /** Son darbe oyuncudan değil, bir dev yıkıcıdan mı geldi. */
  private crushed = false;
  heartWorld(out: THREE.Vector3) {
    return this.long!.heart.getWorldPosition(out);
  }

  /** Bastığı zemin: güvertedeyse göğüs tablası, değilse arazi. */
  private floorY(game: Game) {
    return this.deck ? this.deck.floorY() : game.world.heightAt(this.pos.x, this.pos.z);
  }

  /** Güverteden ayrılır (gövde çöktü): olduğu yükseklikten yere düşer. */
  leaveDeck() {
    if (!this.deck) return;
    this.deck = null;
    this.alt = Math.max(0, this.pos.y - this.game.world.heightAt(this.pos.x, this.pos.z));
    this.fallV = 0;
  }

  /** Dev yıkıcının tekmesi: çok geniş alana vurur, dibindekini öldürür; sura değerse suru yıkar (yakınındakiler de yaralanır). */
  private wallKick(game: Game) {
    const C = this.type.colossal!;
    const K = CFG.colossus;
    const p = game.player;
    const ahead = this.h * (this.long ? 0.8 : 0.35);
    const fx = this.pos.x + Math.sin(this.yaw) * ahead;
    const fz = this.pos.z + Math.cos(this.yaw) * ahead;
    const gy = game.world.heightAt(fx, fz);
    const broke = game.breaker.playerRam(fx, fz, this.bodyR + 25, this.type.name, 24);
    const dmg = (this.type.dmg + this.h) * CFG.giantPower.dmg;
    const d = Math.hypot(p.pos.x - fx, p.pos.z - fz);
    // Sur yıkılırken surun dibindeki oyuncuya taş ve sarsıntı ulaşır; çok yakındaysa ölür.
    const nearWall = broke && wallDist(p.pos.x, p.pos.z) < K.wallNear && d < C.kick * 2.2;
    // Ayağı ancak alçaktakine yetişir: yüksekten uçan avcı tekmeden etkilenmez.
    if (!p.dead && (p.mode === 'titan' || p.pos.y - gy < this.h * K.kickH)) {
      if (d < C.kick * K.kill || (nearWall && d < K.wallKill + C.kick * 0.5 && wallDist(p.pos.x, p.pos.z) < K.wallKill)) this.hurt(p, 99999, this.pos, 40);
      else if (d < C.kick) this.hurt(p, dmg * 3 * (1 - d / C.kick) + dmg, this.pos, 40);
      else if (nearWall) this.hurt(p, dmg * 1.2, this.pos, 24);
    }
    for (const o of game.giants) {
      if (o === this || !o.alive || (o.tag === 'march' && this.tag === 'march')) continue; // yürüyüştekiler birbirini ezmez
      if (Math.hypot(o.pos.x - fx, o.pos.z - fz) < C.kick) o.titanHit(dmg * 4, game, true, this.pos, true, { push: 8, other: true });
    }
    game.demolition.smash(fx, fz, C.kick * 0.35, this.pos, true, false);
    v.set(fx, gy + 2, fz);
    game.rings.spawn(fx, gy, fz, C.kick, 0xd8cdb4, 0.8);
    game.decals.add('crack', fx, fz, C.kick * 0.8, 60);
    game.rings.spawn(fx, gy, fz, C.kick * 0.5, 0xffb070, 0.6);
    game.smoke.burst(v, 24, 22, 3, 0xa39a86, C.kick * 0.3, 3, 10 + this.h * 0.2, 2.2);
    game.particles.burst(v, 80, 40, 1.6, 0x8c8272, C.kick * 0.2, -12);
    game.audio.explosion(fx, fz);
    game.audio.stomp(1.5);
    game.shakeCam(Math.max(0.3, 1.6 - Math.hypot(p.pos.x - fx, p.pos.z - fz) / 400));
  }

  /** Yerdeyken mi öldürüldü (ölüm efekti buna göre değişir). */
  get wasLying() {
    return this.lying;
  }

  /** Devin sesini bulunduğu yerden çalar. */
  private say(kind: GiantSound, loud = 1) {
    this.game.audio.giant(kind, this.h, this.pos.x, this.pos.z, loud);
    this.talkT = Math.max(this.talkT, 2.5);
  }

  /** Çığlıkla çağrılan dev avına yönelir. */
  alert() {
    if (this.state === 'wander') this.setState('chase');
  }

  /** Darbe aldı: gövde bir an parlar. */
  private flash(dur = 0.14) {
    this.flashT = dur;
    // Dokunulan dev artık uysal kalmaz.
    this.provoked = true;
  }

  private tickFlash(dt: number) {
    if (this.flashT <= 0) return;
    this.flashT -= dt;
    const e = this.flashT > 0 ? Math.min(0.38, this.flashT * 4) : 0;
    for (const m of this.body.mats) {
      if (m instanceof THREE.MeshToonMaterial || m instanceof THREE.MeshStandardMaterial) m.emissive.setScalar(e);
    }
  }

  stun(seconds: number) {
    if (!this.alive || this.state === 'downed' || this.state === 'held') return;
    this.stunDur = seconds;
    this.setState('stunned');
  }

  /**
   * Enseye kılıç darbesi. Keskin kılıçla tek temiz kesik devi öldürür
   * (bölüm sonu devi birkaç kesik ister). Zırhlı devin ensesi yalnızca
   * yerdeyken ya da zırh delen bir darbeyle kesilir.
   */
  hitNape(game: Game, bladeOk: boolean, armorBreak = false): NapeResult {
    if (!this.alive || this.immune) return 'none';
    if (!this.napeOpen && !armorBreak) return 'blocked';
    if (!bladeOk) {
      if (this.state !== 'downed') this.stun(0.5);
      return 'dull';
    }
    this.flash();
    this.napeCuts -= armorBreak ? 2 : 1;
    if (this.napeCuts <= 0) {
      this.die(game, 'blade');
      return 'kill';
    }
    this.hp = Math.min(this.hp, (this.maxHp * this.napeCuts) / this.type.napeCuts);
    return 'hit';
  }

  /** Çene devinin ense ısırığı: sıradan devi öldürür, ağır devin ense payından iki kesik düşer. */
  napeBite(game: Game, from: THREE.Vector3): NapeResult {
    if (!this.alive || this.immune) return 'none';
    this.crushed = false;
    this.flash(0.2);
    this.napeCuts -= 2;
    if (this.napeCuts <= 0) {
      this.die(game, 'titan', from);
      return 'kill';
    }
    this.hp = Math.min(this.hp, (this.maxHp * this.napeCuts) / this.type.napeCuts);
    if (this.state !== 'downed') this.stun(1.4);
    this.say('pain', 1.4);
    return 'hit';
  }

  /**
   * Gözlere kılıç darbesi: dev bir süre kör kalır ve sersemler (elindeki av da kurtulur).
   * Zırhlı devlerin yüzü kapalıdır; kör dev yeniden kör edilemez.
   */
  hitEyes(bladeOk: boolean): EyeResult {
    if (!this.alive || this.immune || this.blindT > 0 || this.type.sightless) return 'none';
    if (this.type.armored) return 'blocked';
    if (!bladeOk) return 'dull';
    const E = CFG.eyes;
    const k = this.heavy ? E.heavy : 1;
    this.flash();
    this.blindT = E.blind * k;
    this.body.eyeWound.visible = true;
    this.say('pain', 1.4);
    if (this.state !== 'downed' && this.state !== 'leap') this.stun(E.stun * k);
    return 'blind';
  }

  /** Bacağa kılıç darbesi: yeterli kesik devi yere düşürür. */
  hitLeg(bladeOk: boolean, armorBreak = false): LegResult {
    if (!this.alive || this.immune || this.state === 'downed' || this.state === 'leap' || this.state === 'held') return 'none';
    if (!bladeOk && !armorBreak) return 'dull';
    this.flash();
    this.legCuts -= armorBreak ? 99 : 1;
    if (this.legCuts <= 0) {
      // Ayağı kopar: kalkarken yeniden çıkar.
      this.body.shinR.scale.setScalar(0.001);
      this.setState('downed');
      this.say('pain', 1.3);
      return 'down';
    }
    return 'hit';
  }

  /**
   * Dev formundaki oyuncunun yumruğu/ezmesi. Gardlı dev önden gelen yakın dövüş darbesinin çoğunu engeller ('blocked');
   * tekme ya da seri bitirici gardı kırar ve devi sersemletir.
   */
  titanHit(dmg: number, game: Game, armorBreak: boolean, from: THREE.Vector3, quiet = false, hit: TitanHitOpts = {}): 'hit' | 'blocked' | 'none' {
    if (!this.alive || this.immune) return 'none';
    this.crushed = hit.other === true;
    if (this.state === 'held') {
      // Ağızdaki dev kaçamaz, savrulmaz: yalnızca can kaybeder.
      this.flash(0.12);
      this.hp -= dmg * (this.type.armored && !armorBreak ? 0.2 : 1);
      if (this.hp <= 0) this.die(game, 'titan', from);
      return 'hit';
    }
    let d = dmg;
    let broke = false;
    if (hit.melee && this.guardsFrom(from)) {
      if (hit.guardBreak) {
        broke = true;
        this.guardCd = 3;
        game.audio.block();
        game.hud.callout('GARD KIRILDI');
      } else {
        // Taş yumruk gardı kısmen deler.
        d *= 1 - CFG.giantGuard.block * (armorBreak ? 0.6 : 1);
        this.flash(0.08);
        this.hp -= d;
        game.audio.block();
        this.chestWorld(v, from);
        game.particles.burst(v, 14, 8 + this.h * 0.4, 0.45, 0xfff0d0, this.h * 0.05);
        game.smoke.burst(v, 4, 4, 1.1, 0x9a948a, this.h * 0.05, 2, 1.5 + this.h * 0.12, 1.2);
        if (!this.heavy) this.shove(from, 1);
        if (this.hp <= 0) this.die(game, 'titan', from);
        return 'blocked';
      }
    }
    if (this.type.armored && !armorBreak && this.state !== 'downed') {
      d *= 0.2;
      if (!quiet) game.audio.clang();
    }
    this.flash(0.18);
    this.hp -= d;
    if (this.hp <= 0) {
      this.die(game, 'titan', from);
      return 'hit';
    }
    if (this.heavy) {
      if (armorBreak) this.hitLeg(true, true);
      if (hit.push) this.shove(from, hit.push * 0.35);
      if (broke && this.state !== 'downed') this.stun(1.2);
    } else {
      this.shove(from, hit.push ?? 3);
      if (this.state !== 'downed') this.stun(broke ? 2 : 1);
    }
    return 'hit';
  }

  /** Vuranın tersine doğru iter. */
  private shove(from: THREE.Vector3, m: number) {
    const dx = this.pos.x - from.x;
    const dz = this.pos.z - from.z;
    const l = Math.hypot(dx, dz) || 1;
    this.pos.x += (dx / l) * m;
    this.pos.z += (dz / l) * m;
  }

  /** Göğsün, vurana bakan yüzeyindeki nokta (engel kıvılcımları için). */
  chestWorld(out: THREE.Vector3, from: THREE.Vector3) {
    const dx = from.x - this.pos.x;
    const dz = from.z - this.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    return out.set(this.pos.x + (dx / l) * this.radius * 1.3, this.pos.y + this.h * 0.72, this.pos.z + (dz / l) * this.radius * 1.3);
  }

  private die(game: Game, source: 'blade' | 'titan', from?: THREE.Vector3) {
    // Zaten yerdeyse devrilmez; ayaktaysa önce sendeler, sonra kütük gibi devrilir.
    // Sürünen devler zaten yere yakındır: devrilmez, olduğu yerde yığılır.
    if (this.state === 'held') this.unhold(game);
    if (this.tether) {
      game.crystals.dropTether(this.tether);
      this.tether = null;
    }
    this.lying = this.state === 'downed' || this.state === 'held' || !!this.type.crawl;
    this.impacted = false;
    this.boned = false;
    this.say(this.lying ? 'rattle' : 'death', this.heavy ? 2.5 : 1.4);
    this.fallDir = 1;
    if (from && !this.lying) {
      // Önden gelen dev yumruğu sırtüstü devirir.
      const front = Math.sin(this.yaw) * (from.x - this.pos.x) + Math.cos(this.yaw) * (from.z - this.pos.z);
      if (front > 0) this.fallDir = -1;
    } else if (!this.lying && Math.random() < 0.3) this.fallDir = -1; // kimi zaman sırtüstü devrilir
    // Kimi zaman da yana yatarak düşer.
    this.fall = Math.random() < 0.35 ? newCollapse(this.fallDir, (Math.random() < 0.5 ? -1 : 1) * (0.9 + Math.random() * 0.4)) : newCollapse(this.fallDir);
    this.setState('dead');
    for (const m of this.body.mats) m.transparent = true;
    this.napeWorld(v);
    if (source === 'blade') game.particles.burst(v, 36, this.h * 0.9 + 6, 0.9, 0xc8322a, this.h * 0.08);
    game.particles.burst(v, 50, this.h * 1.2, 2.2, 0xdddddd, this.h * 0.2, 6);
    if (this.crushed && source === 'titan') game.audio.kill(false);
    else game.onGiantKilled(this, source);
  }

  private reach(titan: boolean) {
    return this.h * 0.45 * (this.type.reach ?? 1) + 1.5 + (titan ? this.game.player.titan.def.radius + 1.5 : 0);
  }

  /** Saldırının vuruş anı. Oyuncu yakalandıysa true döner (dev 'grab' durumuna geçmiştir). */
  private strike(game: Game) {
    const p = game.player;
    if (p.dead) return false;
    // Kör devin savurduğu darbe çoğu kez boşa gider.
    if (this.blindT > 0 && (this.attackKind === 'swipe' || this.attackKind === 'stomp') && Math.random() < CFG.eyes.miss) return false;
    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const dy = p.pos.y - this.pos.y;
    const titan = p.mode === 'titan';
    const dmg = (this.type.dmg + this.h * 1.2) * CFG.giantPower.dmg * (this.buffT > 0 ? 1.6 : 1);
    if (this.attackKind === 'power') return this.castPower(game, dmg, dist, dx, dz, titan);
    if (this.attackKind === 'dive') {
      // Gövde baktığı yöne doğru yere serilir: altında kalan ezilir; dev bir süre yerde kalır (ensesi açık).
      this.diveCd = 9 + Math.random() * 6;
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      const along = dx * fx + dz * fz;
      const side = Math.abs(dx * fz - dz * fx);
      this.downFor = 2.8;
      this.setState('downed');
      this.impact(game, 0.7);
      if (along > -1.5 && along < this.h * 0.98 && side < this.radius + 2 && dy < 4) this.hurt(p, dmg * 1.25, this.pos, 10);
      return true;
    }
    if (this.attackKind === 'pound') {
      const P = this.type.pounds;
      if (!P) return false;
      v.set(this.pos.x, this.pos.y + 0.6, this.pos.z);
      game.smoke.burst(v, 7, 8, 1.4, 0xa39a86, this.radius * 1.4, 1, 3, 1.5);
      if (dist < 200) game.audio.stomp(0.7);
      this.say('shriek', 1.8);
      this.launch(this.poundAt.x, this.poundAt.z, P.rise);
      return true;
    }
    if (this.attackKind === 'hurl') {
      // Söktüğü ağacı avının birazdan olacağı yere fırlatır.
      const lead = Math.min(1.4, dist / 60);
      this.tree = null;
      game.timber.hurl(this, p.pos.x + p.vel.x * lead * 0.7, p.pos.z + p.vel.z * lead * 0.7, dmg * 0.85);
      return false;
    }
    if (this.attackKind === 'bash') {
      // Yanındaki evi yumruklar: moloz avına doğru savrulur.
      const { x, z } = this.poundAt;
      game.demolition.rampage(x, z, 3, this.pos, 0);
      v.set(x, this.pos.y + this.h * 0.4, z);
      game.boulders.spray(v, p.pos.x + p.vel.x * 0.6, p.pos.z + p.vel.z * 0.6, 12, 12, dmg * 0.14, game);
      if (dist < 200) game.audio.stomp(0.9);
      return false;
    }
    if (this.attackKind === 'throw') {
      // Kaya, oyuncunun birazdan olacağı yere atılır; düşeceği yer halkayla işaretlenir.
      this.handWorld(v);
      v.y += this.h * 0.2;
      const lead = Math.min(1.3, dist / 60);
      game.boulders.throw(v, p.pos.x + p.vel.x * lead * 0.7, p.pos.z + p.vel.z * lead * 0.7, dmg * 0.8, game);
      game.audio.swing();
      this.attackCd = 3.6;
      return false;
    }
    if (this.attackKind === 'grab') {
      if (dist < this.reach(titan) * 1.15 && dy < this.armTop(titan) && p.canBeGrabbed() && !wallBetween(this.pos.x, this.pos.z, p.pos.x, p.pos.z, p.pos.y + 1)) {
        p.grab(this);
        this.setState('grab');
        return true;
      }
      return false;
    }
    if (this.attackKind === 'bite') {
      // Isırık: av hâlâ önünde ve ağzının yetişeceği yerdeyse dişler geçer; değilse çene boşa kapanır.
      const front = dist > 0.01 ? (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / dist : 1;
      const hit = dist < this.reach(titan) * 1.1 && front > 0.35 && (titan || dy < this.h * 0.6);
      this.body.head.getWorldPosition(v);
      if (hit) {
        if (titan) v.set(p.pos.x, Math.min(v.y, p.pos.y + p.titan.def.height * 0.7), p.pos.z);
        else v.set(p.pos.x, p.pos.y + 1, p.pos.z);
        game.biteFx(v, this.yaw, Math.min(5, 1.2 + this.h * 0.12), 0xfff2e2);
        this.hurt(p, dmg * CFG.bite.dmgMult, this.pos, CFG.bite.knock);
      } else if (dist < 90) {
        game.audio.bite(0.5);
      }
      return false;
    }
    if (this.attackKind === 'boulder') {
      // Dev kaya: avının birazdan olacağı yere, yüksek bir yayla.
      game.boulders.drop(this);
      const lead = Math.min(2.2, dist / 50);
      game.boulders.throw(this.handsWorld(), p.pos.x + p.vel.x * lead * 0.7, p.pos.z + p.vel.z * lead * 0.7, dmg * 0.8, game, 2.4);
      game.audio.swing();
      this.attackCd = 4 + Math.random() * 2;
      return false;
    }
    if (this.attackKind === 'shard') {
      // Avucunda ezdiği kayanın parçalarını avının çevresine saçar.
      game.boulders.drop(this);
      const at = this.handsWorld();
      game.particles.burst(at, 40, 14, 0.8, 0xa39a86, this.h * 0.05);
      game.audio.stomp(0.7);
      game.audio.swing();
      game.boulders.spray(at, p.pos.x + p.vel.x * 0.6, p.pos.z + p.vel.z * 0.6, 26, 16, dmg * 0.13, game);
      this.attackCd = 4.5 + Math.random() * 2;
      return false;
    }
    if (this.attackKind === 'wallkick') {
      this.wallKick(game);
      this.attackCd = CFG.colossus.cd;
      return false;
    }
    if (this.attackKind === 'command') {
      this.commandCd = 26 + Math.random() * 8;
      this.roar(game, CFG.roar.giant);
      game.onCommand(this);
      return false;
    }
    if (this.attackKind === 'charge') {
      // Tos: avının olduğu yere doğru, yönü kilitli hızlı koşu; yolundakini savurur, ağaca çarparsa sersemler.
      this.chargeCd = 7 + Math.random() * 3;
      this.rushSpeed = 28 + this.h;
      this.rushTime = Math.min(2.6, dist / this.rushSpeed + 0.5);
      this.rushHit = false;
      this.yaw = Math.atan2(dx, dz);
      game.audio.stomp(0.7);
      this.setState('rush');
      return true;
    }
    if (this.attackKind === 'smash') {
      // Baskın: köydeki evleri ya da suru yumruklar; oyuncu dibindeyse o da nasibini alır.
      game.raid.smash(this);
      game.trials.smash(this);
      this.attackCd = this.wallScene ? 0.3 : this.raid?.siege ? 1.3 : 1.8;
      if (dist < this.reach(titan) * 0.9 && dy < Math.min(this.h, this.armTop(titan))) this.hurt(p, dmg * 0.8, this.pos, 16);
      return false;
    }
    if (this.attackKind === 'kick') {
      // Tekme: önündeki ava bacağıyla uzanır; yerdekini fırlatır, gardı kısmen deler.
      const K = CFG.giantKick;
      const front = dist > 0.01 ? (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / dist : 1;
      if (dist < 140) game.audio.kick();
      v.set(this.pos.x + Math.sin(this.yaw) * this.h * 0.35, this.pos.y + 0.5, this.pos.z + Math.cos(this.yaw) * this.h * 0.35);
      game.smoke.burst(v, 4, 5, 1, 0xa39a86, this.h * 0.08, 1.5, 1.5 + this.h * 0.12, 1.3);
      if (front > 0.3 && dist < this.reach(titan) * 1.3 && (titan || dy < this.h * 0.45)) {
        this.hurt(p, dmg * K.dmg, this.pos, K.knock, K.pierce);
        game.shakeCam(Math.max(0.3, 0.9 - dist / 80));
      }
      return false;
    }
    if (this.attackKind === 'stomp') {
      game.audio.stomp();
      game.shakeCam(Math.max(0, 1.2 - dist / 120));
      game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, this.h * 0.7 + 6, 0xe0d4b8, 0.6);
      for (let i = 0; i < 40; i++) {
        const a = Math.random() * 6.28;
        game.particles.emit(this.pos.x + Math.sin(a) * 6, this.pos.y + 0.5, this.pos.z + Math.cos(a) * 6, Math.sin(a) * 22, 4, Math.cos(a) * 22, 1.2, 0x9a8f7a);
      }
      if (dist < this.h * 0.55 + (titan ? 4 : 0) && (titan || dy < 4)) this.hurt(p, dmg * 1.2, this.pos, 18);
    } else if (dist < this.reach(titan) * 1.15 && dy < this.armTop(titan)) {
      this.hurt(p, dmg, this.pos, 12);
    }
    return false;
  }

  update(dt: number, game: Game) {
    const b = this.body;
    this.stateT += dt;
    this.tickFlash(dt);
    if (this.state === 'dead') {
      this.animateDeath(dt, game);
      return;
    }

    if (this.state === 'held') {
      // Ağızda: çabalar (bacakları tepinir); yerini taşıyan belirler.
      this.phase += dt * 9;
      this.animate(dt, 0, 0);
      return;
    }
    if (this.perch) {
      this.updatePerch(dt, game);
      return;
    }
    const p = game.player;
    if (this.slowT > 0) {
      this.slowT -= dt;
      if (this.slowT <= 0) this.marked = false;
    }
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.diveCd > 0) this.diveCd -= dt;
    if (this.leapCd > 0) this.leapCd -= dt;
    if (this.poundCd > 0) this.poundCd -= dt;
    if (this.throwCd > 0) this.throwCd -= dt;
    if (this.scanT > 0) this.scanT -= dt;
    if (this.guardCd > 0) this.guardCd -= dt;
    if (this.chargeCd > 0) this.chargeCd -= dt;
    if (this.commandCd > 0) this.commandCd -= dt;
    if (this.blindT > 0) {
      this.blindT -= dt;
      // Kesik gözlerden buhar tüter; iyileşince yara kaybolur.
      if (Math.random() < 0.35) {
        this.eyesWorld(v);
        game.particles.emit(v.x, v.y, v.z, (Math.random() - 0.5) * 1.5, 2.5 + this.h * 0.05, (Math.random() - 0.5) * 1.5, 0.9, 0xf0ece4, 0, 0.6 + this.h * 0.05, 0.25);
      }
      if (this.blindT <= 0) this.body.eyeWound.visible = false;
    }
    if (this.armlessT > 0) {
      this.armlessT -= dt;
      // Kopan kolların yerinden buhar tüter; süre dolunca kollar yeniden çıkar.
      if (Math.random() < 0.2) {
        (Math.random() < 0.5 ? this.body.armL : this.body.armR).getWorldPosition(v);
        game.particles.emit(v.x, v.y, v.z, 0, 2 + this.h * 0.05, 0, 0.9, 0xf0ece4, 0, 0.6 + this.h * 0.04, 0.25);
      }
      if (this.armlessT <= 0) {
        this.body.foreL.scale.setScalar(1);
        this.body.foreR.scale.setScalar(1);
      }
    }
    if (this.lureT > 0) this.lureT -= dt;
    if (this.roarT > 0) this.roarFx(dt, game);
    if (this.type.colossal) {
      this.steamAura(dt, game);
      if (this.alive && this.ridden(game.player)) game.player.ridingT = 0.6;
    }
    if (this.wallBlockT > 0) this.wallBlockT -= dt;
    if (this.type.crystal && !this.tether) this.tether = game.crystals.makeTether(this.pos.x + 12, this.pos.z + 12, this.type.crystal.tether);
    if (this.commandT > 0) {
      this.commandT -= dt;
      // Buyruk altındaki devin başının üstünde kızıl kıvılcımlar.
      if (Math.random() < 0.25) game.particles.emit(this.pos.x, this.pos.y + this.h * 1.02, this.pos.z, (Math.random() - 0.5) * 2, 2, (Math.random() - 0.5) * 2, 0.7, 0xff3b2f, 0, 0.9 + this.h * 0.05, 0.3);
    }
    if (this.form) {
      if (this.powerCd > 0) this.powerCd -= dt;
      if (this.buffT > 0) {
        this.buffT -= dt;
        this.body.armMat.emissive.setHex(this.buffT > 0 ? 0x2a4458 : 0x000000);
      }
      if (!this.type.sprinter) this.mouthSmoke(dt, game); // Kız Dev'in yüzü dumanla örtülmesin
      if (this.introT > 0) {
        this.intro(dt, game);
        return;
      }
    }
    if (this.ally) {
      this.updateAlly(dt, game);
      return;
    }
    // Arada bir kendi sesini çıkarır; kovalarken daha sık.
    this.talkT -= dt;
    if (this.talkT <= 0) {
      const busy = this.state === 'chase';
      this.talkT = (busy ? 3 : 5) + Math.random() * (busy ? 4 : 8);
      if (this.state === 'downed') this.say('pain', 0.7);
      else if (this.state === 'wander' || busy) this.say(this.voice);
    }

    const dx = p.pos.x - this.pos.x;
    const dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const dy = p.pos.y - this.pos.y;
    const titan = p.mode === 'titan';
    // Başka bir devin elindeki oyuncuya saldırılmaz.
    // Dev formunda: devler yalnızca Hücum Devi'ne kendiliğinden saldırır (vurulan, görevli ve bölüm sonu devleri hariç).
    const spared = titan && ignoresTitan(p.titan.def.id, { provoked: this.provoked, boss: this.type.kind === 'boss', tagged: this.tag !== '', raid: !!this.raid });
    // Güvertedeki nöbetçi yalnızca güverteye yakın avını görür.
    const near = !this.deck || (dy > -5 && dy < 45);
    const targetable = near && !spared && !p.dead && (!p.inTown || this.tag === 'trial') && !game.cocoon.active && (p.grabbedBy === null || p.grabbedBy === this);
    const slow = this.slowT > 0 ? 0.45 : 1;
    const speed = this.type.speed * (0.8 + this.h / 40) * CFG.giantPace.walk * slow * (this.commandT > 0 ? 1.3 : 1) * this.gaitMul(dist);
    if (this.state !== 'wander') {
      this.sitting = false;
      this.lookT = 0;
      this.pivot = false;
    }
    this.turning = false;
    const commanded = this.commandT > 0 && dist < 700;
    const blind = this.blindT > 0 || !!this.type.sightless;
    let move = 0;
    let moveYaw = this.yaw;
    this.moving = false;
    const armed = this.armlessT <= 0;
    // Suru yıkmaya gelen dev yıkıcı, el uzatamadığı (havadaki ya da surun üstündeki) avla uğraşmaz: işine döner.
    const beyond = !!this.raid?.siege && this.lowArms && !titan && dy >= LOW_REACH;
    // İşaret fişeği: av yakında değilse dev fişeğin yandığı yere yürür ve orada dolanır.
    const lured = this.lureT > 0 && (this.state === 'wander' || this.state === 'chase') && dist > CFG.flare.notice;
    if (lured) {
      const lx = this.lureX - this.pos.x;
      const lz = this.lureZ - this.pos.z;
      const ld = Math.hypot(lx, lz);
      moveYaw = ld > 10 ? Math.atan2(lx, lz) : this.yaw + Math.sin(this.stateT * 0.7 + this.phase) * 0.8;
      move = speed * (ld > 10 ? CFG.giantPace.chase : 0.3);
      if (this.state !== 'chase') this.setState('chase');
    } else switch (this.state) {
      case 'wander': {
        if (this.raid) {
          // Baskın: hedefe yürür, varınca yumruklarıyla yıkar; ancak yakınına gelen avı fark eder.
          const R = this.raid;
          const gx = R.x - this.pos.x;
          const gz = R.z - this.pos.z;
          moveYaw = Math.atan2(gx, gz);
          if (Math.hypot(gx, gz) > R.r) move = speed * (R.siege ? 1 : 1.35);
          else if (this.attackCd <= 0 && !R.march) {
            this.attackKind = 'smash';
            // Dev yıkıcı suru yumruklamaz: elleriyle bastırıp tekmeler.
            this.wallScene = R.siege && this.h > 30 && !this.type.crawl ? wallFront(this.pos.x, this.pos.z, this.h * 0.8, false) : null;
            this.setState('windup');
            this.say('grunt', R.siege ? 3 : 1.2);
            break;
          }
          // `focus`: hedefine kilitlenmiş dev avı ancak dibine gelince fark eder.
          if (targetable && !beyond && !(R.focus && R.siege) && dist < (blind ? this.blindSense : R.focus ? this.h * 1.2 + 10 : this.type.aggro * 0.45 * p.sightMult) && this.eyesOn(dt, dx, dz)) {
            this.setState('chase');
            this.say(this.type.kind === 'boss' ? 'growl' : this.voice, this.type.kind === 'boss' ? 2.5 : 1.2);
          }
          break;
        }
        if (this.wildSmash(game, dist)) break;
        this.wanderT -= dt;
        if (this.wanderT <= 0) {
          this.wanderT = 3 + Math.random() * 5;
          this.wanderYaw = Math.random() * 6.28;
          if (this.home) this.wanderYaw = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z) + (Math.random() - 0.5);
          else if (!this.type.erratic && !this.type.crawl && Math.random() < CFG.life.lookChance) {
            // Durup etrafına bakar; ardından çoğu kez arkasına döner ve o yöne yürür.
            const L = CFG.life;
            this.lookDur = this.lookT = L.look[0] + Math.random() * (L.look[1] - L.look[0]);
            this.wanderT += this.lookT;
            this.wanderYaw = this.yaw + (Math.random() < L.around ? Math.PI : 0) + (Math.random() - 0.5) * 1.6;
            this.pivot = true;
          }
        }
        const homeDist = this.home ? Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) : 99;
        if (!this.home || homeDist > 12) {
          move = speed * (this.home ? 0.8 : 0.35);
          moveYaw = this.wanderYaw;
        }
        if (this.lookT > 0) {
          this.lookT -= dt;
          move = 0;
          moveYaw = this.yaw;
        } else if (this.pivot) {
          // Yerinde döner: yüzü yeni yöne gelene dek yürümez.
          moveYaw = this.wanderYaw;
          if (Math.abs(angDiff(this.wanderYaw, this.yaw)) > 0.35) {
            move = 0;
            this.turning = true;
          } else this.pivot = false;
        }
        // Kapşon giyen oyuncu ancak daha yakından fark edilir.
        // Kör dev avını ancak dibindeyken sezer.
        const sight = blind ? this.blindSense : this.type.aggro * p.sightMult * (this.shortSighted && p.mode !== 'titan' ? CFG.sight.far : 1);
        const aggro = this.home && !blind ? Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) < sight : dist < sight;
        // Uysal ve izleyen devler avını görünce yalnızca ona döner.
        if (targetable && aggro && this.holdsBack(dist) && !this.sits) {
          move = 0;
          moveYaw = Math.atan2(dx, dz);
        } else
        if (targetable && ((aggro && this.eyesOn(dt, dx, dz)) || commanded)) {
          this.setState('chase');
          // Avını fark etti: hızlı türler çığlık atar, diğerleri kendi sesiyle seslenir.
          if (this.type.screamer && !this.screamed && dist < 170 * p.sightMult) {
            this.screamed = true;
            this.screamT = 1.7;
            this.say('shriek', 3.5);
            game.onScream(this);
          } else if (this.type.kind === 'runner' || this.type.kind === 'leaper' || this.type.crawl) this.say('shriek', 1.2);
          else this.say(this.type.kind === 'boss' ? 'growl' : this.voice, this.type.kind === 'boss' ? 2.5 : 1.2);
        }
        break;
      }
      case 'chase': {
        if (this.type.snapsHook && !this.warned && dist < 160 && p.mode !== 'titan') {
          this.warned = true;
          game.hud.toast(`${this.type.name} seni gördü — üstüne kanca atma, koparır; ağaca ya da eve tutun`);
        }
        // Yürüyüş kolu: avı uzaktayken (ya da Koruyucu Dev'in içindeyken) dev, koldaki yerini korur.
        const post = this.slot;
        if (post && (dist > CFG.march.engage || p.ridingT > 0)) {
          const sx = post.x - this.pos.x;
          const sz = post.z - this.pos.z;
          const far = Math.hypot(sx, sz);
          moveYaw = far > 10 ? Math.atan2(sx, sz) : post.yaw;
          if (far > 3) move = Math.min(post.speed * 1.5 + 3, far * 0.6);
          // Kol surda durmaz: önünü kesen suru tekmeyle yıkar.
          if (this.wallBlockT > 0 && far > 40 && this.attackCd <= 0) {
            this.attackKind = 'wallkick';
            this.wallScene = wallFront(this.pos.x, this.pos.z, this.h * 0.6);
            this.setState('windup');
            this.say('growl', 3);
          }
          break;
        }
        const leashed = this.home !== null && Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z) > this.type.aggro * 1.3;
        // Baskındaki dev uzaklaşan avın peşine düşmez, hedefine döner.
        const raidBack = this.raid !== null && (beyond || (this.raid.focus && this.raid.siege) || dist > (this.raid.focus ? this.h * 1.6 + 16 : this.type.aggro * 0.6));
        if (!targetable || (!commanded && (dist > this.type.aggro * 1.7 * p.sightMult || leashed || raidBack))) {
          this.setState('wander');
          break;
        }
        moveYaw = Math.atan2(dx, dz);
        // Koruyucu Dev, avı kendi içindeyken onu kovalamaz: başkente doğru yürümeyi sürdürür, önüne çıkan suru yıkar.
        const within = this.long !== null && (p.ridingT > 0 || this.ridden(p));
        if (within) moveYaw = Math.atan2(-this.pos.x, -this.pos.z);
        const reach = this.reach(titan);
        if (blind) {
          // Kör: avını uzaklaşınca kaybeder; yakındaysa el yordamıyla, sendeleyerek ona yönelir ve savurur.
          if (dist > this.blindSense * 2.2 && !commanded) {
            this.setState('wander');
            break;
          }
          moveYaw += Math.sin(this.stateT * 1.7 + this.phase) * 0.7;
          if (dist > reach * 0.7) move = speed * 0.55;
          if (armed && dist < reach && dy < this.armTop(titan) && this.attackCd <= 0) {
            this.attackKind = this.heavy ? 'stomp' : 'swipe';
            this.setState('windup');
            this.say('grunt');
          }
          break;
        }
        if (this.screamT > 0) {
          this.screamT -= dt; // çığlık atarken olduğu yerde durur
          break;
        }
        // Canavar Dev: yakınında dev varsa kükreyip onları avına salar; uzaktan kaya atar ya da kaya ezip parça saçar.
        if (this.type.shepherd) {
          if (this.commandCd <= 0 && game.giants.some((o) => o !== this && o.alive && !o.heavy && Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z) < 320)) {
            this.attackKind = 'command';
            this.setState('windup');
            this.say('growl', 3);
            break;
          }
          if (armed && dist > 45 && dist < 280) {
            if (this.attackCd <= 0) {
              const big = Math.random() < 0.55;
              this.attackKind = big ? 'boulder' : 'shard';
              game.boulders.grip(this, big ? 2.4 : 1.3, () => this.handsWorld());
              this.setState('windup');
              this.say('grunt', 2);
            }
            break; // menzildeyken yerinde durup atar
          }
        }
        // Tırmanıcı: avı bir dev ağacın dalındaysa ya da yapraklarının üstündeyse gövdeye koşar ve tırmanır.
        if (this.type.climber && dy > this.h * 0.9 && p.mode === 'foot') {
          const tree = game.world.giantTreeNear(p.pos.x, p.pos.z, 45);
          if (tree) {
            const ax = this.pos.x - tree.x;
            const az = this.pos.z - tree.z;
            const al = Math.hypot(ax, az) || 1;
            const R = trunkR(tree, this.pos.y) + this.radius + 0.4;
            const tx = tree.x + (ax / al) * R;
            const tz = tree.z + (az / al) * R;
            moveYaw = Math.atan2(tx - this.pos.x, tz - this.pos.z);
            if (Math.hypot(tx - this.pos.x, tz - this.pos.z) < 3) {
              this.climbTree = tree;
              this.setState('climb');
              this.say('shriek', 1.2);
            } else move = speed * CFG.giantPace.chase;
            break;
          }
        }
        // Dev yıkıcı: sura takıldıysa ya da avı dibindeyse ayağını kaldırıp tekme atar (sur yıkılır, geniş alana vurur).
        if (this.type.colossal && this.attackCd <= 0 && (this.wallBlockT > 0 || (dist < this.reach(titan) * 1.2 && (titan || dy < this.h * CFG.colossus.kickH) && !this.ridden(p)))) {
          this.attackKind = 'wallkick';
          this.wallScene = this.wallBlockT > 0 && !this.type.crawl ? wallFront(this.pos.x, this.pos.z, this.h * 0.6) : null;
          this.setState('windup');
          this.say('growl', 3);
          break;
        }
        // Toslayan: uzaktaki avına başını eğip hızla koşar.
        if (this.type.charger && this.chargeCd <= 0 && this.attackCd <= 0 && dist > 25 && dist < 90 && dy < this.h * 0.6) {
          this.attackKind = 'charge';
          this.setState('windup');
          this.say('growl', 1.6);
          break;
        }
        // Dönüşümcü, formunun güçlerinden mesafeye uyanını kullanır.
        if (this.form && this.powerCd <= 0 && !(this.lowArms && !titan && dy >= LOW_REACH)) {
          const ab = this.pickPower(dist);
          if (ab) {
            this.power = ab;
            this.attackKind = 'power';
            this.setState('windup');
            this.say('growl', 2);
            break;
          }
        }
        // Kapaklanma: yaya avı yumruk erimine girmeden boyunun yettiği yerdeyse üstüne boylu boyunca atılır.
        if (armed && !this.heavy && !this.type.crawl && !this.form && this.h >= 5.5 && this.diveCd <= 0 && this.attackCd <= 0 && p.mode === 'foot' && dy < 5 && dist > this.reach(titan) && dist < this.h * 0.95) {
          this.attackKind = 'dive';
          this.setState('windup');
          this.say('growl', 1.4);
          break;
        }
        // Yıkıp dökme: avı uzaktaysa üstüne çakılır, ağaç fırlatır ya da evin molozunu savurur.
        if (!this.deck && this.tryRampage(game, dist, dy, armed)) break;
        // Taşçı uzaktan atar: menzile girince durur, çok yaklaşılırsa yumrukla karşılar.
        const holds = armed && this.type.thrower === true && dist > 36 && dist < 125;
        if ((dist > reach * 0.7 || within) && !holds) move = speed * CFG.giantPace.chase * (this.type.sprinter && p.mode === 'mounted' ? CFG.huntress.mountedChase : 1);
        if (holds && this.attackCd <= 0) {
          this.attackKind = 'throw';
          this.setState('windup');
          this.say('grunt');
        } else if (armed && dist < reach && dy < this.armTop(titan) && this.attackCd <= 0) {
          // İri dev, havadaki avcıya elini kaldırmaz: yalnızca yerdekini ezer ve tekmeler.
          if (this.heavy) this.attackKind = titan || dy < 8 ? (Math.random() < 0.35 ? 'kick' : 'stomp') : 'swipe';
          else this.attackKind = pickMelee({ crawl: !!this.type.crawl, titan, low: dy < this.h * 0.5, grabChance: this.grabChance, grabRoll: Math.random(), biteRoll: Math.random(), kickRoll: Math.random() });
          this.setState('windup');
          this.say(this.attackKind === 'bite' ? 'growl' : 'grunt');
        } else if ((this.type.kind === 'leaper' || this.type.leaps) && this.leapCd <= 0 && !p.onGround && p.mode === 'foot' && dist > 12 && dist < 60) {
          const T = Math.min(1.3, Math.max(0.6, dist / 35));
          const tx = p.pos.x + p.vel.x * T * 0.6;
          const tz = p.pos.z + p.vel.z * T * 0.6;
          const ty = Math.max(game.world.heightAt(tx, tz), p.pos.y + p.vel.y * T * 0.3 - this.h * 0.6);
          this.vel.set((tx - this.pos.x) / T, (ty - this.pos.y) / T + 0.5 * LEAP_G * T, (tz - this.pos.z) / T);
          this.leapHit = false;
          this.leapCd = 6;
          this.setState('leap');
        }
        break;
      }
      case 'windup': {
        moveYaw = this.attackKind === 'smash' && this.raid ? Math.atan2(this.raid.x - this.pos.x, this.raid.z - this.pos.z) : Math.atan2(dx, dz);
        if (this.attackKind === 'pound' || this.attackKind === 'bash') moveYaw = Math.atan2(this.poundAt.x - this.pos.x, this.poundAt.z - this.pos.z);
        if (this.attackKind === 'hurl' && this.tree) {
          const t = this.tree;
          if (this.stateT < RAMPAGE.hurl.lift) moveYaw = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
          else {
            // Ağaç topraktan kopar, başının üstüne kalkar.
            this.tree = null;
            game.timber.grip(this, t, () => this.handsWorld(), () => this.yaw, this.h * 2.2);
          }
        }
        if (this.wallScene) {
          this.playWall(dt, game);
          moveYaw = this.wallScene.yaw;
        }
        const wind = this.wallScene ? WALL_HIT : this.attackKind === 'power' ? (this.power?.kind === 'beam' ? 1.3 : 1.05) : this.attackKind === 'stomp' ? 1.2 : this.attackKind === 'throw' ? 1.05 : this.attackKind === 'pound' ? RAMPAGE.crouch : this.attackKind === 'hurl' ? RAMPAGE.hurl.wind : this.attackKind === 'bash' ? 0.9 : this.attackKind === 'grab' ? 0.9 : this.attackKind === 'bite' ? CFG.bite.windup : this.attackKind === 'kick' ? CFG.giantKick.windup : this.attackKind === 'smash' ? (this.raid?.siege ? 1.7 : 1.05) : this.attackKind === 'charge' ? 0.9 : this.attackKind === 'boulder' ? 1.8 : this.attackKind === 'shard' ? 1.4 : this.attackKind === 'command' ? 1.3 : this.attackKind === 'wallkick' ? CFG.colossus.windup : 0.75;
        // Kaya ezerken avucundan toz ve kırıntı dökülür.
        if (this.attackKind === 'shard' && this.stateT > 0.8 && Math.random() < 0.4) game.particles.burst(this.handsWorld(), 3, 6, 0.6, 0xa39a86, this.h * 0.04);
        if (this.attackKind === 'power') this.telegraph(game);
        if (this.stateT > wind) {
          this.attackCd = this.heavy ? 2.4 : 1.5;
          const k = this.attackKind;
          if (!this.strike(game)) this.setState('recover');
          // Yumruk, tekme ve ezme boşa gitse de değdiği evi ve ağacı kırar.
          if (this.h >= RAMPAGE.bash.minH && (k === 'swipe' || k === 'kick' || k === 'stomp') && !this.ally) {
            const f = k === 'stomp' ? 0 : this.h * 0.35;
            game.demolition.rampage(this.pos.x + Math.sin(this.yaw) * f, this.pos.z + Math.cos(this.yaw) * f, this.h * 0.24, this.pos, 2);
          }
        }
        break;
      }
      case 'guard': {
        // Gard: kollar yüzün önünde, avına dönük; yavaşça yaklaşır. Gardı indirince hemen karşılık verir.
        moveYaw = Math.atan2(dx, dz);
        if (dist > this.reach(titan) * 0.9) move = speed * 0.35;
        if (this.stateT > this.guardDur || !titan) {
          this.attackCd = 0;
          this.setState('chase');
        }
        break;
      }
      case 'climb': {
        // Tırmanış: gövdeye sarılı, avının olduğu yana doğru dolanarak yukarı çıkar; yetişince ona atılır.
        const t = this.climbTree;
        if (!t) {
          this.setState('leap');
          break;
        }
        const cur = Math.atan2(this.pos.x - t.x, this.pos.z - t.z);
        const ang = turnToward(cur, Math.atan2(p.pos.x - t.x, p.pos.z - t.z), 0.9 * dt);
        const R = trunkR(t, this.pos.y) + this.radius * 0.8;
        this.pos.x = t.x + Math.sin(ang) * R;
        this.pos.z = t.z + Math.cos(ang) * R;
        moveYaw = ang + Math.PI; // yüzü gövdeye dönük
        const targetY = Math.min(t.y + t.h * 0.86, p.pos.y - this.h * 0.35);
        if (this.pos.y < targetY) {
          this.pos.y = Math.min(targetY, this.pos.y + 8 * dt);
          this.phase += dt * 7;
          this.moving = true;
        }
        const ground = game.world.heightAt(p.pos.x, p.pos.z);
        const lost = p.dead || p.mode !== 'foot' || (p.onGround && p.pos.y - ground < 6) || Math.hypot(p.pos.x - t.x, p.pos.z - t.z) > 70 || this.stateT > 30;
        v.set(this.pos.x, this.pos.y + this.h * 0.6, this.pos.z);
        if (lost) {
          // Av indi ya da uzaklaştı: gövdeden bırakıp düşer.
          this.vel.set(-Math.sin(ang + Math.PI) * 3, 0, -Math.cos(ang + Math.PI) * 3);
          this.leapHit = true;
          this.setState('leap');
        } else if (this.pos.y >= targetY - 1 && v.distanceTo(p.pos) < 34 && this.leapCd <= 0) {
          const T = 0.65;
          this.vel.set((p.pos.x - this.pos.x) / T, (p.pos.y - this.h * 0.4 - this.pos.y) / T + 0.5 * LEAP_G * T, (p.pos.z - this.pos.z) / T);
          this.leapHit = false;
          this.leapCd = 3.5;
          this.say('shriek', 1.5);
          this.setState('leap');
        }
        break;
      }
      case 'rush': {
        // Atılım: yönü kilitli, hızla ileri savrulur; yolundaki avı çarpıp fırlatır.
        const step = this.rushSpeed * dt;
        this.pos.x += Math.sin(this.yaw) * step;
        this.pos.z += Math.cos(this.yaw) * step;
        this.stride(step, dt);
        this.moving = true;
        // Ağaçlar ve binalar atılımı durdurur; toslayan çarpınca sersemler.
        if (this.type.kind !== 'boss' && game.world.resolve(this.pos, this.radius, OBSTACLES) && this.type.charger) {
          game.audio.stomp(0.9);
          game.shakeCam(Math.max(0, 0.6 - dist / 150));
          game.particles.burst(v.set(this.pos.x, this.pos.y + this.h * 0.75, this.pos.z), 20, 10, 0.8, 0x8a6a48, 2);
          this.stun(1.8);
          break;
        }
        if (!this.rushHit && !p.dead) {
          const reachR = this.radius + (titan ? p.titan.def.radius : 1.5) + 2;
          if (dist < reachR && dy < this.h) {
            this.rushHit = true;
            this.hurt(p, (this.type.dmg + this.h * 1.2) * CFG.giantPower.dmg * 0.9, this.pos, 30);
            game.shakeCam(0.8);
          }
        }
        if (Math.random() < 0.5) game.particles.emit(this.pos.x, this.pos.y + 1, this.pos.z, 0, 4, 0, 0.8, 0xa39a86);
        if (this.stateT > this.rushTime) {
          this.breaching = false;
          this.setState('recover');
        }
        break;
      }
      case 'grab': {
        if (p.grabbedBy !== this) {
          // Oyuncu kurtuldu ya da başka bir nedenle bırakıldı.
          this.attackCd = 2;
          this.setState('recover');
        } else if (this.stateT >= this.eatTime) {
          p.bitten(CFG.grab.biteBase + CFG.grab.bitePerM * this.h, this);
          this.attackCd = 2.5;
          this.setState('recover');
        }
        break;
      }
      case 'recover':
        // Kükreyen dev kükreyişi bitene dek yerinde kalır.
        if (this.stateT > 0.8 && this.roarT <= 0) {
          const wild = this.wildAct;
          this.wildAct = false;
          this.setState(wild ? 'wander' : 'chase');
        }
        break;
      case 'stunned':
        if (this.stateT > this.stunDur) this.setState('chase');
        break;
      case 'downed':
        if (this.stateT > (this.downFor || this.type.downTime)) this.setState('rising');
        break;
      case 'rising':
        if (this.stateT > 1) {
          this.legCuts = this.type.legCuts;
          this.body.shinR.scale.setScalar(1);
          this.downFor = 0;
          this.setState('chase');
        }
        break;
      case 'leap': {
        this.vel.y -= LEAP_G * (this.pounding && this.vel.y < 0 ? RAMPAGE.plunge : 1) * dt;
        this.pos.addScaledVector(this.vel, dt);
        if (this.pounding) {
          // Çakılacağı yer kızıl halkalarla belli olur: kaçmak için birkaç saniye vardır.
          this.markT -= dt;
          if (this.markT <= 0) {
            this.markT = 0.32;
            game.rings.spawn(this.poundAt.x, this.poundAt.y + 0.4, this.poundAt.z, poundRadius(this.h), 0xff3b2f, 0.5);
          }
        }
        if (!this.leapHit && !p.dead) {
          v.set(this.pos.x, this.pos.y + this.h * 0.6, this.pos.z);
          if (v.distanceTo(p.pos) < this.h * 0.45 + 1.4) {
            this.leapHit = true;
            this.hurt(p, (this.type.dmg + this.h) * CFG.giantPower.dmg, this.pos, 16);
          }
        }
        const gy = game.world.heightAt(this.pos.x, this.pos.z);
        if (this.pos.y <= gy && this.vel.y < 0) {
          this.pos.y = gy;
          if (this.pounding) {
            this.attackCd = 1.2;
            this.crash(game);
            this.setState('recover');
            break;
          }
          game.audio.stomp();
          game.rings.spawn(this.pos.x, gy, this.pos.z, this.h * 0.6 + 4, 0xd8cdb4, 0.5);
          this.attackCd = 1;
          if (this.thrown) {
            // Fırlatılan dev yere çakılır ve devrilir: ensesi bir süre açıktır.
            this.thrown = false;
            game.shakeCam(Math.max(0, 0.7 - Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) / 120));
            game.smoke.burst(v.set(this.pos.x, gy + 1, this.pos.z), 10, 8, 1.6, 0xa39a86, this.h * 0.4, 1.5, 3 + this.h * 0.2, 1.4);
            this.hp -= this.maxHp * 0.15;
            if (this.hp <= 0) {
              this.die(game, 'titan', p.pos);
              break;
            }
            this.setState('downed');
            this.say('pain', 1.3);
          } else this.setState('recover');
        }
        break;
      }
    }

    if (this.type.erratic && move > 0) {
      // Anormal: sarsak, düzensiz koşu; ara sıra yana kırar, birden hızlanır.
      this.jinkT -= dt;
      this.burstT -= dt;
      if (this.jinkT <= 0) {
        this.jinkT = 0.6 + Math.random() * 1.4;
        this.jinkSign = Math.random() < 0.5 ? -1 : 1;
        if (Math.random() < 0.35) this.burstT = 0.5 + Math.random() * 0.5;
      }
      moveYaw += Math.sin(this.stateT * 5.3 + this.phase * 0.4) * 0.45 + (this.jinkT > 0.3 ? this.jinkSign * 0.7 : 0);
      move *= 1.2 + (this.burstT > 0 ? 0.9 : 0);
    }
    // Oturan dev avını fark edene dek yerinden kalkmaz.
    if (this.sits || this.hopN > 0) move = 0;
    if (this.turning && move <= 0) this.phase += dt * 5;
    if (this.state !== 'leap') {
      if (this.avoidT > 0) {
        this.avoidT -= dt;
        moveYaw += this.avoidSign * 1.3;
      } else {
        this.sinceAvoid += dt;
      }
      this.yaw = turnToward(this.yaw, moveYaw, this.type.turn * CFG.giantPace.turn * (this.avoidT > 0 ? 2.5 : 1) * dt);
      if (move > 0) {
        const sx = Math.sin(this.yaw);
        const sz = Math.cos(this.yaw);
        const step = move * dt;
        this.pos.x += sx * step;
        this.pos.z += sz * step;
        // Ağaç ve binalar engeldir; takılınca engelin yanından dolanır.
        if (this.type.kind !== 'boss' && !this.deck) {
          const ax = this.pos.x;
          const az = this.pos.z;
          if (game.world.resolve(this.pos, this.radius, OBSTACLES)) {
            const px = this.pos.x - ax;
            const pz = this.pos.z - az;
            const progress = 1 + (px * sx + pz * sz) / step;
            if (progress < 0.4 && this.avoidT <= 0) {
              // Aynı engele art arda takılırsa yön değiştirmeden dolanmayı sürdür.
              if (this.sinceAvoid > 4) {
                const side = px * sz - pz * sx;
                this.avoidSign = Math.abs(side) > step * 0.05 ? Math.sign(side) : Math.random() < 0.5 ? -1 : 1;
                this.avoidLen = 1.2;
              } else {
                this.avoidLen = Math.min(4, this.avoidLen + 0.8);
              }
              this.avoidT = this.avoidLen;
              this.sinceAvoid = 0;
            }
          }
        }
        this.stride(step, dt);
        // Her yarım yürüyüş döngüsünde bir ayak yere basar.
        const stepNo = stepIndex(this.phase);
        if (stepNo !== this.stepNo) {
          this.stepNo = stepNo;
          if (this.alt < 1 && dist < 40 + this.h * 5) game.audio.footstep(this.h, this.pos.x, this.pos.z);
          if (this.alt < 1) this.tremor(game, dist);
          if (this.type.colossal) this.footprint(game);
        }
        this.moving = true;
      }
      if (this.type.flies) this.fly(dt, game, dist);
      else if (this.alt > 0) {
        this.fallV += LEAP_G * 1.5 * dt;
        this.alt = Math.max(0, this.alt - this.fallV * dt);
        if (this.alt === 0) {
          this.fallV = 0;
          game.audio.stomp(0.7);
          game.shakeCam(Math.max(0, 0.6 - dist / 100));
        }
      }
      // (Uçan dev bu arada çakılmak için sıçramış olabilir: o zaman yüksekliği yayı belirler.)
      if (this.state !== 'climb' && (this.state as GiantState) !== 'leap') this.pos.y = this.floorY(game) + this.alt;
    }
    // Devler şehre ve Taç Suru kasabalarına giremez; surlardan yalnızca kapılardan geçer.
    const r = Math.hypot(this.pos.x, this.pos.z);
    // Görünmez bir çizgide değil, surun dibinde dururlar: kapı kemerinin ağzına kadar gelirler.
    const minR = CFG.world.walls[0].r + HALF_T + this.radius + 1;
    if (this.deck) this.deck.hold(this.pos, this.radius + 0.6);
    const kept = !this.townFree && !this.deck;
    if (kept && r < minR && r > 0.01) {
      this.pos.x *= minR / r;
      this.pos.z *= minR / r;
    }
    for (let i = 0; i < 4; i++) {
      const d = DISTRICTS[i];
      const dx = this.pos.x - d.x;
      const dz = this.pos.z - d.z;
      const l = Math.hypot(dx, dz);
      const min = d.r + HALF_T + this.radius + 1;
      if (kept && l < min && l > 0.01) {
        this.pos.x = d.x + (dx / l) * min;
        this.pos.z = d.z + (dz / l) * min;
      }
    }
    // Gövde (omuzlar, kollar) merkezden geniştir: sura gömülmesin diye daha geniş itilir; kemere sığmayan kapıdan geçemez.
    // İri devler yürürken ve atılırken yolundaki evleri ezip geçer; çok iriler ve atılanlar yapıları da yıkar.
    this.trampleT -= dt;
    if (this.trampleT <= 0 && (this.moving || this.state === 'rush') && this.h >= CFG.trample.minH && !this.deck) {
      this.trampleT = 0.25;
      const rushing = this.state === 'rush';
      // Kemik gövde yerden yüksektir: yalnızca ellerinin bastığı yer ezilir.
      if (this.long) for (let i = 0; i < 2; i++) game.demolition.smash(this.footWorld(i, v).x, v.z, 20, this.pos, true, false);
      else game.demolition.smash(this.pos.x, this.pos.z, this.bodyR * (rushing ? 1.3 : 1.05), this.pos, rushing || this.h >= CFG.trample.structuresH, false);
      // İri dev kovalarken önündeki ağaçları da devirir (tosladığı ağaç toslayanı yine durdurur).
      if (!rushing && this.h >= RAMPAGE.treesH && (this.state === 'chase' || this.heavy) && !game.raid.active && !game.trials.active) game.timber.fellNear(this.pos.x, this.pos.z, this.radius + 2.6, this.pos, 2);
    }
    if (this.tether && this.alive) {
      this.napeWorld(v);
      game.crystals.holdTether(this.tether, this.pos, v);
    }
    const walled = this.state !== 'leap' && !this.deck && wallPush(this.pos, this.bodyR, 0, this.h);
    if (walled && this.type.colossal) this.wallBlockT = 1.5;
    if (walled && this.breaching && this.state === 'rush') {
      // Toslayış sura ulaştı: gedik açılır, dev bir an sersemler.
      this.breaching = false;
      game.breaker.onImpact(this);
      this.stun(2.2);
    }
    b.root.rotation.y = this.yaw;
    // Baş avına döner: kovalarken ve saldırırken ona bakar.
    const hunting = this.state === 'chase' || this.state === 'windup' || this.state === 'recover' || this.state === 'guard';
    this.lookYaw = hunting && dist < 300 ? Math.max(-0.7, Math.min(0.7, angDiff(Math.atan2(dx, dz), this.yaw))) : this.lookT > 0 ? Math.sin((this.lookDur - this.lookT) * 1.5) * 1.0 : Math.sin(this.phase * 0.21 + this.stateT * 0.4) * 0.35;
    this.animate(dt, dy, dist);
  }

  // ---------------------------------------------------------------- dönüşümcü
  /** Mesafeye uyan güçlerden birini seçer; uyan yoksa null (yürür ya da yumruklar). */
  private pickPower(dist: number): Ability | null {
    const f = this.form;
    if (!f) return null;
    const fits = [f.q, f.e].filter((ab) => {
      switch (ab.kind) {
        case 'stun':
          return dist < ab.radius * 0.6;
        case 'buff':
          return this.buffT <= 0 && dist < 90;
        case 'rush':
          return dist > 18 && dist < 120;
        case 'burst':
          return dist < ab.radius * 0.8 + 4;
        case 'beam':
          return dist > 15 && dist < ab.length * 0.9;
        case 'throw':
          return dist > 35 && dist < 200;
      }
      return false;
    });
    return fits.length ? fits[Math.floor(Math.random() * fits.length)] : null;
  }

  /** Gücün vuruş anı. Durum değiştiyse (atılım) true döner. */
  private castPower(game: Game, dmg: number, dist: number, dx: number, dz: number, titan: boolean) {
    const ab = this.power;
    const f = this.form;
    if (!ab || !f) return false;
    const p = game.player;
    this.powerCd = ab.cd * 1.6 + 3 + Math.random() * 3;
    const near = Math.max(0, 1 - dist / 260);
    const bodyR = titan ? p.titan.def.radius : 1;
    switch (ab.kind) {
      case 'stun': {
        // Kükreme: sarsıcı ses dalgası avı savurur, kancaları koparır.
        const r = ab.radius * 0.6;
        this.roar(game, CFG.roar.shifter);
        game.audio.roar();
        game.shakeCam(0.4 + near);
        game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, r, f.color, 0.7);
        this.head(v);
        game.particles.burst(v, 40, 30, 0.8, f.color, 2);
        if (dist < r + bodyR) this.hurt(p, dmg * 0.4, this.pos, 26);
        break;
      }
      case 'buff':
        // Taş deri: kollar sertleşir, bir süre daha ağır vurur.
        this.buffT = ab.dur;
        game.audio.clang();
        this.head(v);
        game.particles.burst(v, 30, 14, 0.8, 0xbfe0ff, this.h * 0.1);
        break;
      case 'rush':
        this.yaw = Math.atan2(dx, dz);
        this.rushSpeed = Math.max(40, ab.speed * 0.7);
        this.rushTime = Math.min(1.6, Math.max(0.4, dist / this.rushSpeed + 0.2));
        this.rushHit = false;
        game.audio.gas();
        game.audio.swing();
        this.setState('rush');
        return true;
      case 'burst': {
        const r = ab.radius * 0.8;
        if (this.type.crystal) game.crystals.burst(this.pos.x, this.pos.z, r, 26, this.h * 0.5);
        game.audio.stomp();
        game.shakeCam(0.4 + near);
        game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, r, f.color, 0.6);
        game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, r * 0.6, 0xa39a86, 0.5);
        const n = Math.round(40 + r);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          game.particles.emit(this.pos.x, this.pos.y + 1, this.pos.z, Math.sin(a) * r * 1.1, 3, Math.cos(a) * r * 1.1, 1.1, f.color);
        }
        if (dist < r + bodyR && (titan || p.pos.y - this.pos.y < this.h * 0.6)) this.hurt(p, dmg * 0.8, this.pos, 26);
        break;
      }
      case 'beam': {
        // Işın: ağızdan baktığı yöne uzun, dar bir hat.
        const yaw = this.yaw;
        const sx = Math.sin(yaw);
        const sz = Math.cos(yaw);
        this.head(v);
        const y = v.y;
        for (let i = 0; i < 90; i++) {
          const d = 3 + (i / 90) * ab.length;
          game.particles.emit(this.pos.x + sx * d, y - d * 0.04 + (Math.random() - 0.5) * 2, this.pos.z + sz * d, sx * 30, (Math.random() - 0.5) * 6, sz * 30, 0.5 + Math.random() * 0.4, i % 3 === 0 ? 0xffffff : f.color);
        }
        game.audio.beam();
        game.shakeCam(0.3 + near * 0.7);
        const along = dx * sx + dz * sz;
        const side = Math.abs(dx * sz - dz * sx);
        if (along > 0 && along < ab.length && side < ab.width / 2 + bodyR + 1) {
          this.hurt(p, dmg, this.pos, 22);
          game.hud.flash('#ffffff', 0.2, 0.3);
        }
        break;
      }
      case 'throw': {
        this.handWorld(v);
        v.y += this.h * 0.2;
        const lead = Math.min(1.3, dist / 60);
        game.boulders.throw(v, p.pos.x + p.vel.x * lead * 0.7, p.pos.z + p.vel.z * lead * 0.7, dmg * 0.8, game);
        game.audio.swing();
        break;
      }
    }
    return false;
  }

  /** Güç hazırlanırken gövdeden formun renginde kıvılcımlar, ışında ağızda toplanan ışık. */
  private telegraph(game: Game) {
    const f = this.form;
    if (!f) return;
    if (this.power?.kind === 'beam') {
      this.mouth(v);
      game.particles.emit(v.x, v.y, v.z, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4, 0.3, Math.random() < 0.5 ? 0xffffff : f.color, 0, 1.6);
    } else if (Math.random() < 0.6) {
      game.particles.emit(this.pos.x + (Math.random() - 0.5) * this.radius * 2, this.pos.y + Math.random() * this.h, this.pos.z + (Math.random() - 0.5) * this.radius * 2, 0, 6, 0, 0.6, f.color, 2);
    }
  }

  private head(out: THREE.Vector3) {
    return this.body.head.getWorldPosition(out);
  }
  private mouth(out: THREE.Vector3) {
    return this.body.head.localToWorld(out.copy(MOUTH));
  }

  /** Dönüşümcünün ağzından sızan duman (yakındaysa). */
  private mouthSmoke(dt: number, game: Game) {
    this.smokeT -= dt;
    if (this.smokeT > 0) return;
    // Sakin solurken seyrek ve ince: yüz ifadesi görünsün.
    this.smokeT = this.introT > 0 && this.introT < 1.8 ? 0.03 : 0.45;
    const p = game.player.pos;
    if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) > 260) return;
    this.mouth(v);
    const roar = this.introT > 0 && this.introT < 1.8;
    const sp = (roar ? 8 : 1.2) + this.h * (roar ? 0.8 : 0.12);
    const n = roar ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const k = 0.6 + Math.random() * 0.6;
      game.smoke.emit(v.x, v.y, v.z, Math.sin(this.yaw) * sp * k + (Math.random() - 0.5) * 2, sp * 0.25 * k + Math.random(), Math.cos(this.yaw) * sp * k + (Math.random() - 0.5) * 2, 1.4 + Math.random(), Math.random() < 0.4 ? 0xd2d0cc : 0xa9a6a1, 2 + this.h * 0.08, (0.6 + this.h * 0.06) * (roar ? 1.6 : 0.5), 2.4);
    }
  }

  /** Doğuş: yıldırımın düştüğü yerde gövde buharın içinden büyür, sonra yerinde kükrer. */
  private intro(dt: number, game: Game) {
    const before = this.introT;
    this.introT -= dt;
    const grow = Math.min(1, (2.8 - this.introT) / 1);
    const c = 1.9;
    const back = 1 + (c + 1) * Math.pow(grow - 1, 3) + c * Math.pow(grow - 1, 2);
    this.body.root.scale.setScalar(this.h * (0.06 + 0.94 * back));
    if (grow < 0.9 && Math.random() < 0.7) {
      const a = Math.random() * Math.PI * 2;
      const r = this.radius * (1.1 + Math.random());
      game.particles.emit(this.pos.x + Math.sin(a) * r, this.pos.y + Math.random() * this.h * 0.6, this.pos.z + Math.cos(a) * r, Math.sin(a) * 5, 4 + Math.random() * this.h * 0.4, Math.cos(a) * 5, 1.2, 0x6e6e6e, 5, 1 + this.h * 0.07, 1.6);
    }
    if (before > 1.8 && this.introT <= 1.8) {
      this.say('growl', 3);
      const p = game.player.pos;
      game.shakeCam(Math.max(0, 1 - Math.hypot(p.x - this.pos.x, p.z - this.pos.z) / 300));
      game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, this.h * 2.4 + 20, 0xd8cdb4, 0.8);
    }
    this.pos.y = game.world.heightAt(this.pos.x, this.pos.z);
    const p = game.player.pos;
    this.yaw = turnToward(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), 2 * dt);
    this.body.root.rotation.y = this.yaw;
    if (this.introT <= 0) {
      this.body.root.scale.setScalar(this.h);
      this.setState('chase');
    }
    this.animate(dt, 0, 999, this.introT < 1.8 ? 'roar' : 'rise');
  }

  /**
   * Ölüm: kısa bir sendeleme, hızlanarak devrilme, yere çarpış (sarsıntı ve toz),
   * ardından gövdenin buharlaşarak kaybolması.
   */
  private animateDeath(dt: number, game: Game) {
    const b = this.body;
    // Ağaçta ya da havada ölen dev önce yere düşer.
    if (this.long) {
      this.crumble(dt, game);
      return;
    }
    const floor = this.floorY(game);
    if (this.pos.y > floor) {
      this.vel.y -= LEAP_G * dt;
      this.pos.y = Math.max(floor, this.pos.y + this.vel.y * dt);
    }
    const t = this.stateT;
    const fd = this.fallDir;
    const k = 1 - Math.exp(-dt * 14);
    setMood(b, -0.8, k);
    if (b.wings.length) setWings(b, 0.3, -0.4, k);
    let since = t; // yere çarpıştan beri geçen süre
    if (this.lying) {
      let arms = 0;
      let legs = 0;
      let knees: number | undefined;
      let head = 0;
      // Yerde ölüm: gövde bir kez kasılıp yaylanır, kollar bacaklar çırpınır, sonra yığılır.
      const THROE = 0.75;
      const u = Math.min(1, t / THROE);
      const fade = 1 - u;
      const arch = Math.sin(u * Math.PI) * 0.42;
      b.tilt.rotation.x = lerp(b.tilt.rotation.x, Math.PI / 2 - arch * 0.45, 1 - Math.exp(-dt * 22));
      b.chest.rotation.x = lerp(b.chest.rotation.x, -arch * 0.8, 1 - Math.exp(-dt * 22)); // sırt yay gibi gerilir
      b.chest.rotation.y = lerp(b.chest.rotation.y, 0, k);
      b.chest.rotation.z = lerp(b.chest.rotation.z, 0, k);
      head = -arch * 2 - 0.3 * fade;
      arms = -2.9 + Math.sin(t * 34) * 0.9 * fade + arch * 1.6;
      legs = Math.sin(t * 27) * 0.55 * fade;
      knees = 0.3 + Math.abs(Math.sin(t * 27)) * 0.7 * fade;
      since = t - THROE;
      if (u >= 1 && !this.impacted) {
        this.impacted = true;
        this.impact(game, 0.45);
      }
      // Açılan enseden buhar sütunu fışkırır.
      if (t < 1.6) {
        this.napeWorld(v);
        for (let i = 0; i < 3; i++) {
          game.particles.emit(v.x, v.y, v.z, (Math.random() - 0.5) * 5, 9 + Math.random() * (8 + this.h * 0.5), (Math.random() - 0.5) * 5, 1.4, i === 0 ? 0xff9a8a : 0xe4e4e4, 10);
        }
      }
      b.armL.rotation.x = lerp(b.armL.rotation.x, arms, k);
      b.armR.rotation.x = lerp(b.armR.rotation.x, arms, k);
      b.legL.rotation.x = lerp(b.legL.rotation.x, legs, k);
      b.legR.rotation.x = lerp(b.legR.rotation.x, -legs, k);
      b.head.rotation.x = lerp(b.head.rotation.x, head, k);
      b.jaw.rotation.x = lerp(b.jaw.rotation.x, 0.35, k);
      autoBend(b, k, { kneeL: knees, kneeR: knees, elbowL: -0.15, elbowR: -0.15 });
    } else {
      // Ayakta ölüm: sendeler, dizlerinin üstüne çöker, sonra gövdesi devrilir.
      const r = animateCollapse(b, t, dt, this.h, this.fall);
      since = r.since;
      if (r.kneeHit) this.impact(game, 0.4, 0.18);
      if (r.impactHit) {
        this.impacted = true;
        this.impact(game);
      }
    }

    // Buhar: önce enseden, yere serilince tüm gövdeden.
    this.steamT -= dt;
    if (this.steamT <= 0) {
      this.steamT = 0.05;
      if (since > 0) {
        const along = Math.random() * this.h * 0.9 * fd;
        game.particles.emit(
          this.pos.x + Math.sin(this.yaw) * along + (Math.random() - 0.5) * this.h * 0.25,
          this.pos.y + this.h * 0.08,
          this.pos.z + Math.cos(this.yaw) * along + (Math.random() - 0.5) * this.h * 0.25,
          0,
          2 + this.h * 0.15,
          0,
          2.2,
          0xc4c4c4,
          8,
        );
      } else {
        this.napeWorld(v);
        game.particles.emit(v.x, v.y, v.z, (Math.random() - 0.5) * 4, 3, (Math.random() - 0.5) * 4, 1.6, 0xd0d0d0, 9);
      }
    }
    // Yerde yavaşça buhara dönüşüp erir; altından iskeleti çıkar ve bir süre yerde kalır.
    const DS = CFG.dissolve;
    if (since > DS.start) {
      if (!this.boned) {
        this.boned = true;
        game.remains.spawn(this.pos.x, this.pos.z, this.yaw, this.h, fd);
      }
      const u = Math.min(1, (since - DS.start) / DS.time);
      // Et önce yavaş, sonra hızla incelir.
      const o = 1 - u * u;
      for (const m of b.mats) m.opacity = o;
      // Eriyen gövdeden gür buhar yükselir.
      this.meltT -= dt;
      if (this.meltT <= 0 && u < 1) {
        this.meltT = 0.06;
        const along = Math.random() * this.h * 0.92 * fd;
        v.set(this.pos.x + Math.sin(this.yaw) * along + (Math.random() - 0.5) * this.h * 0.2, this.pos.y + this.h * 0.07, this.pos.z + Math.cos(this.yaw) * along + (Math.random() - 0.5) * this.h * 0.2);
        game.smoke.burst(v, 2, 1.5 + this.h * 0.05, 2.6, u < 0.3 ? 0xf2d8cc : 0xe8e8e8, this.h * 0.14, 2.2 + this.h * 0.14, 1.6 + this.h * 0.14, 1.7);
      }
    }
    if (since > DS.start + DS.time) this.gone = true;
  }

  /** Koruyucu Dev'in ölümü: kolları çözülür, gövdesi çöker, kemikler sis içinde toprağa gömülür. */
  private crumble(dt: number, game: Game) {
    const L = this.long!;
    const t = this.stateT;
    L.pose(dt, { phase: this.phase, walk: false, down: true, look: 0, mad: t < 2 });
    const u = Math.min(1, t / 2.6);
    const w = Math.max(0, Math.min(1, (t - 4) / 5));
    L.drop = -16 * u * u - 190 * w * w;
    if (u >= 1 && !this.impacted) {
      this.impacted = true;
      this.impact(game);
    }
    this.boneDust(game, t < 2.6 ? 1 : 2);
    if (t > 9) this.gone = true;
  }

  /** Kemik gövdenin baştan kuyruğa rastgele yerlerinden toz ve kemik kırıntısı saçar. */
  boneDust(game: Game, n: number, big = 1) {
    if (!this.long) return;
    for (let i = 0; i < n; i++) {
      const z = 190 - Math.random() * 500;
      this.long.toWorld(v.set((Math.random() - 0.5) * 80, 8 + Math.random() * (z > 130 || z < -150 ? 70 : 125), z), v);
      v.y = Math.max(v.y, this.pos.y + 3);
      game.smoke.burst(v, 2, 5 * big, 2.6, 0xe6eef2, 9, 3, 10 * big, 2);
      game.particles.burst(v, 5, 16 * big, 1.6, 0xe4dac2, 6, -14);
    }
  }

  /** Devrilen gövdenin yere çarpışı. */
  private impact(game: Game, force = 1, span = 0.95) {
    const p = game.player.pos;
    const dist = Math.hypot(p.x - this.pos.x, p.z - this.pos.z);
    if (dist < 160) game.audio.stomp((this.h / 16) * force);
    game.shakeCam(Math.max(0, 1.1 - dist / 90) * Math.min(1.4, this.h / 9) * force);
    if (dist < 220) game.rings.spawn(this.pos.x + Math.sin(this.yaw) * this.h * span * 0.5 * this.fallDir, this.pos.y, this.pos.z + Math.cos(this.yaw) * this.h * span * 0.5 * this.fallDir, (this.h * 0.7 + 4) * (0.5 + force * 0.5), 0xd8cdb4, 0.55 + force * 0.25);
    const n = Math.round((30 + this.h * 2) * (0.5 + force * 0.5));
    for (let i = 0; i < n; i++) {
      const along = Math.random() * this.h * span * this.fallDir;
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = this.pos.x + Math.sin(this.yaw) * along;
      const z = this.pos.z + Math.cos(this.yaw) * along;
      const sp = 6 + Math.random() * (6 + this.h * 0.6);
      game.particles.emit(x, this.pos.y + 0.6, z, Math.cos(this.yaw) * side * sp, 2 + Math.random() * 3, -Math.sin(this.yaw) * side * sp, 1.3, 0xa39a86);
    }
  }

  /**
   * Tepinme: dev olduğu yerde birkaç kez zıplar; her inişte yer sarsılır, toz kalkar.
   * Avı başının üstünde, ulaşamayacağı yerdeyken altında tepinir; sakin dev de ara sıra durduğu yerde tepinir.
   */
  private hopStep(dt: number, dy: number, dist: number) {
    const H = CFG.hop;
    const free = (this.state === 'chase' || this.state === 'wander') && !this.heavy && !this.type.crawl && this.type.kind !== 'dummy' && !this.type.flies && !this.sits && this.blindT <= 0 && this.alive;
    if (!free) {
      this.hopN = 0;
      this.hopT = 0;
      return;
    }
    if (this.hopN === 0) {
      this.hopCd -= dt;
      if (this.hopCd > 0) return;
      const above = this.state === 'chase' && dist < this.h * 2 && dy > this.h * 1.1;
      const idle = this.state === 'wander' && !this.raid && !this.moving && Math.random() < H.idle;
      if (above || idle) {
        this.hopN = 2 + Math.floor(Math.random() * 3);
        this.hopT = 0;
        this.say('grunt', 1.2);
      }
      this.hopCd = above ? H.cd[0] * 0.6 : H.cd[0] + Math.random() * (H.cd[1] - H.cd[0]);
      return;
    }
    const before = this.hopT;
    this.hopT += dt / H.time;
    if (before < HOP_LAND && this.hopT >= HOP_LAND) this.hopLand(dist, dy);
    if (this.hopT >= 1) {
      this.hopT = 0;
      this.hopN -= 1;
    }
  }

  /** Tepinen dev yere indi: gürültü, sarsıntı, toz halkası; dibindeki yaya ava hafif bir darbe. */
  private hopLand(dist: number, dy: number) {
    const game = this.game;
    const p = game.player;
    if (dist < 220) game.audio.stomp(Math.min(1.2, 0.4 + this.h / 20));
    if (dist < 160) {
      game.blasts.dustRing(this.pos.x, this.pos.z, this.radius, 5 + this.h * 0.4);
      if (this.h > 9) game.decals.add('crack', this.pos.x, this.pos.z, this.h * 0.7, 25);
    }
    game.shakeCam(Math.max(0, Math.min(1, this.h / 14) * (1 - dist / (this.h * 6 + 30))));
    game.rings.spawn(this.pos.x, this.pos.y, this.pos.z, this.h * 0.5 + 4, 0xe0d4b8, 0.45);
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * 6.28;
      const r = this.radius + 1;
      game.particles.emit(this.pos.x + Math.sin(a) * r, this.pos.y + 0.4, this.pos.z + Math.cos(a) * r, Math.sin(a) * 12, 3, Math.cos(a) * 12, 1, 0x9a8f7a);
    }
    v.set(this.pos.x, this.pos.y + 0.3, this.pos.z);
    game.smoke.burst(v, 5, 4 + this.h * 0.2, 1.4, 0xa39a86, this.h * 0.1, 0.8, 2 + this.h * 0.12, 1.4);
    if (this.state === 'chase' && p.mode !== 'titan' && !p.dead && dist < this.h * 0.45 && dy < 3) {
      this.hurt(p, (this.type.dmg + this.h) * CFG.giantPower.dmg * CFG.hop.dmg, this.pos, 10);
    }
  }

  private animate(dt: number, dy: number, dist: number, intro?: 'rise' | 'roar') {
    const b = this.body;
    if (this.long) {
      this.long.pose(dt, { phase: this.phase, walk: this.moving, down: this.state === 'downed', look: this.lookYaw, mad: this.state === 'windup' || this.state === 'stunned' });
      return;
    }
    let aL = 0;
    let aR = 0;
    let lL = 0;
    let lR = 0;
    let tiltX = 0;
    let headX = 0;
    let elbowR: number | undefined;
    let elbowL: number | undefined;
    let kneeR: number | undefined;
    let armInR = 0;
    let twistL = 0;
    let twistR = 0;
    let armZL = 0;
    let jawOpen = 0;
    let tiltRate = 6;
    let squat = 0;
    let jawRate = 0;
    // Kovalarken adımlar daha geniş, kollar daha çok sallanır.
    this.hopStep(dt, dy, dist);
    let swayZ = 0;
    let twistY = 0;
    let gait: GaitPose | null = null;
    let hopY = 0;
    const swing = this.moving ? Math.sin(this.phase) * (this.state === 'chase' ? 0.7 : 0.55) : this.turning ? Math.sin(this.phase) * 0.3 : 0;
    lL = swing;
    lR = -swing;
    aL = -swing * 0.5;
    aR = swing * 0.5;
    switch (this.state) {
      case 'chase':
        if (dy > this.h * 0.9 && dist < this.h) aL = aR = -2.7;
        else if (this.type.kind === 'runner' || this.type.sprinter) aL = aR = 0.9;
        else {
          aL -= 0.9;
          aR -= 0.9;
        }
        if (this.type.kind === 'runner' || this.type.kind === 'leaper' || this.type.sprinter) tiltX = 0.25;
        break;
      case 'windup':
        if (this.attackKind === 'stomp') {
          lR = -1.3;
          tiltX = -0.08;
        } else if (this.attackKind === 'bite') {
          // Isırık: önce baş geri çekilir ve çene sonuna kadar açılır, sonra gövde ava doğru atılır.
          tiltRate = 16;
          jawOpen = 1;
          aL = aR = 0.6;
          if (this.stateT < CFG.bite.lunge) {
            tiltX = -0.14;
            headX = -0.5;
          } else {
            tiltX = dy < this.h * 0.5 ? 0.95 : 0.4;
            headX = 0.3;
          }
        } else if (this.attackKind === 'boulder') {
          // Dev kaya: çömelip yerden kaldırır, başının üstüne çıkarır, geriye gerilip fırlatmaya hazırlanır.
          const t = this.stateT;
          tiltRate = 10;
          if (t < 0.6) {
            tiltX = 0.75;
            aL = aR = -0.9;
            elbowL = elbowR = -0.3;
            headX = 0.3;
            lL = lR = -0.4;
          } else if (t < 1.3) {
            tiltX = 0.05;
            aL = aR = -2.7;
            elbowL = elbowR = -0.6;
            headX = -0.2;
            lL = lR = 0;
          } else {
            tiltX = -0.22;
            aL = aR = -3.05;
            elbowL = elbowR = -1.1;
            headX = -0.3;
            lL = -0.3;
            lR = 0.35;
          }
        } else if (this.attackKind === 'shard') {
          // Kaya ezme: kaya göğsün önünde iki elin arasında; sıktıkça kollar titrer.
          aL = aR = -1.35;
          elbowL = elbowR = -1.5;
          twistL = 0.5;
          twistR = -0.5;
          tiltX = 0.08;
          if (this.stateT > 0.8) {
            const j = Math.sin(this.stateT * 70) * 0.08;
            aL += j;
            aR -= j;
            jawOpen = 0.5;
          }
        } else if (this.attackKind === 'command') {
          // Buyruk: önce eğilip derin nefes alır (omuzlar kalkar), sonra doğrulup geriye yaslanır, ağzını açar.
          if (this.stateT < 0.75) {
            const t = this.stateT / 0.75;
            headX = 0.45 * t;
            tiltX = 0.3 * t;
            aL = aR = 0.25;
            jawOpen = 0.15;
            lL = -0.2;
            lR = 0.2;
          } else {
            headX = -0.5;
            jawOpen = 0.7;
            aL = aR = 0.35;
            armInR = 0.9;
            armZL = -0.9;
            tiltX = -0.12;
          }
        } else if (this.attackKind === 'charge') {
          // Tos hazırlığı: baş eğik, omuzlar önde, bir ayak geride toprağı eşeler.
          tiltX = 0.55;
          headX = 0.35;
          aL = aR = 0.7;
          lL = -0.15;
          lR = 0.55;
          jawOpen = 0.4;
        } else if (this.attackKind === 'pound') {
          // Sıçrama hazırlığı: derin çömelir, kolları geride gerilir, bakışı avında.
          const u = Math.min(1, this.stateT / (RAMPAGE.crouch * 0.7));
          lL = lR = -1.15 * u;
          kneeR = 2.05 * u;
          squat = u;
          aL = aR = 0.95 * u;
          tiltX = 0.5 * u;
          headX = -0.45 * u;
          jawOpen = 0.5;
          tiltRate = 14;
        } else if (this.attackKind === 'hurl') {
          if (this.stateT < RAMPAGE.hurl.lift + 0.1) {
            // Gövdeye sarılır, dizlerinden güç alır.
            aL = aR = -1.2;
            elbowL = elbowR = -0.5;
            tiltX = 0.5;
            squat = 0.45;
            lL = lR = -0.5;
            kneeR = 0.95;
          } else {
            // Ağacı başının üstüne kaldırır, geriye gerilir.
            aL = aR = -2.9;
            elbowL = elbowR = -0.45;
            tiltX = -0.2;
            headX = -0.15;
            lL = -0.35;
            lR = 0.3;
            jawOpen = 0.7;
          }
        } else if (this.attackKind === 'smash' || this.attackKind === 'bash') {
          // Yıkma: iki kol başın üstünde birleşir, gövde geriye gerilir.
          aL = aR = -2.9;
          elbowL = elbowR = -0.5;
          tiltX = -0.12;
          headX = -0.2;
          jawOpen = 0.55;
          lL = lR = 0;
        } else if (this.attackKind === 'kick' || this.attackKind === 'wallkick') {
          // Tekme hazırlığı: diz göğse çekilir, gövde geriye yaslanır, kollar dengeyi tutar.
          lR = -1.15;
          kneeR = 1.9;
          lL = 0.1;
          tiltX = -0.12;
          aL = -0.6;
          aR = 0.45;
        } else if (this.attackKind === 'grab') {
          // Uzanıp kapma: kol öne ve aşağı.
          aR = -1.1;
          tiltX = 0.3;
          jawOpen = 0.25;
        } else aR = -2.8;
        break;
      case 'grab': {
        // Eli ağza götür: kol kalkar, dirsek bükülür, baş öne eğilir, çene açılır.
        const t = this.grabProgress;
        const u = Math.min(1, t * 1.4);
        aR = lerp(-1.1, -1.4, u);
        elbowR = lerp(-0.3, -2.0, u);
        armInR = -0.42 * u;
        headX = 0.3 * t;
        tiltX = 0.12;
        jawOpen = 0.15 + 0.6 * t;
        lL = lR = 0;
        aL = 0.2;
        break;
      }
      case 'guard':
        // Gard: yumruklar çenenin önünde, dirsekler kapalı, çene göğüste.
        aL = aR = -1.15;
        elbowL = elbowR = -2.15;
        twistL = 0.55;
        twistR = -0.55;
        headX = 0.22;
        tiltX = 0.14;
        lL *= 0.6;
        lR *= 0.6;
        break;
      case 'recover':
        if (this.attackKind === 'swipe') aR = -0.5;
        tiltX = 0.2;
        if (this.attackKind === 'pound' && this.stateT < 0.65) {
          // Çakıldı: iki yumruğu yerde, dizleri kırık, gövdesi öne çökmüş.
          const u = 1 - Math.max(0, this.stateT - 0.3) / 0.35;
          lL = -1.2 * u;
          lR = -0.7 * u;
          kneeR = 1.9 * u;
          squat = 0.95 * u;
          tiltX = 0.85 * u;
          headX = -0.5 * u;
          aL = aR = -1.05;
          elbowL = elbowR = -0.15;
          jawOpen = 0.8;
          tiltRate = 22;
        }
        if ((this.attackKind === 'boulder' || this.attackKind === 'hurl') && this.stateT < 0.5) {
          // Fırlatışın ardı: kollar öne savrulmuş, gövde öne eğik.
          aL = aR = -1.0;
          tiltX = 0.45;
          lL = -0.35;
          lR = 0.3;
        }
        if (this.attackKind === 'shard' && this.stateT < 0.5) {
          // Saçışın ardı: sağ kol öne savrulmuş.
          aR = -1.7;
          aL = -0.4;
          tiltX = 0.3;
        }
        if ((this.attackKind === 'smash' || this.attackKind === 'bash') && this.stateT < 0.45) {
          // Kollar aşağı inmiş, gövde öne çökmüş: vuruşun ardı.
          aL = aR = -1.05;
          tiltX = 0.5;
          headX = 0.3;
          lL = -0.3;
          lR = 0.2;
        }
        if ((this.attackKind === 'kick' || this.attackKind === 'wallkick') && this.stateT < 0.5) {
          // Bacak ileri açılmış, gövde geride.
          lR = -1.55;
          kneeR = 0.04;
          lL = 0.12;
          tiltX = -0.22;
          aL = -0.6;
          aR = 0.45;
        }
        if (this.attackKind === 'bite' && this.stateT < 0.35) {
          // Çene şak diye kapanır; gövde bir an eğik kalır.
          tiltX = dy < this.h * 0.5 ? 0.95 : 0.4;
          headX = 0.3;
          aL = aR = 0.6;
          tiltRate = 16;
          jawRate = 40;
        }
        break;
      case 'stunned':
        headX = 0.6;
        tiltX = 0.12;
        aL = aR = 0.1;
        lL = lR = 0;
        if (this.blindT > 0) {
          // Gözleri kesildi: iki eli yüzünde, başı eğik, gövde geri sendeliyor.
          aL = aR = -1.5;
          elbowL = elbowR = -2.2;
          twistL = 0.6;
          twistR = -0.6;
          headX = 0.35;
          tiltX = -0.08 + Math.sin(this.stateT * 9) * 0.05;
        }
        break;
      case 'downed':
        tiltX = Math.PI / 2;
        aL = aR = -2.6;
        lL = lR = 0;
        break;
      case 'leap':
        aL = aR = -2.5;
        lL = lR = 0.6;
        tiltX = 0.5;
        if (this.pounding) {
          if (this.vel.y > 0) {
            // Yükselirken gövdesi gerili, yumrukları başının üstünde, bacakları geride.
            aL = aR = -2.95;
            elbowL = elbowR = -0.35;
            lL = 0.45;
            lR = 0.1;
            kneeR = 0.7;
            tiltX = 0.12;
            headX = -0.35;
          } else {
            // Düşerken dizlerini karnına çeker, iki yumruğunu aşağı indirir.
            const u = Math.min(1, -this.vel.y / 34);
            aL = aR = lerp(-2.95, -1.7, u);
            elbowL = elbowR = -0.2;
            lL = -1.05 * u;
            lR = -0.6 * u;
            kneeR = 1.6 * u;
            tiltX = 0.55 * u;
            headX = 0.15;
            tiltRate = 12;
          }
          jawOpen = 1;
        }
        break;
      case 'climb': {
        // Tırmanış: kollar yukarıda sırayla tutunur, bacaklar gövdeyi sarar, baş avına kalkık.
        const c = Math.sin(this.phase);
        aL = -2.6 + c * 0.45;
        aR = -2.6 - c * 0.45;
        lL = -0.9 + c * 0.5;
        lR = -0.9 - c * 0.5;
        tiltX = 0.15;
        headX = -0.45;
        kneeR = 1.4;
        break;
      }
      case 'rush':
        // Atılım: omuz önde, kollar geride, uzun adımlar.
        tiltX = 0.55;
        aL = aR = 0.9;
        if (this.breaching) {
          // Sura toslayış: önkollar yüzün önünde çapraz, baş eğik, omuz önde.
          aL = aR = -1.45;
          elbowL = elbowR = -2.15;
          twistL = 0.6;
          twistR = -0.6;
          headX = 0.4;
          tiltX = 0.45;
        }
        break;
    }
    if (this.type.erratic && this.moving && (this.state === 'chase' || this.state === 'wander')) {
      // Anormal: kollar gelişigüzel savrulur, gövde öne yatık, baş yana düşük; adımlar sarsak.
      aL = -1.4 + Math.sin(this.phase * 1.7) * 1.1;
      aR = 0.5 + Math.cos(this.phase * 1.3) * 1.2;
      tiltX = 0.35 + Math.sin(this.phase * 0.9) * 0.1;
      headX = 0.2 + Math.sin(this.phase * 2.3) * 0.25;
      jawOpen = 0.6;
    }
    if (this.roarT > 0 && this.state !== 'dead' && this.state !== 'held' && this.state !== 'downed') {
      // Kükreyiş: göğüs dışarı, baş geride, çene sonuna kadar açık, kollar iki yana açılmış ve gergin; gövde titrer.
      const sh = Math.sin(this.stateT * 55) * 0.04;
      headX = -0.7 + sh;
      tiltX = -0.22 + sh;
      jawOpen = 1;
      aL = aR = 0.45;
      elbowL = elbowR = -0.9;
      armInR = 1.1;
      armZL = -1.1;
      lL = -0.25;
      lR = 0.25;
      jawRate = 30;
    }
    if (this.state === 'held') {
      // Ağızda çabalama: kollar savrulur, bacaklar tepinir, baş sarkık.
      const c = Math.sin(this.phase);
      aL = -1.2 + c * 0.7;
      aR = -0.4 - c * 0.7;
      lL = c * 0.8;
      lR = -c * 0.8;
      headX = 0.5;
      tiltX = 0;
    }
    if (this.blindT > 0 && (this.state === 'chase' || this.state === 'wander')) {
      // Kör yürüyüş: bir eli kesik gözlerinde, öbürü önünde el yordamıyla yoklar.
      aR = -1.5;
      elbowR = -2.2;
      twistR = -0.6;
      aL = -1.25 + Math.sin(this.phase) * 0.2;
      headX = 0.25;
    }
    if (this.state === 'windup' && this.attackKind === 'power' && this.power) {
      // Güç hazırlığı: her güç kendi duruşuyla belli olur.
      switch (this.power.kind) {
        case 'stun':
          headX = -0.55;
          jawOpen = 0.95;
          aL = aR = 0.45;
          tiltX = -0.12;
          break;
        case 'burst':
          aL = aR = -2.8;
          tiltX = -0.1;
          lL = lR = 0;
          break;
        case 'beam':
          headX = 0.12;
          jawOpen = 1;
          tiltX = 0.18;
          aL = aR = 0.5;
          break;
        case 'rush':
          tiltX = 0.5;
          aL = aR = 0.9;
          lL = -0.45;
          lR = 0.3;
          break;
        case 'buff':
          aL = aR = -1.3;
          headX = -0.2;
          jawOpen = 0.7;
          break;
        case 'throw':
          aR = -2.8;
          tiltX = -0.08;
          break;
      }
    }
    if (intro) {
      lL = lR = 0;
      if (intro === 'rise') {
        tiltX = 0.6;
        headX = 0.5;
        aL = aR = 0.6;
      } else {
        const shiver = Math.sin(this.stateT * 60) * 0.03;
        tiltX = -0.22 + shiver;
        headX = -0.6 + shiver;
        jawOpen = 1;
        aL = aR = 0.55;
      }
    }
    let kneeL: number | undefined = this.state === 'climb' ? 1.4 : squat > 0 || this.pounding ? kneeR : undefined;
    // İnsansı yürüyüş: savrulan bacağın dizi bükülür, öne giden kolun dirseği kapanır, gövde hıza göre öne eğilir.
    const roam = (this.state === 'wander' || this.state === 'chase') && !this.type.crawl && !this.type.erratic && this.blindT <= 0 && !this.sits && !intro && this.roarT <= 0;
    // Anormal ve kör devler ile atılan devin de bacakları aynı eğrileri izler; kolları kendi hâlindedir.
    const strides =
      (this.alt < 1.2 && (this.state === 'wander' || this.state === 'chase') && (this.moving || this.turning) && !this.type.crawl && !this.sits && !intro && this.roarT <= 0 && this.hopN <= 0) || (this.state === 'rush' && !this.type.crawl);
    this.reachW = lerp(this.reachW, this.state === 'chase' && dist < this.h * 2.4 && !this.lowArms ? 1 : 0, 1 - Math.exp(-dt * 3));
    if (roam && this.hopN > 0) {
      // Tepinme: çömelir, kollarını savurup sıçrar, inince dizleriyle karşılar.
      const hp = hopPose(this.hopT);
      lL = lR = -hp.crouch * 0.55;
      kneeL = kneeR = hp.crouch * 1.2 + (hp.air ? 0.35 : 0);
      tiltX = hp.crouch * 0.3;
      aL = aR = hp.air ? -2.4 : 0.5 * hp.crouch;
      headX = hp.air ? -0.25 : 0.12;
      jawOpen = Math.max(jawOpen, hp.air ? 0.6 : 0.2);
      hopY = hp.y * CFG.hop.height - hp.crouch * 0.05;
    } else if (strides) {
      // Bacaklar, leğen ve omurga gerçek adım eğrilerini izler; yerinde dönerken adımlar küçülür.
      const run = this.state === 'rush' ? 1 : runAmount(this.moving ? this.pace : 0, this.h);
      gait = gaitPose(this.phase, run, this.moving ? 1 : 0.4);
      if (roam) {
        // Yürürken ve koşarken kollar bacaklara ters sallanır; avına yaklaşınca iki kolu da ona uzanır.
        const w = this.reachW;
        if (aL > -2.5) {
          aL = lerp(gait.armL, -1.15 + gait.armL * 0.35, w);
          aR = lerp(gait.armR, -1.25 + gait.armR * 0.35, w);
          elbowL = lerp(gait.elbowL, -0.55, w);
          elbowR = lerp(gait.elbowR, -0.45, w);
        }
        armZL -= 0.1;
        armInR += 0.1;
        tiltX = Math.min(tiltX, 0.12) + w * 0.08;
        headX += run * -0.1;
      }
    } else if (roam) {
      // Dururken: nefes alır (göğüs ve kollar hafifçe açılıp kapanır), ağırlığını bir bacaktan öbürüne verir, dalgın dalgın bakınır.
      const t = this.stateT + this.phase;
      const breath = Math.sin(t * 1.3);
      tiltX += 0.03 + breath * 0.025;
      armZL -= 0.1 + breath * 0.03;
      armInR += 0.1 + breath * 0.03;
      swayZ = Math.sin(t * 0.45) * 0.035;
      twistY = noise1(t * 0.22) * 0.12;
      kneeL = 0.1 + Math.max(0, swayZ) * 6;
      kneeR = 0.1 + Math.max(0, -swayZ) * 6;
      lL = 0.03;
      lR = -0.07;
    }
    if (this.screamT > 0 && this.state === 'chase') {
      // Çığlık: baş geride, ağız sonuna kadar açık, kollar yana açılmış.
      headX = -0.55;
      jawOpen = 0.95;
      aL = aR = 0.45;
      tiltX = -0.1;
    }
    if (this.type.crawl && this.state !== 'downed' && this.state !== 'leap') {
      // Dört ayak: gövde öne yatık, kollar ön bacak gibi yere basar, dizler karnın altında kırık.
      tiltX = 1.15;
      headX = -0.95 + headX;
      lL = -2.15 + swing * 0.5;
      lR = -2.15 - swing * 0.5;
      kneeL = kneeR = 2.0;
      if (this.state !== 'windup' && this.state !== 'recover') {
        aL = -1.15 - swing * 0.7;
        aR = -1.15 + swing * 0.7;
      } else {
        aL = -1.15;
        if (this.attackKind === 'bite') aR = -1.15; // ısırırken iki eli de yerde
      }
    }
    if (this.yankT > 0) {
      // Kancayı koparış: halatı kavrayıp omzunun üstünden savurur.
      this.yankT -= dt;
      const u = 1 - Math.max(0, this.yankT) / 0.45;
      aR = lerp(-2.7, 0.6, u);
      elbowR = -0.5;
      twistY = lerp(0.35, -0.45, u);
      jawOpen = 0.9;
    }
    if (this.alt > 1.2 && this.state !== 'downed' && this.state !== 'stunned') {
      // Havada: süzülürken gövde yatık, dalarken pençeler önde.
      headX = -0.6;
      elbowL = elbowR = undefined;
      if (this.airborne) {
        tiltX = 0.85;
        aL = aR = 0.5;
        lL = lR = 0.3;
        kneeL = kneeR = 0.35;
      } else {
        tiltX = 0.55;
        aL = aR = -1.9;
        lL = lR = -0.6;
        kneeL = kneeR = 1.3;
        jawOpen = 1;
      }
    }
    const scene = this.sceneT;
    if (scene !== null) {
      const q = wallPose(scene);
      const drop = q.phase === 'press' || q.phase === 'wind' ? armDrop(this.h) : 0;
      aL = aR = q.arm + drop;
      elbowL = elbowR = q.elbow;
      twistL = twistR = 0;
      armInR = armZL = 0;
      lL = q.legL;
      lR = q.legR;
      kneeL = q.kneeL;
      kneeR = q.kneeR;
      tiltX = q.tilt + q.push * Math.sin(this.stateT * 50) * 0.012;
      tiltRate = 16;
      headX = q.head;
      jawOpen = q.jaw;
    }
    // Oturan dev: bacaklar öne uzanır, eller dizlerde, gövde hafif öne eğik.
    const sit = this.sits;
    if (sit && this.lyingDown) {
      // Sırtüstü yatar: kollar iki yanda, bacaklar uzanmış.
      lL = lR = 0.1;
      aL = aR = 0.2;
      tiltX = -1.5;
    } else if (sit) {
      lL = lR = -1.5;
      aL = aR = -0.55;
      tiltX = 0.12;
    }
    this.sitK = lerp(this.sitK, sit ? 1 : 0, 1 - Math.exp(-dt * 3));
    if (jawRate === 0) jawOpen = Math.max(jawOpen, b.jawRest);
    this.gaitW = lerp(this.gaitW, gait ? 1 : 0, 1 - Math.exp(-dt * 5));
    const k = 1 - Math.exp(-dt * (scene !== null ? 24 : this.state === 'recover' || this.yankT > 0 ? 22 : 9 + this.gaitW * 24));
    b.armL.rotation.x = lerp(b.armL.rotation.x, aL, k);
    b.armR.rotation.x = lerp(b.armR.rotation.x, aR, k);
    b.head.rotation.x = lerp(b.head.rotation.x, headX, k);
    b.armR.rotation.z = lerp(b.armR.rotation.z, armInR, k);
    b.armL.rotation.y = lerp(b.armL.rotation.y, twistL, k);
    b.armL.rotation.z = lerp(b.armL.rotation.z, armZL, k);
    b.armR.rotation.y = lerp(b.armR.rotation.y, twistR, k);
    // Dönerken gövde dönüşün içine doğru yatar.
    const rate = dt > 0 ? angDiff(this.yaw, this.prevYaw) / dt : 0;
    this.prevYaw = this.yaw;
    this.leanZ = lerp(this.leanZ, gait && this.moving ? Math.max(-0.12, Math.min(0.12, -rate * 0.07)) : 0, 1 - Math.exp(-dt * 4));
    if (gait) {
      // İri devin ağırlığı: yükü taşıyan bacağa daha çok yatar, gövdesi daha çok salınır.
      const heavy = 1 + Math.min(1, this.h / 14) * 0.6;
      gait.x *= heavy;
      gait.roll *= heavy;
      gait.chestRoll *= heavy;
      applyGait(b, gait, k, { arms: false, lean: tiltX, bank: this.leanZ });
    } else {
      b.legL.rotation.x = lerp(b.legL.rotation.x, lL, k);
      b.legR.rotation.x = lerp(b.legR.rotation.x, lR, k);
      settleHips(b, k);
      setLean(b, tiltX, 1 - Math.exp(-dt * tiltRate));
      setTwist(b, twistY, swayZ + this.leanZ, k);
    }
    if (this.sitK > 0.01) b.tilt.position.y = (this.lyingDown ? -0.47 : -0.44) * this.sitK;
    this.squatK = lerp(this.squatK, this.type.crawl ? 0 : squat, 1 - Math.exp(-dt * 16));
    if (this.squatK > 0.02) b.tilt.position.y = -0.17 * this.squatK;
    if (this.hopN > 0) b.tilt.position.y = hopY;
    // Baş, gövdenin salınımını dengeler ve avına döner.
    b.head.rotation.z = lerp(b.head.rotation.z, gait ? -(b.tilt.rotation.z + b.chest.rotation.z) * 0.8 : 0, k);
    const look = this.state === 'downed' || this.type.crawl ? 0 : this.lookYaw;
    this.gaze = lerp(this.gaze, look, 1 - Math.exp(-dt * 3));
    b.head.rotation.y = this.gaze - (b.tilt.rotation.y + b.chest.rotation.y) * 0.85;
    b.jaw.rotation.x = lerp(b.jaw.rotation.x, jawOpen, jawRate > 0 ? 1 - Math.exp(-dt * jawRate) : k);
    autoBend(b, k, { elbowR, elbowL, kneeL: gait?.kneeL ?? kneeL, kneeR: gait?.kneeR ?? kneeR, ankleL: gait?.ankleL, ankleR: gait?.ankleR });
    this.express(dt);
  }

  /** Yüz ifadesi ve kanatlar: saldırırken kaşlar çatılır, canı yanarken yukarı kalkar. */
  private express(dt: number) {
    const b = this.body;
    const hurt = this.state === 'downed' || this.state === 'stunned' || this.state === 'held' || this.blindT > 0;
    const mad = this.state === 'windup' || this.state === 'rush' || this.state === 'leap' || this.state === 'grab' || this.roarT > 0 || this.commandT > 0 || this.introT > 0;
    setMood(b, hurt ? -1 : mad ? 1.3 : this.state === 'chase' ? Math.max(b.mood, 0.7) : b.mood, 1 - Math.exp(-dt * 8));
    if (b.wings.length) {
      const up = this.alt > 1.2 || (this.pounding && this.vel.y > 0);
      this.wingT += dt * (this.airborne ? 8 : 2);
      setWings(b, up ? 1 : 0, Math.sin(this.wingT) * (this.airborne ? 0.9 : 0.15), 1 - Math.exp(-dt * 10));
    }
  }

  dispose(scene: THREE.Scene) {
    if (this.game.timber.holds(this)) this.game.timber.drop(this);
    if (this.tether) {
      this.game.crystals.dropTether(this.tether);
      this.tether = null;
    }
    scene.remove(this.body.root);
    disposeHumanoid(this.body);
    this.long?.dispose();
  }
}
