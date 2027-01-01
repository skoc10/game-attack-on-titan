import * as THREE from 'three';
import type { Game } from '../game';
import type { EyeResult, Giant, NapeResult } from '../enemies/giant';
import { LONG } from '../enemies/longBones';
import type { SkillId } from '../data/skills';
import { Cape } from './cape';
import { BladeTrail } from '../core/trails';
import { SKINS, TECH_CFG, TECHS, techBlock, type TechId } from '../data/techniques';
import { CFG } from '../data/config';
import { angDiff, clamp, lerp, turnToward } from '../core/rng';
import { CHARACTERS, type CharDef } from '../data/characters';
import { crateLabel } from '../world/crates';
import { FORMS } from '../data/titans';
import { KIND } from '../systems/fxRules';
import { applyGait, autoBend, buildHumanoid, disposeHumanoid, GEO, Rig, setLean, setTwist, settleHips, type Humanoid } from '../enemies/humanoid';
import { gaitPose, noise1, runAmount, strideLength, type GaitPose } from '../systems/gait';
import { CLASSES, type ClassDef } from './classes';
import { Grapple } from './grapple';
import { TitanForm } from './titanForm';
import { sightMult } from '../systems/inventory';
import { swordEdges, swordsLeft, wearSwords } from '../systems/swords';
import { knifeGeometry } from '../world/knives';
import type { Interact } from '../systems/touchLayout';
import { districtAt, wallBetween, wallCentre, wallPush } from '../world/layout';

/** Namlunun el içindeki başı ve ucu (izin genişliği). */
const BLADE_FROM = new THREE.Vector3(0, 0, 0.12);
const BLADE_TO = new THREE.Vector3(0, 0, 0.56);

export type PlayerMode = 'foot' | 'mounted' | 'titan';

const P = CFG.player;
const wish = new THREE.Vector3();
const look = new THREE.Vector3();
const chest = new THREE.Vector3();
const tmp = new THREE.Vector3();
const eye = new THREE.Vector3();
const twinFrom = new THREE.Vector3();
const twinDir = new THREE.Vector3();
const TWIN_SPREAD = [1, 0.7, 1.4, 1.9];
const TWIN_LIFT = [0, -0.15, 0.25, 0.55];
const COLLIDE = { trees: true, buildings: true };
const BIG_COLLIDE = { trees: false, buildings: true };

export class Player {
  readonly pos = new THREE.Vector3(P.spawn.x, 0, P.spawn.z);
  readonly vel = new THREE.Vector3();
  mode: PlayerMode = 'foot';
  onGround = true;
  faceYaw = 0;
  hp = 100;
  maxHp = 100;
  gas = 100;
  maxGas = 100;
  /** Eldeki kılıcın kalan kesiği, bir kılıcın dayanımı ve beldeki yedek kılıçlar. */
  blades: number = CFG.blade.max;
  maxBlades: number = CFG.blade.max;
  spares: number = CFG.blade.count - 1;
  /** Kırılan kılıcın yerine yenisi çekiliyor: kalan süre. */
  drawT = 0;
  /** Patlar mızrak sayısı. */
  spears: number = CFG.spear.start;
  maxSpears: number = CFG.spear.max;
  cls: ClassDef = CLASSES.nefer;
  dead = false;
  abilityCd = 0;
  heavyT = 0;
  readonly grapple: Grapple;
  /** Çift kancanın ikinci halatı (G). */
  readonly grapple2: Grapple;
  /** Kancalar G ile atıldı: G bırakılınca ikisi de bırakılır. */
  private twin = false;
  readonly titan: TitanForm;
  private body!: Humanoid;
  /** Seçili karakter ve sınıfla birleşmiş çarpanları. */
  char: CharDef = CHARACTERS.aras;
  private speedMul = 1;
  private reachMul = 1;
  reelMul = 1;
  private dodgeCd = 0;
  /** Dev formunda kopan ayağın yeniden çıkmasına ve vurulan gözlerin açılmasına kalan süre (sn). */
  footOffT = 0;
  blindT = 0;
  /** Atkı ustası atkısını takmış mı. */
  get scarfOn() {
    return !!this.char.scarfArt && this.game.save.inv.wearScarf;
  }
  /** Kanca çekişinin ve gaz tüketiminin o anki katı (Çelik Soyu uyanışı, Derin Nefes). */
  get reelNow() {
    return this.reelMul * this.game.blood.reelMul * (this.scarfOn ? CFG.perk.scarfReel : 1);
  }
  get gasUse() {
    return this.game.blood.gasMul * (this.has('nefes') ? CFG.skills.nefes : 1);
  }
  /** Çevik Adım: koşu, itiş ve en yüksek hız katı. */
  private get nimble() {
    return this.has('cevik') ? CFG.skills.cevik : 1;
  }
  /** Beceri ağacından bu beceri alınmış mı. */
  has(id: SkillId) {
    return this.game.save.skills.includes(id);
  }
  /** Kaçış ve Girdap'ın yeniden kullanılmasına kalan süre. */
  dashCd = 0;
  girdapCd = 0;

  /** Kaçış (X): gidilen yöne (ya da bakılan yöne) fırlar; bir an hiçbir darbe değmez. */
  private dash() {
    const g = this.game;
    const S = CFG.skills;
    if (!this.has('kacis')) {
      g.hud.toast('Kaçış becerin yok — K ile beceri ağacından al');
      return;
    }
    if (this.dashCd > 0 || this.mode === 'mounted') return;
    if (!this.onGround) {
      if (this.gas < S.dashGas) return;
      this.gas -= S.dashGas;
    }
    const inp = g.input;
    const f = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0) + inp.stickY;
    const r = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0) + inp.stickX;
    const yaw = g.camYaw;
    let dx = Math.sin(yaw) * f - Math.cos(yaw) * r;
    let dz = Math.cos(yaw) * f + Math.sin(yaw) * r;
    const l = Math.hypot(dx, dz);
    if (l < 0.1) {
      dx = Math.sin(yaw);
      dz = Math.cos(yaw);
    } else {
      dx /= l;
      dz /= l;
    }
    this.grapple.release();
    this.vel.x = dx * S.dash;
    this.vel.z = dz * S.dash;
    this.vel.y = Math.max(this.vel.y, this.onGround ? 5 : 3);
    this.onGround = false;
    this.invuln = Math.max(this.invuln, S.dashInvuln);
    this.dashCd = S.dashCd;
    g.audio.gas();
    for (let i = 0; i < 14; i++) g.particles.emit(this.pos.x, this.pos.y + 0.9, this.pos.z, -dx * 6 + (Math.random() - 0.5) * 3, Math.random() * 2, -dz * 6 + (Math.random() - 0.5) * 3, 0.5, 0xcfe4ee);
  }

  /** Girdap (Z): yerinde dönerek çevredeki her devi keser (ense, bacak ve kol). */
  private girdap() {
    const g = this.game;
    const S = CFG.skills;
    if (!this.has('girdap')) {
      g.hud.toast('Girdap becerin yok — K ile beceri ağacından al');
      return;
    }
    if (this.girdapCd > 0 || this.mode === 'mounted') return;
    this.girdapCd = S.girdapCd;
    this.spinT = S.girdapTime;
    this.swingHit.clear();
    this.reveal();
    g.audio.swing();
    g.audio.slash(0.6);
    look.set(Math.sin(this.faceYaw), 0, Math.cos(this.faceYaw));
    tmp.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
    g.slashes.spawn(tmp, look, 3.6, 0xbfe0ff, 0, 0.4);
    g.rings.spawn(this.pos.x, this.pos.y + 1, this.pos.z, S.girdapReach + 3, 0xbfe0ff, 0.35);
  }
  private swingT = -1;
  private swingBonus = 1;
  private swingReach = 0;
  private attackCd = 0;
  private spinT = 0;
  private readonly swingHit = new Set<Giant>();
  private wasGround = true;
  private lastVy = 0;
  private landT = 0;
  private bobY = 0;
  /** Yürüyüş pozunun ağırlığı (0..1): yürümeye başlarken ve dururken yumuşak geçiş. */
  private gaitW = 0;
  private prevFace = 0;
  private airT = 0;
  /** Takla: kalan süre ve yönü. */
  rollT = 0;
  /** Sahnede oynatılırken: kayma payı (0..1) ve başın baktığı yön. Oyun sırasında boştur. */
  staged: { slide: number; gaze: number } | null = null;
  private rollYaw = 0;

  private startRoll() {
    const g = this.game;
    const R = CFG.roll;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.rollYaw = sp > 1 ? Math.atan2(this.vel.x, this.vel.z) : this.faceYaw;
    this.faceYaw = this.rollYaw;
    const keep = Math.max(sp, R.keep);
    this.vel.x = Math.sin(this.rollYaw) * keep;
    this.vel.z = Math.cos(this.rollYaw) * keep;
    this.rollT = R.time;
    g.audio.footstep(3, this.pos.x, this.pos.z);
    for (let i = 0; i < 10; i++) g.particles.emit(this.pos.x, this.pos.y + 0.15, this.pos.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 2, (Math.random() - 0.5) * 5, 0.5, 0xcbbfa6);
  }
  invuln = 0;
  /** Bir dev yıkıcının üstünde durulduğu sürece (ve hemen sonrasında) sıfırdan büyük: devler zarar veremez, yakalayamaz. */
  ridingT = 0;
  /** Silah: kılıç ya da tüfek (N ile değişir). Tüfek uzaktan enseye ve göze nişan alır; mermisi sınırlıdır. */
  weapon: 'blade' | 'rifle' = 'blade';
  ammo: number = CFG.rifle.ammo;
  private rifleCd = 0;
  private climbHintT = 0;
  private bladeParts: THREE.Object3D[] = [];
  private rifleParts: THREE.Object3D[] = [];
  /** Beldeki yedek kılıçlar (sıra: ilk çekilecek, son çekilecek) ve elde tutulan fırlatma bıçağı. */
  private spareParts: THREE.Object3D[][] = [];
  private knifeMesh!: THREE.Mesh;
  private knifeCd = 0;
  private deadT = 0;
  private phase = 0;
  private puffT = 0;
  private blockedToastT = 0;
  private gasToastT = 0;
  /** Sağ tıkla verilen yürüme hedefi (yoksa null). */
  moveTarget: THREE.Vector3 | null = null;
  private readonly targetBuf = new THREE.Vector3();
  private moveHold = 0;
  /** Saldırdıktan sonra kapşonun işe yaramadığı kalan süre. */
  revealT = 0;
  private hoodShown = false;
  /** Takılan eşyalar: gözlük ve atkı. */
  private glassesMesh = new THREE.Group();
  private scarfMesh = new THREE.Group();
  /** Ön kollara bağlı patlar mızraklar: eldeki mızrak sayısı kadarı görünür (sıra: sağ, sol, sağ, sol). */
  private armSpears: THREE.Group[] = [];
  private hood = new THREE.Group();
  private cloakColors: { mat: THREE.MeshStandardMaterial; base: THREE.Color; hood: THREE.Color }[] = [];
  /** Dev formunda yerinde duruyor mu (bar azalmaz). */
  titanResting = false;
  /** Oyuncuyu elinde tutan dev (yoksa null) ve kurtulma barı (0..100). */
  grabbedBy: Giant | null = null;
  escape = 0;
  private burstCd = 0;
  private eaten = false;
  private cloak = new THREE.Group();
  /** Pelerinin alt iki parçası: üsttekine menteşeli, dalga gibi kıvrılır. */
  private cape!: Cape;
  private capeMat!: THREE.MeshStandardMaterial;
  private cloakMat!: THREE.MeshStandardMaterial;
  private swingSide = 1;

  private readonly trails: BladeTrail[];

  constructor(private readonly game: Game) {
    this.buildBody(this.char.look);
    this.grapple = new Grapple(game.scene);
    this.grapple2 = new Grapple(game.scene);
    this.trails = [new BladeTrail(game.scene), new BladeTrail(game.scene)];
    this.grapple.link = this.grapple2;
    this.titan = new TitanForm(game);
  }

  /** Devlerin fark etme mesafesinin çarpanı (kapşon). */
  get sightMult() {
    return sightMult({ wearing: this.game.save.inv.wear, titan: this.mode === 'titan', revealed: this.revealT > 0 }) * (this.stealthT > 0 && this.mode !== 'titan' ? TECH_CFG.stealth.sight : 1);
  }

  /** Saldırı kapşonun gizliliğini bir süre bozar. */
  reveal() {
    if (this.game.save.inv.wear) this.revealT = CFG.hood.reveal;
  }

  /** Şehirde ya da Taç Suru'nun kapı kasabalarında: devler buraya giremez, oyuncu iyileşir. */
  get inTown() {
    return Math.hypot(this.pos.x, this.pos.z) < CFG.world.townR || districtAt(this.pos.x, this.pos.z)?.ring === 0;
  }

  /** Karakterin görünümüyle avcı modelini (yeniden) kurar. */
  private buildBody(look: CharDef['look']) {
    // Avcı: lacivert kaput, koyu pantolon, deri çizme, sırtta ikiz gaz tüpü, omuzda pelerin.
    const L = look;
    if (this.body) {
      this.game.scene.remove(this.body.root);
      disposeHumanoid(this.body);
    }
    this.body = buildHumanoid(
      1.8,
      { skin: L.skin, top: L.top, sleeve: L.top, legs: 0x3b3835, boots: 0x5a3b26, hair: L.hair, hairStyle: L.hairStyle, eye: L.eye },
      { style: 'human', head: 1.03, grip: true },
    );
    this.cloak = new THREE.Group();
    const b = this.body;
    const rig = new Rig(1.8);
    const steel = rig.metal(0xd8dee6, 0.2);
    const leather = rig.toon(0x4a3222);
    const iron = rig.metal(0x7d858d, 0.38);
    rig.part(b.tilt, GEO.taper, leather, 0.094, 0.03, 0.068, 0, 0.535, 0); // kemer
    rig.part(b.torso, GEO.box, leather, 0.016, 0.24, 0.012, -0.04, 0.66, 0.062, false); // göğüs kayışları
    rig.part(b.torso, GEO.box, leather, 0.016, 0.24, 0.012, 0.04, 0.66, 0.062, false);
    rig.part(b.armL, GEO.sphere, iron, 0.052, 0.036, 0.052, -0.004, 0.012, 0); // omuzluk
    for (const s of [-1, 1]) {
      const tank = rig.part(b.tilt, GEO.capsule, iron, 0.024, 0.032, 0.024, s * 0.04, 0.55, -0.082);
      tank.rotation.z = Math.PI / 2 - s * 0.25;
    }
    // Kanca fırlatıcısı: tüplerin arasında, bel hizasında; iki yanında makara.
    rig.part(b.tilt, GEO.box, iron, 0.062, 0.04, 0.036, 0, 0.552, -0.088);
    rig.part(b.tilt, GEO.box, leather, 0.02, 0.014, 0.02, 0, 0.552, -0.112, false);
    const brass = rig.toon(0xc9a24a);
    const sheathDark = rig.toon(0x2f2a2c);
    const grip = rig.toon(0x6a2420);
    this.spareParts = [[], []];
    rig.part(b.tilt, GEO.box, brass, 0.03, 0.022, 0.012, 0, 0.535, 0.07, false); // kemer tokası
    for (const s of [-1, 1]) {
      // Kalçada üst üste iki uzun kın: yedek kılıçların kabzası ve namlusunun dibi dışarıda görünür, çekilince kın boş kalır.
      for (const k of [0, 1]) {
        const sheath = new THREE.Group();
        sheath.position.set(s * (0.104 + k * 0.03), 0.52 - k * 0.012, 0.016 - k * 0.01);
        sheath.rotation.set(0.95 + k * 0.2, 0, s * 0.06);
        b.tilt.add(sheath);
        rig.part(sheath, GEO.box, k ? sheathDark : leather, 0.02, 0.3, 0.036, 0, -0.15, 0);
        rig.part(sheath, GEO.box, iron, 0.025, 0.022, 0.041, 0, -0.008, 0, false);
        rig.part(sheath, GEO.box, iron, 0.023, 0.018, 0.039, 0, -0.15, 0, false);
        rig.part(sheath, GEO.box, iron, 0.022, 0.024, 0.03, 0, -0.296, 0, false);
        this.spareParts[k].push(
          rig.part(sheath, GEO.box, steel, 0.008, 0.04, 0.026, 0, 0.018, 0, false), // namlunun dibi
          rig.part(sheath, GEO.box, iron, 0.014, 0.012, 0.052, 0, 0.042, 0, false), // balçak
          rig.part(sheath, GEO.box, grip, 0.015, 0.076, 0.019, 0, 0.084, 0, false), // kabza
          rig.part(sheath, GEO.sphere, brass, 0.011, 0.009, 0.013, 0, 0.125, 0, false), // topuz
        );
      }
      // Uyluk kayışı ve dizlik.
      const leg = s < 0 ? b.legL : b.legR;
      const shin = s < 0 ? b.shinL : b.shinR;
      rig.part(leg, GEO.taper, leather, 0.056, 0.016, 0.056, 0, -0.1, 0, false);
      rig.part(leg, GEO.taper, leather, 0.054, 0.016, 0.054, 0, -0.165, 0, false);
      rig.part(shin, GEO.sphere, iron, 0.036, 0.04, 0.026, 0, -0.004, 0.034, false);
      // Eldiven: bileği saran deri.
      const fore = s < 0 ? b.foreL : b.foreR;
      rig.part(fore, GEO.taper, leather, 0.035, 0.05, 0.035, 0, -0.165, 0, false);
    }
    this.bladeParts = [];
    this.rifleParts = [];
    for (const hand of [b.handL, b.handR]) {
      rig.part(hand, GEO.box, leather, 0.014, 0.014, 0.07, 0, 0, 0.02, false); // kabza
      this.bladeParts.push(
        rig.part(hand, GEO.box, iron, 0.05, 0.012, 0.012, 0, 0, 0.058, false), // balçak
        rig.part(hand, GEO.box, steel, 0.008, 0.026, 0.5, 0, 0, 0.31, false),
        rig.part(hand, GEO.box, rig.basic(0xffffff), 0.002, 0.004, 0.46, 0, -0.0125, 0.32, false), // keskin ağzın parıltısı
      );
      // Tüfek: kısa kundak, gövde ve namlu (kılıçların yerine görünür).
      this.rifleParts.push(
        rig.part(hand, GEO.box, leather, 0.022, 0.034, 0.12, 0, -0.012, -0.03, false),
        rig.part(hand, GEO.box, iron, 0.024, 0.03, 0.16, 0, 0, 0.1, false),
        rig.part(hand, GEO.box, iron, 0.012, 0.012, 0.34, 0, 0.006, 0.34, false),
      );
    }
    for (const o of this.bladeParts) o.userData.base = [o.scale.z, o.position.z];
    this.knifeMesh = new THREE.Mesh(knifeGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.4 }));
    this.knifeMesh.position.z = 0.05;
    this.knifeMesh.castShadow = true;
    b.handR.add(this.knifeMesh);
    this.showWeapon();
    // Pelerin omuzdan menteşeli üç parça: hızlandıkça kalkar, alt parçalar dalga gibi kıvrılır.
    this.cloakMat = rig.toon(L.cloak);
    this.cloakMat.side = THREE.DoubleSide;
    this.capeMat = rig.toon(L.cloak, 0.9);
    // Orman Kapşonu giyilince pelerin koyu yeşile döner (astarı daha koyu, şeridi soluk yeşil).
    const HOOD = 0x2f5e3c;
    this.cloakColors = [
      { mat: this.cloakMat, base: this.cloakMat.color.clone(), hood: new THREE.Color(HOOD) },
      { mat: this.capeMat, base: this.capeMat.color.clone(), hood: new THREE.Color(HOOD) },
    ];
    // Kapşon: başı saran kabuk, yüzü çevreleyen kenar, ensede sivri uç ve omuza dökülen kumaş. Arması yok.
    const hoodMat = rig.toon(HOOD);
    hoodMat.side = THREE.DoubleSide;
    const hoodDark = rig.toon(new THREE.Color(HOOD).multiplyScalar(0.55).getHex());
    this.hood = new THREE.Group();
    b.head.add(this.hood);
    const shell = rig.part(this.hood, GEO.cap, hoodMat, 0.083, 0.097, 0.092, 0, 0.076, -0.012);
    shell.rotation.x = -0.62;
    rig.part(this.hood, GEO.sphere, hoodMat, 0.077, 0.08, 0.062, 0, 0.058, -0.045);
    for (const s of [-1, 1]) {
      // Yanlar yüzü açık bırakır, çene hizasında içe doğru kıvrılır.
      const side = rig.part(this.hood, GEO.sphere, hoodMat, 0.014, 0.062, 0.05, s * 0.074, 0.05, -0.004);
      side.rotation.z = s * 0.12;
      rig.part(this.hood, GEO.box, hoodDark, 0.005, 0.085, 0.01, s * 0.066, 0.06, 0.04, false); // yüz kenarındaki gölge
    }
    // Alnın üstündeki yumuşak kıvrım.
    const fold = rig.part(this.hood, GEO.sphere, hoodMat, 0.066, 0.016, 0.026, 0, 0.142, 0.036, false);
    fold.rotation.x = 0.4;
    const tip = rig.part(this.hood, GEO.cone, hoodMat, 0.026, 0.06, 0.026, 0, 0.1, -0.104, false);
    tip.rotation.x = -2.3;
    rig.part(this.hood, GEO.sphere, hoodMat, 0.1, 0.04, 0.085, 0, -0.012, -0.012); // omuza dökülen yaka
    this.hood.visible = false;
    this.hoodShown = false;
    // Gözcü Gözlüğü: iki yuvarlak cam, köprü ve kulağa uzanan saplar.
    this.glassesMesh = new THREE.Group();
    b.head.add(this.glassesMesh);
    const frame = rig.toon(0x2a2a2e);
    const glass = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.5 });
    for (const s of [-1, 1]) {
      const ring = rig.part(this.glassesMesh, GEO.sphere, frame, 0.017, 0.017, 0.003, s * 0.029, 0.086, 0.074, false);
      ring.scale.z = 0.003;
      const lens = new THREE.Mesh(GEO.sphere, glass);
      lens.scale.set(0.014, 0.014, 0.002);
      lens.position.set(s * 0.029, 0.086, 0.077);
      this.glassesMesh.add(lens);
      rig.part(this.glassesMesh, GEO.box, frame, 0.003, 0.003, 0.06, s * 0.066, 0.088, 0.046, false);
    }
    rig.part(this.glassesMesh, GEO.box, frame, 0.016, 0.003, 0.003, 0, 0.09, 0.077, false);
    this.glassesMesh.visible = false;
    // Patlar mızraklar: her ön kolun dışında, kızağa bağlı iki mızrak; ucu ele doğru bakar.
    this.armSpears = [];
    const spearSteel = rig.toon(0x5c646c);
    const spearHot = rig.basic(0xff9a3a);
    const spearRail = rig.toon(0x3a3f45);
    for (const row of [0, 1]) {
      for (const s of [1, -1]) {
        const fore = s < 0 ? b.foreL : b.foreR;
        const sp = new THREE.Group();
        sp.position.set(s * (0.042 + row * 0.03), -0.1, row === 0 ? -0.006 : 0.018);
        fore.add(sp);
        rig.part(sp, GEO.capsule, spearSteel, 0.0125, 0.085, 0.0125, 0, 0, 0); // gövde
        const tip = rig.part(sp, GEO.cone, spearHot, 0.02, 0.06, 0.02, 0, -0.2, 0, false); // patlayıcı uç
        tip.rotation.x = Math.PI;
        rig.part(sp, GEO.box, spearRail, 0.012, 0.03, 0.02, -s * 0.012, 0.03, 0, false); // kızak
        rig.part(sp, GEO.box, spearRail, 0.012, 0.03, 0.02, -s * 0.012, -0.07, 0, false);
        sp.visible = false;
        this.armSpears.push(sp);
      }
    }
    // Kızıl Atkı: boynu saran kalın bir sargı ve göğüsten sarkan iki uç.
    this.scarfMesh = new THREE.Group();
    b.torso.add(this.scarfMesh);
    const red = rig.toon(0xb8241e);
    rig.part(this.scarfMesh, GEO.taper, red, 0.062, 0.034, 0.058, 0, 0.8, 0.004);
    for (const s of [-1, 1]) {
      const tail = rig.part(this.scarfMesh, GEO.box, red, 0.026, 0.12, 0.012, s * 0.018, 0.72, 0.066, false);
      tail.rotation.z = s * 0.08;
    }
    this.scarfMesh.visible = false;
    this.cloak.position.set(0, 0.778, -0.062);
    b.torso.add(this.cloak);
    this.cape?.dispose();
    this.cape = new Cape(b.torso, this.capeMat, 1.8);
    this.game.scene.add(this.cape.mesh);
    rig.mark();
    rig.part(this.cloak, GEO.sphere, this.cloakMat, 0.122, 0.024, 0.074, 0, -0.002, 0.056, false);
    // Boyunda toplanan kumaş ve göğüste pirinç toka.
    rig.part(this.cloak, GEO.sphere, this.cloakMat, 0.058, 0.026, 0.055, 0, 0.026, 0.056, false);
    rig.fuse(0.0055, 0.02);
    rig.part(this.cloak, GEO.sphere, brass, 0.011, 0.011, 0.007, 0, -0.008, 0.129, false);
    this.body.root.visible = this.mode !== 'titan';
    this.game.scene.add(this.body.root);
  }

  private skinOn = '';
  /** Seçili kostüme göre gövdeyi yeniden kurar (pelerin ve üstlük rengi değişir). */
  applySkin() {
    const k = SKINS[this.game.save.skin];
    this.skinOn = k.id;
    this.buildBody(k.cloak !== undefined ? { ...this.char.look, cloak: k.cloak, top: k.top ?? this.char.look.top } : this.char.look);
    this.syncHood();
  }

  /** Sınıf ve yükseltmelere göre değerleri kurar ve doldurur. */
  applyLoadout() {
    const s = this.game.save;
    this.cls = CLASSES[s.cls];
    const ch = CHARACTERS[s.char];
    if (ch !== this.char || s.skin !== this.skinOn) {
      this.char = ch;
      this.applySkin();
    }
    this.game.meter.learned = s.learned;
    this.game.meter.setInnate(ch.titan);
    // Atkı ustası atkısıyla doğar.
    if (ch.scarfArt && !s.inv.scarf) {
      s.inv.scarf = true;
      s.inv.wearScarf = true;
    }
    this.speedMul = this.cls.speed * ch.speed;
    this.reachMul = this.cls.reach * ch.reach;
    this.reelMul = this.cls.reel * ch.reel;
    this.maxHp = Math.round(this.cls.hp * ch.hp);
    this.maxGas = CFG.gas.max * this.cls.gas * ch.gas * (1 + 0.15 * s.upgrades.gas);
    this.maxBlades = Math.round(CFG.blade.max * ch.blades * (1 + 0.2 * s.upgrades.blade));
    this.spears = Math.max(this.spears, CFG.spear.start);
    this.hp = this.maxHp;
    this.gas = this.maxGas;
    this.fillSwords();
    this.ammo = CFG.rifle.ammo;
  }

  private wishDir(out: THREE.Vector3) {
    const inp = this.game.input;
    // Klavye ve dokunmatik çubuk toplanır; yön her durumda birim vektöre indirgenir.
    const f = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0) + inp.stickY;
    const s = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0) + inp.stickX;
    const yaw = this.game.camYaw;
    out.set(Math.sin(yaw) * f - Math.cos(yaw) * s, 0, Math.cos(yaw) * f + Math.sin(yaw) * s);
    if (out.lengthSq() > 0) {
      this.moveTarget = null; // klavye, fare hedefini iptal eder
      return out.normalize();
    }
    const t = this.moveTarget;
    if (t) {
      out.set(t.x - this.pos.x, 0, t.z - this.pos.z);
      const stop = this.mode === 'titan' ? 2.5 : this.mode === 'mounted' ? 3 : 0.7;
      if (out.length() < stop) {
        this.moveTarget = null;
        out.set(0, 0, 0);
      } else out.normalize();
    }
    return out;
  }

  /** Çift kanca: bakış yönünün sağına ve soluna birer kanca atar. Tutunacak yer bulunan yanlara saplanır. */
  private fireTwin() {
    const g = this.game;
    if (this.gas <= 0) {
      if (this.gasToastT <= 0) {
        this.gasToastT = 3;
        g.hud.toast('Gaz bitti — ikmal noktası bul');
      }
      return;
    }
    if (this.hookBlocked()) return;
    const G = CFG.grapple;
    const from = twinFrom.set(this.pos.x, this.pos.y + 1.2, this.pos.z);
    const aim = g.aimDir;
    const base = Math.atan2(aim.x, aim.z);
    const up = Math.max(aim.y, 0) + G.twinLift;
    // Her yana önce asıl açıyla, bulamazsa biraz daha geniş/dar ve alçak/yüksek açılarla bakılır.
    const hits = [-1, 1]
      .map((side) => {
        for (const spread of TWIN_SPREAD) {
          for (const lift of TWIN_LIFT) {
            const a = base + side * G.twinAngle * spread;
            twinDir.set(Math.sin(a), up + lift, Math.cos(a)).normalize();
            const h = this.grapple.aimRay(g, from, twinDir);
            if (h) return h;
          }
        }
        return null;
      })
      .filter((h) => h !== null);
    if (hits.length === 0) {
      g.hud.toast('İki yanda tutunacak yer yok');
      return;
    }
    const stood = this.onGround && this.mode === 'foot';
    if (this.mode === 'mounted') this.dismount(true);
    this.grapple.release();
    this.grapple.attach(hits[0].point, hits[0].giant);
    if (hits[1]) this.grapple2.attach(hits[1].point, hits[1].giant);
    this.twin = true;
    this.moveTarget = null;
    this.onGround = false;
    g.audio.hook();
    if (hits[1]) g.audio.hook(0.06);
    g.flight.launch(this.grapple.anchor, stood);
  }

  // ---------------------------------------------------------------- girdiler
  handleInput() {
    const g = this.game;
    const inp = g.input;
    if (this.dead || this.gestureT >= 0) return;
    // Koza: içindeyken yalnızca erken kırılabilir; devin elindeyken de kurulabilir.
    if (g.cocoon.active || (this.mode !== 'titan' && inp.pressed('KeyC'))) {
      if (inp.pressed('KeyC')) g.cocoon.toggle(g);
      if (g.cocoon.active) return;
    }
    if (this.grabbedBy) {
      this.struggle();
      return;
    }
    // Çelik Soyu: B ile uyanış.
    if (inp.pressed('KeyB')) g.blood.awaken();
    // Top başında: tık ateş eder, E ya da Space toptan ayırır.
    if (g.cannons.manned !== null) {
      g.cannons.input(g);
      return;
    }
    // Sağ tık: kısa tıkla imlecin gösterdiği yere git; basılı tutunca baktığın yöne koş, bırakınca dur.
    if (inp.mouseDown(2)) {
      this.moveHold += g.frameDt;
      if (inp.locked) this.moveTarget = this.targetBuf.set(this.pos.x + Math.sin(g.camYaw) * 40, this.pos.y, this.pos.z + Math.cos(g.camYaw) * 40);
      else this.moveTarget = this.targetBuf.copy(g.aimPoint);
    } else {
      if (this.moveHold > 0.3) this.moveTarget = null;
      this.moveHold = 0;
    }
    if (this.mode === 'titan') {
      if (this.titan.emerging) {
        this.moveTarget = null; // dönüşüm sahnesinde gövde kükrer; hareket ve güç yok
        return;
      }
      // G basılıyken gard; gardda sol tık basılı tutulursa yumruklar seri hâlinde çıkar.
      this.titan.setGuard(inp.down('KeyG'), this);
      if (inp.mousePressed(0) || (this.titan.guarding && inp.mouseDown(0))) this.titan.punch(this);
      if (inp.pressed('KeyV')) this.titan.kick(this);
      if (inp.pressed('KeyQ')) this.titan.cast('q', this);
      if (inp.pressed('KeyE')) this.titan.cast('e', this);
      if (inp.pressed('KeyF')) this.titan.bite(this);
      if (inp.pressed('KeyR')) this.titan.steam(this);
      if (inp.pressed('KeyX')) this.titan.cast('x', this);
      // Tab: çarkta aktarılmış güçler arasında geçer.
      if (inp.pressed('Tab')) this.titan.switchSet();
      for (const id of this.titan.sets) if (inp.pressed(`Set_${id}`)) this.titan.switchSet(id);
      // L: şansla çıkan görünüşü al; alınacak bir şey yoksa Dev Güçleri sayfası.
      if (inp.pressed('KeyL') && !this.titan.claim()) g.powerPage.show(this.titan.def.id);
      if (inp.pressed('Space') && this.titan.tryLeap(this)) {
        // Nişanlı ense atlayışı başladı.
      } else if (inp.pressed('Space') && this.onGround && !this.titan.wall) {
        if (this.titan.def.jump > 0 && this.footOffT <= 0) {
          this.vel.y = this.titan.def.jump;
          this.onGround = false;
          this.titan.jumped = true;
        } else {
          this.titan.slam(this); // zıplayamayan form olduğu yerde tepinir
        }
      }
      if (inp.pressed('KeyT')) this.revert();
      return;
    }
    // Tab: dev çarkını açar; hangi deve dönüşüleceği oradan seçilir.
    if (inp.pressed('Tab')) g.wheel.show();
    if (inp.pressed('KeyL')) g.powerPage.show(g.meter.selected);
    if (inp.pressed('KeyT')) {
      this.tryTransform();
      return;
    }
    if (inp.pressed('KeyF')) g.horse.call(g);
    // E: önce etkileşim (kapı düğmesi, sandık, at…); etkileşecek bir şey yoksa sıradaki tekniği seçer.
    if (inp.pressed('KeyE') && !this.interact()) g.techPage.cycle();
    if (inp.pressed('KeyR')) this.useAbility();
    if (inp.pressed('KeyQ') && g.spears.fire(g) !== false) this.reveal();
    // İşaret fişeği ve beceri ağacından alınan etkin beceriler.
    if (inp.pressed('KeyJ')) g.flares.fire();
    if (inp.pressed('KeyN')) this.swapWeapon();
    if (inp.pressed('KeyZ')) this.girdap();
    if (inp.pressed('KeyX')) this.dash();
    // Özellikler sayfasından alınan teknikler: E sıradakini seçer, Y seçili olanı kullanır.
    if (inp.pressed('KeyY')) this.useTech();
    // G: iki yana birden kanca atar; basılı tuttukça iki halat da çeker.
    if (inp.pressed('KeyG')) this.fireTwin();
    // Envanter açıkken sol tık seçili eşyayı kullanır (kılıç seçiliyse her zamanki gibi savurur).
    if (g.inventory.open && inp.mousePressed(0) && g.inventory.useSelected()) return;
    // Sol tık: imlecin altında tutunacak yer varsa kanca atar; yakında dev varsa (ya da kanca atılamadıysa) kılıç savurur.
    if (this.weapon === 'rifle' && (inp.mousePressed(0) || (inp.mouseDown(0) && this.rifleCd <= 0 && !this.grapple.active)) && this.shoot()) {
      // Tüfek: nişangâhta dev varsa ateş eder (kanca atılmaz).
    } else if (inp.mousePressed(0)) {
      let hooked = false;
      const stood = this.onGround && this.mode === 'foot';
      const hit = this.gas > 0 && this.hookOff <= 0 ? this.grapple.aim(g) : null;
      if (hit) {
        if (this.mode === 'mounted') this.dismount(true);
        if (this.twin) this.grapple.release();
        this.twin = false;
        this.stickyHook = false;
        hooked = this.grapple.fire(g);
        if (hooked) {
          this.moveTarget = null;
          g.flight.launch(this.grapple.anchor, stood);
        }
      } else if (this.gas <= 0 && this.gasToastT <= 0) {
        this.gasToastT = 3;
        g.hud.toast('Gaz bitti — ikmal noktası bul');
      } else if (!this.giantNear()) this.hookBlocked();
      if (!hooked || this.giantNear()) this.startSwing();
    }
    if (this.twin) {
      if (!inp.down('KeyG') || !this.grapple.active) {
        this.twin = false;
        this.grapple.release();
      }
    } else if (!inp.mouseDown(0) && this.grapple.active && !this.stickyHook) this.grapple.release();
    if (!this.grapple.active) this.stickyHook = false;
    if (inp.pressed('Space')) {
      if (this.mode === 'mounted') this.dismount(true);
      else if (this.grapple.active) {
        this.grapple.release();
        this.vel.y = Math.max(this.vel.y, 0) + 13;
        this.onGround = false;
      } else if (this.onGround) {
        this.vel.y = P.jump;
        this.onGround = false;
      }
    }
  }

  // ---------------------------------------------------------------- kırılan kanca
  /** Kanca kırık: yeniden atılabilene dek kalan süre (sn). */
  hookOff = 0;

  /** Trol Dev kancayı yakalayıp koparır: halat kopar, teçhizat bir süre kanca atamaz. */
  breakHook(by: Giant, at: THREE.Vector3) {
    const g = this.game;
    this.grapple.release();
    this.grapple2.release();
    this.twin = false;
    this.stickyHook = false;
    this.hookOff = CFG.grapple.broken;
    by.snapHook();
    g.particles.burst(at, 26, 16, 0.5, 0xffd27a, 0.6, -14, 0.5);
    g.particles.burst(at, 14, 9, 0.9, 0xc9ced2, 0.8, -20, 0.8, -0.2);
    g.audio.block();
    g.shakeCam(0.5);
    g.hud.callout('KANCA KIRILDI');
    g.hud.toast(`${by.type.name} kancanı kopardı — ${CFG.grapple.broken} sn kanca yok, koş ya da atına bin`);
  }

  /** Kanca kırıksa kalan süreyi söyler ve true döner. */
  private hookBlocked() {
    if (this.hookOff <= 0) return false;
    if (this.gasToastT <= 0) {
      this.gasToastT = 1;
      this.game.hud.toast(`Kanca kırık — ${Math.ceil(this.hookOff)} sn sonra hazır`);
    }
    return true;
  }

  // ---------------------------------------------------------------- yakalanma
  canBeGrabbed() {
    return !this.dead && this.mode !== 'titan' && this.invuln <= 0 && this.ridingT <= 0 && this.grabbedBy === null && !this.game.cocoon.active;
  }

  /** Bir dev oyuncuyu eline aldı. */
  grab(by: Giant) {
    if (this.mode === 'mounted') this.dismount(true);
    this.grapple.release();
    this.moveTarget = null;
    this.swingT = -1;
    this.spinT = 0;
    this.grabbedBy = by;
    this.escape = 0;
    this.burstCd = 0;
    this.onGround = false;
    this.hp = Math.max(1, this.hp - CFG.grab.squeeze);
    this.game.onPlayerGrabbed(by);
  }

  /** Dev oyuncuyu kendiliğinden bıraktı (sersemledi, düştü, öldü). */
  releaseGrab(by: Giant) {
    if (this.grabbedBy !== by) return;
    this.grabbedBy = null;
    this.vel.set(0, 3, 0);
    this.onGround = false;
    this.invuln = Math.max(this.invuln, 0.8);
  }

  /**
   * Devin elindeyken kurtulma manevraları:
   * sol tık parmakları keser, Space gaz patlamasıyla sıyırır, T (mümkünse) elin içinde deve dönüşür.
   */
  private struggle() {
    const g = this.game;
    const inp = g.input;
    const by = this.grabbedBy!;
    const G = CFG.grab;
    // Büyük devlerin elinden kurtulmak daha zordur.
    const gain = clamp(10 / by.h, 0.6, 1) * (g.save.inv.wearScarf ? CFG.gear.scarfEscape : 1);
    if (inp.pressed('KeyT') && g.meter.canTransform()) {
      this.grabbedBy = null;
      by.stun(3);
      this.tryTransform();
      return;
    }
    if (inp.mousePressed(0)) {
      this.escape += G.slashGain * gain * (this.blades > 0 ? 1 : 0.5);
      this.swingT = 0;
      g.audio.swing();
      by.handWorld(tmp);
      g.particles.burst(tmp, 8, 7, 0.4, 0xff6a5a, 0.8);
    }
    if (inp.pressed('Space') && this.burstCd <= 0) {
      if (this.gas >= G.burstGas) {
        this.gas -= G.burstGas;
        this.escape += G.burstGain * gain;
        this.burstCd = 0.5;
        g.audio.gas();
        g.particles.burst(this.pos, 26, 12, 0.6, 0xcfe4ee, 1);
      } else if (this.gasToastT <= 0) {
        this.gasToastT = 2;
        g.hud.toast('Gaz yok — kılıçla kes (sol tık)');
      }
    }
    if (this.escape >= 100) this.breakFree();
  }

  private breakFree() {
    const by = this.grabbedBy;
    if (!by) return;
    this.grabbedBy = null;
    this.escape = 0;
    by.handWorld(tmp);
    this.game.onBrokeFree(tmp);
    by.stun(1.8);
    // Devin yüzünden uzağa, yukarı doğru fırla.
    const dx = this.pos.x - by.pos.x;
    const dz = this.pos.z - by.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    this.vel.set((dx / l) * 9, 11, (dz / l) * 9);
    this.onGround = false;
    this.invuln = 1.2;
  }

  /** Dev ısırdı: ağır hasar. Hayatta kalırsa oyuncu yere fırlatılır. */
  bitten(dmg: number, by: Giant) {
    if (this.grabbedBy !== by) return;
    const g = this.game;
    this.grabbedBy = null;
    this.escape = 0;
    this.hp -= dmg;
    this.vel.set(Math.sin(by.yaw) * 8, 2, Math.cos(by.yaw) * 8);
    this.onGround = false;
    this.invuln = 1.5;
    g.onPlayerHurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.deadT = 0;
      this.eaten = true;
      g.onPlayerDied();
    }
  }

  /** Kılıç menzili civarında canlı bir dev var mı? */
  private giantNear() {
    for (const gi of this.game.giants) {
      if (!gi.alive) continue;
      const d = Math.hypot(gi.pos.x - this.pos.x, gi.pos.z - this.pos.z);
      if (d < gi.h * 0.5 + 9 && this.pos.y - gi.pos.y < gi.h + 8) return true;
    }
    return false;
  }

  /** Koza kırıldı: kısa süre dokunulmaz, hafifçe sıçrar. */
  shieldBreak() {
    this.invuln = Math.max(this.invuln, 1.2);
    if (!this.dead) {
      this.vel.y = 7;
      this.onGround = false;
    }
  }

  /** E: yakındaki şeyle etkileşir; etkileşecek bir şey yoksa false döner. */
  private interact(): boolean {
    const g = this.game;
    if (this.mode === 'mounted') {
      this.dismount(false);
      return true;
    }
    if (g.march.tryTalk()) return true;
    if (g.npcs.tryOpen()) return true;
    if (g.gates.press(this.pos)) return true;
    if (g.treasure.press()) return true;
    const crate = g.crates.nearest(this.pos, CFG.crate.reach);
    if (crate) {
      g.crates.open(crate, g);
      return true;
    }
    const arms = g.armory.near(this.pos);
    if (arms) {
      g.armory.take(arms, g);
      return true;
    }
    const gun = g.cannons.nearest(this.pos);
    if (gun !== null) {
      g.cannons.man(gun, g);
      return true;
    }
    if (this.pos.distanceTo(g.horse.pos) < 4.5) {
      this.mount();
      return true;
    }
    return false;
  }

  /** HUD ipucu için: E tuşu şu an ne yapar? */
  /** E tuşunun şu an ne yapacağı (dokunmatik tuşun yazısı için). */
  interactKind(): Interact {
    if (this.mode === 'titan' || this.dead) return '';
    if (this.mode === 'mounted') return 'dismount';
    if (this.game.npcs.near(this.pos)) return 'talk';
    if (this.game.treasure.hint() || this.game.crates.nearest(this.pos, CFG.crate.reach)) return 'open';
    if (this.game.armory.near(this.pos)) return 'arms';
    if (this.game.cannons.manned === null && this.game.cannons.nearest(this.pos) !== null) return 'cannon';
    if (this.pos.distanceTo(this.game.horse.pos) < 4.5) return 'mount';
    return '';
  }

  interactHint() {
    if (this.mode === 'titan' || this.dead) return '';
    if (this.hookOff > 0) return `Kanca kırık — ${Math.ceil(this.hookOff)} sn`;
    if (this.mode === 'mounted') return 'E — Attan in';
    const guns = this.game.cannons;
    if (guns.manned !== null) {
      const touch = this.game.input.touch;
      const fire = touch ? 'ATEŞ' : 'Tıkla: ateş';
      const leave = touch ? 'İN: toptan ayrıl' : 'E: toptan ayrıl';
      const reload = guns.cooldown > 0 ? ' (dolduruluyor)' : '';
      if (guns.manual) return `Elle nişan: gülle düşer, hedefin üstüne tut — ${fire}${reload} · ${leave}`;
      if (guns.lock) return `Hedef: ${guns.lock.type.name} · ${Math.round(guns.aimDist)} m — ${fire}${reload} · ${leave}`;
      if (!guns.aimOk) return `${guns.aimDist > 0 ? 'Menzil dışı' : 'Top o yöne dönemez'} · ${leave}`;
      return `Bir deve nişan al — ${fire}${reload} · ${leave}`;
    }
    const npc = this.game.npcs.near(this.pos);
    if (npc) return `E — ${npc.name} ile konuş`;
    const dig = this.game.treasure.hint();
    if (dig) return dig;
    const crate = this.game.crates.nearest(this.pos, CFG.crate.reach);
    if (crate) return `E — ${crateLabel(crate)}nı aç`;
    const arms = this.game.armory.near(this.pos);
    if (arms) return this.swordsNeeded > 0 ? `E — Kutudan ${this.swordsNeeded} kılıç al (${arms.name})` : `Kılıç kutusu — ${arms.name}`;
    if (guns.nearest(this.pos) !== null) return 'E — Topun başına geç';
    const door = this.game.gates.hint(this.pos);
    if (door) return door;
    if (this.pos.distanceTo(this.game.horse.pos) < 4.5) return 'E — Ata bin';
    return '';
  }

  mount() {
    this.grapple.release();
    this.mode = 'mounted';
    this.moveTarget = null;
    this.game.horse.mode = 'ridden';
    this.onGround = true;
  }

  dismount(jump: boolean) {
    const h = this.game.horse;
    this.mode = 'foot';
    this.moveTarget = null;
    h.mode = 'idle';
    if (jump) {
      this.pos.set(h.pos.x, h.pos.y + 1.2, h.pos.z);
      this.vel.copy(h.vel);
      this.vel.y = 9;
      this.onGround = false;
    } else {
      this.pos.set(h.pos.x - Math.cos(h.yaw) * 1.5, h.pos.y, h.pos.z + Math.sin(h.yaw) * 1.5);
      this.vel.set(0, 0, 0);
      this.onGround = true;
    }
  }

  private startSwing() {
    if (this.attackCd > 0 || this.drawT > 0.12) return;
    this.throwing = false;
    if (this.giantNear()) this.reveal();
    this.swingT = 0;
    this.attackCd = CFG.sword.cooldown;
    this.swingHit.clear();
    this.swingBonus = 1;
    this.swingReach = 0;
    if (this.heavyT > 0) {
      this.heavyT = 0;
      this.swingBonus = 3; // zırh delen darbe
      this.swingReach = 1.5;
    }
    // Kılıcın havada bıraktığı soluk iz; her vuruşta öbür yana eğilir.
    const g = this.game;
    const yaw = g.aimYaw();
    this.swingSide *= -1;
    look.set(Math.sin(yaw), 0, Math.cos(yaw));
    tmp.set(this.pos.x + look.x * 1.5, this.pos.y + 1.15, this.pos.z + look.z * 1.5);
    g.slashes.spawn(tmp, look, this.swingBonus >= 3 ? 2.3 : 1.5, this.swingBonus >= 3 ? 0xc8a050 : 0x7f9ab0, this.swingSide * 0.55, 0.2);
    this.game.audio.swing();
  }

  private useAbility() {
    if (this.abilityCd > 0) return;
    const g = this.game;
    switch (this.cls.id) {
      case 'nefer':
        this.hp = Math.min(this.maxHp, this.hp + 40);
        this.invuln = Math.max(this.invuln, 2);
        g.audio.pickup();
        break;
      case 'as':
        this.spinT = 0.7;
        this.swingHit.clear();
        g.audio.swing();
        break;
      case 'muhafiz':
        this.heavyT = 5;
        g.audio.clang();
        break;
      case 'taktisyen': {
        let n = 0;
        for (const gi of g.giants) {
          if (gi.alive && gi.pos.distanceTo(this.pos) < 95) {
            gi.slowT = 9;
            gi.marked = true;
            n++;
          }
        }
        for (let i = 0; i < 40; i++) g.particles.emit(this.pos.x, this.pos.y + 2 + i * 1.5, this.pos.z, 0, 30, 0, 1.6, 0xff4030);
        g.audio.whistle();
        g.hud.toast(`${n} dev işaretlendi`);
        break;
      }
    }
    this.abilityCd = this.cls.abilityCd;
    g.hud.toast(this.cls.ability);
  }

  // ---------------------------------------------------------------- dönüşüm
  private tryTransform() {
    const g = this.game;
    const m = g.meter;
    if (g.march.inRealm) {
      g.hud.toast('Buz Âlemi’nde dönüşemezsin');
      return;
    }
    if (!m.canTransform()) {
      g.hud.toast(m.usesInnate ? `${FORMS[m.selected].name} için dev barı tamamen dolmalı` : !m.has(m.selected) ? 'İğnen yok — ışıklı bir kutu bul' : 'Dev barı en az yarıya kadar dolmalı');
      return;
    }
    if (this.mode === 'mounted') this.dismount(false);
    this.grapple.release();
    this.moveTarget = null;
    // Dönüşüm hareketi: elini ısırır (Kız Dev'de yüzükle parmağını keser); kesik anında yıldırım düşer.
    // Devin elindeyken hareketsiz, hemen dönüşür.
    if (!this.grabbedBy && this.gestureT < 0) {
      this.gestureT = 0;
      this.gestureKind = m.selected === 'avci' ? 'ring' : 'bite';
      this.gestureHit = false;
      this.vel.set(0, Math.min(0, this.vel.y), 0);
      return;
    }
    this.finishTransform();
  }

  /** Dönüşüm hareketi: -1 değilse süren hareketin zamanı; türü (el ısırma ya da yüzükle parmak kesme). */
  gestureT = -1;
  gestureKind: 'bite' | 'ring' = 'bite';
  private gestureHit = false;

  /** Dönüşüm hareketini ilerletir: kesik anında kan ve kıvılcım, sonunda dönüşüm. */
  private stepGesture(dt: number) {
    const g = this.game;
    const G = CFG.gesture;
    this.gestureT += dt;
    this.vel.x = 0;
    this.vel.z = 0;
    if (!this.gestureHit && this.gestureT >= G.hit) {
      this.gestureHit = true;
      const hand = (this.gestureKind === 'ring' ? this.body.handL : this.body.handR).getWorldPosition(tmp);
      g.particles.burst(hand, 18, 5, 0.6, 0xc8202a, 0.15);
      g.particles.burst(hand, 10, 8, 0.35, 0xfff0b0, 0.1, 0, 0.3);
      if (this.gestureKind === 'ring') g.audio.clang();
      g.audio.bite(0.35);
      g.hud.flash('#a01818', 0.35, 0.25);
      g.shakeCam(0.3);
    }
    if (this.gestureT >= G.total) {
      this.gestureT = -1;
      this.finishTransform();
    }
  }

  private finishTransform() {
    const g = this.game;
    const m = g.meter;
    if (!m.canTransform() || this.dead) return;
    const form = m.selected;
    m.transform();
    this.moveTarget = null;
    this.mode = 'titan';
    this.pos.y = g.world.heightAt(this.pos.x, this.pos.z);
    this.vel.set(0, 0, 0);
    this.onGround = true;
    this.swingT = -1;
    this.spinT = 0;
    this.body.root.visible = false;
    this.titan.enter(form);
    g.onTransform();
  }

  /**
   * Sıradaki mızrağın koldaki yeri (dünya konumu): en son takılan mızrak ilk atılır.
   * Kolda görünen mızrak yoksa (dörtten fazlası kılıfta durur) sağ ön kol kullanılır.
   */
  spearOrigin(out: THREE.Vector3) {
    const i = Math.min(this.spears, this.armSpears.length) - 1;
    const sp = this.armSpears[Math.max(0, i)];
    if (!sp) return out.set(this.pos.x, this.pos.y + 1.3, this.pos.z);
    this.body.root.updateWorldMatrix(true, true);
    return sp.getWorldPosition(out);
  }

  revert() {
    if (this.mode !== 'titan') return;
    const g = this.game;
    this.mode = 'foot';
    this.footOffT = 0;
    this.blindT = 0;
    this.titanResting = false;
    this.titan.exit();
    this.body.root.visible = true;
    const napeY = this.titan.def.height * 0.8;
    tmp.set(this.pos.x, this.pos.y + napeY, this.pos.z);
    g.particles.burst(tmp, 120, 26, 2.4, 0xdddddd, 6, 8);
    this.pos.y += napeY;
    this.vel.set(-Math.sin(this.faceYaw) * 6, 9, -Math.cos(this.faceYaw) * 6);
    this.onGround = false;
    this.invuln = 1.5;
    g.meter.end();
    this.moveTarget = null;
    g.hud.toast('İnsan formuna döndün');
    g.march.onRevert();
  }

  // ---------------------------------------------------------------- hasar
  /** `pierce`: dev formunda gardı delen oran (tekme gibi; 0 = gard tamamen işler). */
  takeHit(dmg: number, from: THREE.Vector3, knock: number, pierce = 0) {
    if (this.dead || this.invuln > 0 || this.grabbedBy || this.game.cocoon.active) return;
    const g = this.game;
    // Sur gövdesinin ardındaki oyuncuya darbe ulaşmaz (surun üstünde ya da kapıdan geçen hatta ulaşır).
    if (wallBetween(from.x, from.z, this.pos.x, this.pos.z, this.pos.y + 1)) return;
    // Atkı ustası: gelen darbeden kendiliğinden sıyrılır (bekleme süresi dolduysa).
    if (this.mode !== 'titan' && this.scarfOn && this.dodgeCd <= 0) {
      this.dodgeCd = CFG.perk.dodgeCd;
      this.invuln = 0.6;
      const ex = this.pos.x - from.x;
      const ez = this.pos.z - from.z;
      const el = Math.hypot(ex, ez) || 1;
      this.vel.x = (ex / el) * 22;
      this.vel.z = (ez / el) * 22;
      this.vel.y = Math.max(this.vel.y, 9);
      g.hud.callout('SIYRILDI');
      return;
    }
    if (this.mode === 'titan') {
      const blocked = this.titan.blockFrom(this, from, pierce);
      g.meter.hit(CFG.titan.hitDrain * ((dmg * (1 - blocked)) / 30) * this.titan.def.armor);
      // Engellenmeyen darbe sakatlayabilir: ayak kopar ya da gözler vurulur.
      if (blocked < 0.5 && dmg > 0) {
        const M = CFG.maim;
        const roll = Math.random();
        if (this.footOffT <= 0 && roll < M.foot) {
          this.footOffT = M.regrow;
          g.hud.callout('AYAĞIN KOPTU');
          g.hud.toast(`Ayağın ${M.regrow} sn sonra yeniden çıkacak — o zamana dek koşamaz, sıçrayamazsın`);
        } else if (this.blindT <= 0 && roll > 1 - M.eye) {
          this.blindT = M.blind;
          g.hud.callout('GÖZLERİN VURULDU');
        }
      }
      if (g.meter.value <= 0) this.revert();
      this.invuln = blocked > 0 ? 0.35 : 0.5;
      // Ağır darbe dev gövdesini de biraz geri iter (gardda daha az).
      const dx = this.pos.x - from.x;
      const dz = this.pos.z - from.z;
      const l = Math.hypot(dx, dz) || 1;
      const push = knock * (blocked > 0 ? 0.25 : 0.5);
      this.vel.x += (dx / l) * push;
      this.vel.z += (dz / l) * push;
      g.shakeCam(blocked > 0 ? 0.25 : 0.4);
      if (blocked <= 0) g.audio.hurt();
      return;
    }
    if (this.mode === 'mounted') this.dismount(true);
    this.grapple.release();
    this.moveTarget = null;
    this.hp -= dmg;
    this.invuln = 1;
    const dx = this.pos.x - from.x;
    const dz = this.pos.z - from.z;
    const l = Math.hypot(dx, dz) || 1;
    this.vel.set((dx / l) * knock, 8, (dz / l) * knock);
    this.onGround = false;
    g.onPlayerHurt();
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true;
      this.deadT = 0;
      g.onPlayerDied();
    }
  }

  private respawn() {
    const g = this.game;
    this.dead = false;
    this.eaten = false;
    this.grabbedBy = null;
    this.moveTarget = null;
    this.mode = 'foot';
    // Baskın sürerken savunulan yerin yanında, değilse en son uğranan yapının yanında doğar.
    const rp = g.trials.respawnPoint() ?? g.raid.respawnPoint();
    const camp = rp ? null : g.camps.respawnPoint();
    if (rp) this.pos.set(rp[0], rp[1], rp[2]);
    else if (camp) this.pos.set(camp.pos[0], camp.pos[1], camp.pos[2]);
    else this.pos.set(P.spawn.x, 0, P.spawn.z);
    this.vel.set(0, 0, 0);
    this.onGround = rp === null && camp === null;
    this.hp = this.maxHp;
    this.gas = this.maxGas;
    this.fillSwords();
    this.ammo = CFG.rifle.ammo;
    this.spears = Math.max(this.spears, CFG.spear.start);
    this.invuln = 2;
    g.meter.value = Math.floor(g.meter.value * 0.5);
    g.horse.pos.set(this.pos.x + 4, g.world.heightAt(this.pos.x + 4, this.pos.z), this.pos.z);
    g.horse.mode = 'idle';
    g.hud.toast(rp ? 'Baskın yerinde yeniden doğdun' : camp ? `${camp.name} yanında yeniden doğdun` : 'Taç Suru’nda yeniden doğdun');
  }

  // ---------------------------------------------------------------- kılıç
  private bladeCheck(extraReach: number, pierce: boolean) {
    const g = this.game;
    chest.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
    const sharp = this.blades > 0;
    // Kılıç köylülere de değer: gizli dönüşümcü kaçıp deve dönüşür.
    if (this.mode === 'foot') g.villagers.slash(chest, CFG.sword.reach * this.reachMul + extraReach);
    for (const gi of g.giants) {
      if (!gi.alive || this.swingHit.has(gi)) continue;
      const span = gi.h * (gi.long ? 1.6 : 1) + 12;
      if (Math.abs(gi.pos.x - this.pos.x) > span || Math.abs(gi.pos.z - this.pos.z) > span) continue;
      const reach = CFG.sword.reach * this.reachMul + extraReach;
      // Koruyucu Dev'in göğsündeki Buz Yürek.
      if (gi.long && chest.distanceTo(gi.heartWorld(tmp)) < reach + LONG.heart.r) {
        this.swingHit.add(gi);
        const r = gi.hitHeart(sharp);
        if (r === 'dull') this.dullToast();
        else if (r === 'hit') {
          this.useBlade();
          g.audio.shatter();
          g.particles.burst(tmp, 40, 22, 1, 0xa8ecff, 5, -6);
          g.hud.callout('BUZ YÜREK');
        }
        continue;
      }
      // Yüzünün önündeyken gözlere yakın savruş gözleri keser: dev kör olur ve sersemler (kör dev yeniden kesilmez, ensesi açılır).
      if (gi.blindT <= 0 && gi.faces(this.pos.x, this.pos.z)) {
        gi.eyesWorld(eye);
        const de = chest.distanceTo(eye);
        if (de < reach + gi.eyeRadius && de < chest.distanceTo(gi.napeWorld(tmp))) {
          this.swingHit.add(gi);
          // Kılıç ustası: göze inen keskin kesik ense kesiği sayılır.
          if (this.char.eyeKill && sharp) this.afterNape(gi.hitNape(g, true, pierce), eye, gi);
          else this.afterEyes(gi.hitEyes(sharp), eye, gi);
          continue;
        }
      }
      gi.napeWorld(tmp);
      if (chest.distanceTo(tmp) < reach + gi.napeRadius) {
        // Tek temiz ense kesiği devi öldürür.
        this.swingHit.add(gi);
        this.afterNape(gi.hitNape(g, sharp, pierce), tmp, gi);
        continue;
      }
      // Kol Kesme: önkola değen savruş kolları koparır (dev bir süre tutamaz, vuramaz).
      if (this.has('kolkes') && gi.armlessT <= 0 && !gi.heavy && sharp) {
        let cut = false;
        for (let i = 0; i < 2 && !cut; i++) {
          gi.armWorld(i, tmp);
          if (chest.distanceTo(tmp) < reach + gi.h * 0.06 + 0.6 && gi.cutArms(g)) {
            cut = true;
            this.swingHit.add(gi);
            this.useBlade();
            g.audio.slash(0.5);
            g.hud.callout('KOLLAR KESİLDİ');
            g.hud.toast(`${gi.type.name} kollarını kaybetti — ${CFG.skills.armRegrow} sn seni tutamaz, vuramaz`);
          }
        }
        if (cut) continue;
      }
      for (let i = 0; i < 2; i++) {
        gi.footWorld(i, tmp);
        if (chest.distanceTo(tmp) < reach + gi.legRadius) {
          this.swingHit.add(gi);
          const r = gi.hitLeg(sharp, pierce);
          if (r === 'dull') this.dullToast();
          else if (r !== 'none') {
            this.useBlade();
            g.legFx(tmp, gi, r === 'down');
            if (r === 'down') g.hud.toast(`${gi.type.name} yere düştü — ensesine tek vuruş yeter!`);
            else g.hud.toast(`${gi.type.name} sendeledi — bacağına bir daha vur`);
          }
          break;
        }
      }
    }
  }

  private dullToast() {
    if (this.blockedToastT > 0) return;
    this.blockedToastT = 3;
    this.game.audio.clang();
    this.game.hud.toast('Kılıcın kalmadı — demirciden ya da açık kılıç kutusundan al');
  }

  private afterEyes(res: EyeResult, at: THREE.Vector3, gi: Giant) {
    const g = this.game;
    if (res === 'none') return;
    if (res === 'dull') {
      this.dullToast();
      return;
    }
    if (res === 'blocked') {
      g.audio.clang();
      g.particles.burst(at, 12, 10, 0.4, 0xfff0b0, 0.4);
      if (this.blockedToastT <= 0) {
        this.blockedToastT = 4;
        g.hud.toast('Yüzü zırhlı — gözlerine kılıç işlemiyor');
      }
      return;
    }
    this.useBlade();
    g.audio.hit();
    g.particles.burst(at, 26, 10, 0.6, 0xd8302a, 0.6 + gi.h * 0.02);
    g.particles.burst(at, 14, 6, 1.2, 0xf4f0e8, gi.h * 0.04, 2);
    g.hud.callout('GÖZLERİ KÖR');
    g.hud.toast(`${gi.type.name} kör oldu ve sersemledi — arkasına dolan, enseye vur!`);
  }

  private showWeapon() {
    // Bıçak elde: sağ eldeki kılıç gizlenir. Yeni kılıç çekilirken eller bir an boştur; kılıç kalmadıysa kırık dibi durur.
    const knife = this.knifeOn;
    const drawing = this.drawT > CFG.blade.draw * 0.5;
    const stub = this.blades <= 0;
    this.bladeParts.forEach((o, i) => {
      o.visible = this.weapon === 'blade' && !drawing && !(knife && i >= 3) && !(stub && i % 3 === 2);
      const [len, z] = o.userData.base as [number, number];
      const cut = stub && i % 3 === 1;
      o.scale.z = cut ? len * 0.2 : len;
      o.position.z = cut ? z - len * 0.4 : z;
    });
    for (const o of this.rifleParts) o.visible = this.weapon === 'rifle' && !knife;
    this.knifeMesh.visible = knife;
    this.spareParts.forEach((row, k) => row.forEach((o) => (o.visible = this.spares > k)));
  }
  private knifeOn = false;
  /** Envanterde bıçak seçilince ele bıçak gelir. */
  holdKnife(on: boolean) {
    if (this.knifeOn === on) return;
    this.knifeOn = on;
    this.showWeapon();
  }

  /** N: kılıç ile tüfek arasında geçer. */
  swapWeapon() {
    if (this.mode === 'titan' || this.dead) return;
    this.weapon = this.weapon === 'blade' ? 'rifle' : 'blade';
    this.showWeapon();
    this.game.audio.pickup();
    this.game.hud.toast(this.weapon === 'rifle' ? `Tüfek — ${this.ammo} mermi · nişangâhı devin ensesine ya da gözüne getir ve tıkla` : 'Kılıçlar çekildi');
  }

  /**
   * Tüfekle ateş: nişan hattındaki ilk devi vurur. Enseye isabet temiz bir kesik sayılır, göze isabet kör eder,
   * gövdeye isabet devi sendeletir. Nişanda dev yoksa false döner (tık kancaya gider).
   */
  private shoot() {
    const g = this.game;
    const R = CFG.rifle;
    const o = g.camera.position;
    const d = g.aimDir;
    const found = this.aimGiant(R.range);
    const best = found?.gi ?? null;
    const bestT = found?.t ?? 0;
    if (!best || Math.hypot(best.pos.x - this.pos.x, best.pos.z - this.pos.z) > R.range) return false;
    if (this.rifleCd > 0) return true;
    if (this.ammo <= 0) {
      this.rifleCd = 0.6;
      g.hud.toast('Mermi bitti — ikmal noktası ya da kılıç sandığı bul (N: kılıca geç)');
      return true;
    }
    this.ammo -= 1;
    this.rifleCd = R.cd;
    this.reveal();
    this.faceYaw = Math.atan2(d.x, d.z);
    const from = this.spearOrigin(new THREE.Vector3());
    g.audio.spearFire();
    g.shakeCam(0.25);
    g.particles.burst(from, 12, 10, 0.25, 0xffd27a, 0.5);
    // Nişan hattının enseye ve göze ne kadar yakın geçtiğine bakılır.
    const near = (pt: THREE.Vector3) => {
      const t = Math.max(0, (pt.x - o.x) * d.x + (pt.y - o.y) * d.y + (pt.z - o.z) * d.z);
      return Math.hypot(o.x + d.x * t - pt.x, o.y + d.y * t - pt.y, o.z + d.z * t - pt.z);
    };
    const nape = best.napeWorld(new THREE.Vector3());
    const eyes = best.eyesWorld(new THREE.Vector3());
    const behind = !best.faces(this.pos.x, this.pos.z);
    let at = nape;
    if (near(nape) < best.napeRadius * R.aim + 0.5 && (behind || best.state === 'downed')) this.afterShot(best.hitNape(g, true), nape, best);
    else if (near(eyes) < best.eyeRadius * R.aim + 0.5 && !behind) {
      at = eyes;
      const r = best.hitEyes(true);
      if (r === 'blind') g.hud.toast(`${best.type.name} kör oldu`);
      else if (r === 'blocked') g.audio.clang();
    } else {
      at = new THREE.Vector3(o.x + d.x * bestT, o.y + d.y * bestT, o.z + d.z * bestT);
      // Gövdeye isabet: can götürür ve sersemletir.
      best.titanHit(R.body, g, false, this.pos, true);
      if (best.alive) best.stun(R.stun);
      g.audio.hit();
    }
    g.particles.burst(at, 16, 10, 0.5, 0xff5a4a, 0.8);
    // Merminin izi.
    for (let i = 1; i <= 8; i++) g.particles.emit(from.x + ((at.x - from.x) * i) / 8, from.y + ((at.y - from.y) * i) / 8, from.z + ((at.z - from.z) * i) / 8, 0, 0, 0, 0.25, 0xfff0c0, 0, 0.5, 0);
    if (this.ammo === 5) g.hud.toast('Beş mermi kaldı');
    return true;
  }

  /** Nişan hattındaki (`range` m içindeki) ilk dev ve hat üzerindeki uzaklığı. */
  private aimGiant(range: number) {
    const g = this.game;
    const o = g.camera.position;
    const d = g.aimDir;
    let best: Giant | null = null;
    let bestT = Infinity;
    for (const gi of g.giants) {
      if (!gi.alive || gi.ally) continue;
      tmp.set(gi.pos.x, gi.pos.y + gi.h * 0.5, gi.pos.z).sub(o);
      const t = tmp.dot(d);
      if (t < 2 || t > range + 30) continue;
      // Gövde eksenine (dikey) en yakın geçiş: yatay sapma.
      const px = o.x + d.x * t - gi.pos.x;
      const pz = o.z + d.z * t - gi.pos.z;
      const py = o.y + d.y * t - gi.pos.y;
      if (Math.hypot(px, pz) > gi.radius * 1.5 + 1.2 || py < -2 || py > gi.h * 1.1) continue;
      if (t < bestT) {
        bestT = t;
        best = gi;
      }
    }
    if (!best || Math.hypot(best.pos.x - this.pos.x, best.pos.z - this.pos.z) > range) return null;
    return { gi: best, t: bestT };
  }

  // ---------------------------------------------------------------- teknikler
  /** Tekniklerin bekleme süreleri, gizlilik süresi, atılım ve sırt kancası durumu. */
  techCd: Partial<Record<TechId, number>> = {};
  stealthT = 0;
  private lungeT = 0;
  private readonly lungeDir = new THREE.Vector3();
  private readonly lungeHit = new Set<Giant>();
  private stickyHook = false;

  /** Y: seçili tekniği kullanır; gazı, kılıcı ve beklemesi yetmiyorsa nedenini söyler. */
  private useTech() {
    const g = this.game;
    // Talimde öğretilen teknik ödünç verilir: bedeli ve beklemesi yoktur.
    const lesson = g.save.mode === 'story' ? g.story.lesson : null;
    const id = lesson ?? g.save.tech;
    if (!id) {
      g.hud.toast('Hiç tekniğin yok — U ile Özellikler sayfasından al');
      return;
    }
    const d = TECHS[id];
    const why = lesson ? null : techBlock(id, { gas: this.gas, blades: this.edges, cd: this.techCd[id] ?? 0 });
    if (why === 'cd') return;
    if (why) {
      g.hud.toast(why === 'gas' ? `${d.name} için ${d.gas} gaz gerekli` : `${d.name} için ${d.blade} keskin kılıç gerekli`);
      return;
    }
    if (this.mode === 'mounted') this.dismount(true);
    if (!this.runTech(id)) {
      if (lesson) g.hud.toast(`${d.name}: bir maketin yakınına git ve ona bak`);
      return;
    }
    if (lesson) g.story.emit({ type: 'tech', id });
    else {
      this.gas = Math.max(0, this.gas - d.gas);
      if (d.blade > 0) this.useBlade(d.blade);
      this.techCd[id] = d.cd;
    }
    g.hud.callout(d.name.toLocaleUpperCase('tr'));
  }

  /** Tekniği uygular; hedef bulunamadıysa false döner (bedel alınmaz). */
  private runTech(id: TechId): boolean {
    const g = this.game;
    const K = TECH_CFG;
    const d = g.aimDir;
    const me = new THREE.Vector3(this.pos.x, this.pos.y + 1, this.pos.z);
    const pt = new THREE.Vector3();
    if (id === 'kesis') {
      this.lungeDir.copy(d).normalize();
      this.lungeT = K.lunge.time;
      this.lungeHit.clear();
      this.vel.copy(this.lungeDir).multiplyScalar(K.lunge.speed);
      this.onGround = false;
      this.invuln = Math.max(this.invuln, K.lunge.time + 0.15);
      this.faceYaw = Math.atan2(d.x, d.z);
      this.reveal();
      g.audio.swing();
      g.audio.slash(0.5);
      g.slashes.spawn(me, this.lungeDir, 5, 0xfff0c0, 0, 0.45);
      return true;
    }
    if (id === 'sirt') {
      // Nişandaki dev, yoksa en yakındaki: kanca sırtına (ensenin biraz altına) saplanır.
      let gi = g.aim?.giant ?? this.aimGiant(K.hookRange)?.gi ?? null;
      if (!gi) {
        let bd: number = K.hookRange;
        for (const o of g.giants) {
          const dd = Math.hypot(o.pos.x - this.pos.x, o.pos.z - this.pos.z);
          if (o.alive && !o.ally && dd < bd) {
            bd = dd;
            gi = o;
          }
        }
      }
      if (!gi || !gi.alive) {
        g.hud.toast('Kanca atacak dev yok');
        return false;
      }
      if (this.hookBlocked()) return false;
      gi.napeWorld(pt);
      pt.y -= gi.h * 0.1;
      this.grapple.release();
      this.grapple.attach(pt, gi);
      this.twin = false;
      this.stickyHook = true;
      this.moveTarget = null;
      this.onGround = false;
      g.audio.hook();
      g.hud.toast('Kanca devin sırtında — Space ile bırak');
      return true;
    }
    if (id === 'cifte') {
      let best: Giant | null = null;
      let bd = Infinity;
      for (const gi of g.giants) {
        if (!gi.alive || gi.ally) continue;
        const dd = gi.napeWorld(pt).distanceTo(me) - gi.napeRadius;
        if (dd < K.cifteReach && dd < bd) {
          bd = dd;
          best = gi;
        }
      }
      if (!best) {
        g.hud.toast('Yakında ense yok — önce devin ensesine yaklaş');
        return false;
      }
      best.napeWorld(pt);
      this.reveal();
      const res = best.hitNape(g, true, true);
      g.audio.slash(0.7);
      g.particles.burst(pt, 30, 14, 0.8, 0xff5a4a, 1.1);
      g.slashes.spawn(pt, d, 4, 0xffe0c0, 0, 0.4);
      if (res === 'hit') g.hud.toast(`${best.type.name}: çifte kesik — devam et!`);
      return true;
    }
    if (id === 'firlat') {
      this.grapple.release();
      this.vel.y = Math.max(this.vel.y, 0) + K.launch.up;
      this.vel.x += d.x * K.launch.forward;
      this.vel.z += d.z * K.launch.forward;
      this.onGround = false;
      g.audio.hook(0.1);
      for (let i = 0; i < 26; i++) g.particles.emit(this.pos.x, this.pos.y + 0.6, this.pos.z, (Math.random() - 0.5) * 8, -6 - Math.random() * 10, (Math.random() - 0.5) * 8, 0.7, 0xcfe4ee);
      return true;
    }
    if (id === 'sessiz') {
      this.stealthT = K.stealth.dur;
      g.hud.toast(`Sessiz süzülüş: ${K.stealth.dur} sn devler seni ancak dibinde fark eder`);
      return true;
    }
    if (id === 'bicak') {
      const gi = g.aim?.giant ?? this.aimGiant(K.knifeRange)?.gi ?? null;
      if (!gi || !gi.alive || Math.hypot(gi.pos.x - this.pos.x, gi.pos.z - this.pos.z) > K.knifeRange) {
        g.hud.toast('Nişanda dev yok — nişangâhı devin yüzüne getir');
        return false;
      }
      gi.eyesWorld(pt);
      this.reveal();
      this.faceYaw = Math.atan2(pt.x - this.pos.x, pt.z - this.pos.z);
      const r = gi.hitEyes(true);
      g.audio.swing();
      for (let i = 1; i <= 10; i++) g.particles.emit(me.x + ((pt.x - me.x) * i) / 10, me.y + ((pt.y - me.y) * i) / 10, me.z + ((pt.z - me.z) * i) / 10, 0, 0, 0, 0.3, 0xdfe8f0, 0, 0.5, 0);
      g.particles.burst(pt, 18, 10, 0.5, r === 'blocked' ? 0xfff0b0 : 0xff5a4a, 0.8);
      if (r === 'blind') g.hud.toast(`${gi.type.name} kör oldu`);
      else if (r === 'blocked') {
        g.audio.clang();
        g.hud.toast('Zırhlı yüz bıçakları tutmadı');
      }
      return true;
    }
    if (id === 'kasirga') {
      this.spinT = K.storm.time;
      this.reveal();
      g.audio.swing();
      g.audio.slash(0.8);
      g.rings.spawn(this.pos.x, this.pos.y + 1, this.pos.z, K.storm.reach + 3, 0xbfe0ff, 0.5);
      let n = 0;
      for (const gi of g.giants) {
        if (!gi.alive || gi.ally) continue;
        if (Math.hypot(gi.pos.x - this.pos.x, gi.pos.z - this.pos.z) > K.storm.reach + gi.radius || this.pos.y > gi.pos.y + gi.h * 0.6) continue;
        if (gi.hitLeg(true, true) !== 'none') n++;
        g.particles.burst(pt.set(gi.pos.x, gi.pos.y + gi.h * 0.2, gi.pos.z), 16, 10, 0.6, 0xff5a4a, 0.9);
      }
      if (n > 0) g.audio.hit();
      return true;
    }
    // Yedek tüp.
    if (this.gas >= this.maxGas - 0.5) {
      g.hud.toast('Gaz zaten dolu');
      return false;
    }
    this.gas = Math.min(this.maxGas, this.gas + this.maxGas * K.refill);
    g.audio.pickup();
    g.hud.toast('Yedek tüp açıldı');
    return true;
  }

  /** İleri Kesiş sürerken: hız korunur, yoldaki devlerin ensesi ya da bacağı kesilir. */
  private stepLunge(dt: number) {
    if (this.lungeT <= 0) return;
    const g = this.game;
    const K = TECH_CFG.lunge;
    this.lungeT -= dt;
    this.vel.copy(this.lungeDir).multiplyScalar(K.speed);
    const me = tmp.set(this.pos.x, this.pos.y + 1, this.pos.z);
    const pt = new THREE.Vector3();
    for (const gi of g.giants) {
      if (!gi.alive || gi.ally || this.lungeHit.has(gi)) continue;
      if (gi.napeWorld(pt).distanceTo(me) < K.reach + gi.napeRadius) {
        this.lungeHit.add(gi);
        const res = gi.hitNape(g, true);
        g.particles.burst(pt, 22, 12, 0.7, res === 'blocked' ? 0xfff0b0 : 0xff5a4a, 1);
        if (res === 'blocked') g.audio.clang();
        else g.audio.hit();
      } else if (Math.hypot(gi.pos.x - this.pos.x, gi.pos.z - this.pos.z) < gi.radius + K.reach && this.pos.y < gi.pos.y + gi.h * 0.5) {
        this.lungeHit.add(gi);
        if (gi.hitLeg(true) !== 'none') g.audio.hit();
        g.particles.burst(pt.set(gi.pos.x, this.pos.y + 1, gi.pos.z), 14, 10, 0.5, 0xff5a4a, 0.8);
      }
    }
    if (this.lungeT <= 0) this.vel.multiplyScalar(0.4);
  }

  private afterShot(res: NapeResult, at: THREE.Vector3, gi: Giant) {
    const g = this.game;
    if (res === 'blocked') {
      g.audio.clang();
      g.particles.burst(at, 16, 14, 0.4, 0xfff0b0, 0.5);
      g.hud.toast('Zırh mermiyi tutmadı — önce bacaklarından düşür');
    } else if (res === 'hit') {
      g.audio.hit();
      g.hud.toast(`${gi.type.name}: enseden vuruldu — devam et!`);
    }
  }

  private afterNape(res: NapeResult, at: THREE.Vector3, gi: Giant) {
    const g = this.game;
    if (res === 'none') return;
    if (res === 'dull') {
      this.dullToast();
      return;
    }
    this.useBlade();
    if (res === 'blocked') {
      g.audio.clang();
      g.particles.burst(at, 16, 14, 0.4, 0xfff0b0, 0.5);
      if (this.blockedToastT <= 0) {
        this.blockedToastT = 4;
        g.hud.toast('Zırh! Önce bacaklarından düşür');
      }
      return;
    }
    g.particles.burst(at, 22, 12, 0.7, 0xff5a4a, 1);
    if (res === 'hit') {
      // Yalnızca bölüm sonu devi birden fazla kesik ister.
      g.audio.hit();
      g.hud.toast(`${gi.type.name}: derin kesik — devam et!`);
    }
  }

  /** Bütün kılıçlarda kalan kesik, sağlam kılıç sayısı ve takımı tamamlamak için gereken kılıç. */
  get edges() {
    return swordEdges({ edge: this.blades, spare: this.spares }, this.maxBlades);
  }
  get swords() {
    return swordsLeft({ edge: this.blades, spare: this.spares });
  }
  get swordsNeeded() {
    return CFG.blade.count - this.spares - (this.blades >= this.maxBlades ? 1 : 0);
  }

  /** Takımı baştan doldurur (yeniden doğma, karakter değişimi, satıcı). */
  fillSwords() {
    this.blades = this.maxBlades;
    this.spares = CFG.blade.count - 1;
    this.drawT = 0;
    this.showWeapon();
  }

  /** `n` yeni kılıç: önce eldeki aşınmış ya da kırık kılıç değişir, kalanlar bele girer. */
  giveSwords(n: number) {
    let left = n;
    if (left > 0 && this.blades < this.maxBlades) {
      this.blades = this.maxBlades;
      left--;
    }
    this.spares = Math.min(CFG.blade.count - 1, this.spares + left);
    this.drawT = CFG.blade.draw;
    this.showWeapon();
  }

  /** Kesik harcar; kılıç kırılırsa parçaları savrulur ve yedek varsa belden yenisi çekilir. */
  private useBlade(n = 1) {
    const s = { edge: this.blades, spare: this.spares };
    const broke = wearSwords(s, this.maxBlades, n);
    this.blades = s.edge;
    this.spares = s.spare;
    if (broke === 0) return;
    const g = this.game;
    for (const hand of [this.body.handL, this.body.handR]) {
      hand.getWorldPosition(tmp);
      g.particles.burst(tmp, 16, 9, 0.8, 0xe6ecf2, 0.5, -16, 0.24, 0);
      g.particles.burst(tmp, 8, 6, 0.3, 0xfff0b0, 0.3, 0, 0.3);
    }
    g.audio.clang();
    g.shakeCam(0.2);
    g.hud.callout('KILIÇ KIRILDI');
    if (this.blades > 0) {
      this.drawT = CFG.blade.draw;
      g.hud.toast(this.spares > 0 ? `Belinden yeni kılıç çektin — ${this.spares} yedek kaldı` : 'Son kılıcını çektin — demirciden ya da kılıç kutusundan yenile');
    } else g.hud.toast('Son kılıcın da kırıldı — demirciden ya da açık kılıç kutusundan al (haritada kılıç işareti)');
    this.showWeapon();
  }

  /** Envanterde seçili bıçağı nişana fırlatır; elde bıçak yoksa söyler. */
  throwKnife() {
    const g = this.game;
    const K = CFG.knife;
    const inv = g.save.inv;
    if (this.dead || this.mode === 'titan' || this.grabbedBy || this.knifeCd > 0) return;
    if (inv.knives <= 0) {
      g.hud.toast('Bıçağın kalmadı — demirciden, kılıç kutusundan ya da Nuran’dan al');
      this.knifeCd = 0.6;
      return;
    }
    inv.knives -= 1;
    this.knifeCd = K.cd;
    this.reveal();
    const o = g.camera.position;
    const d = g.aimDir;
    this.faceYaw = Math.atan2(d.x, d.z);
    const from = new THREE.Vector3(this.pos.x + d.x, this.pos.y + 1.5, this.pos.z + d.z);
    const gi = this.aimGiant(K.range)?.gi ?? null;
    let spot: 'eye' | 'body' = 'body';
    if (gi && gi.faces(this.pos.x, this.pos.z)) {
      gi.eyesWorld(eye);
      const t = Math.max(0, tmp.copy(eye).sub(o).dot(d));
      if (tmp.copy(o).addScaledVector(d, t).distanceTo(eye) < gi.eyeRadius * K.aim + 0.8) spot = 'eye';
    }
    const dir = gi ? (spot === 'eye' ? eye.clone().sub(from) : gi.chestWorld(tmp, from).clone().sub(from)) : d.clone();
    g.knives.throw(from, dir, gi, spot);
    this.swingT = 0;
    this.swingHit.clear();
    this.throwing = true;
    g.audio.swing();
  }
  /** Süren savruş bıçak atışıdır: kılıç kesmez. */
  private throwing = false;

  // ---------------------------------------------------------------- fizik
  step(dt: number) {
    const g = this.game;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.ridingT > 0) this.ridingT -= dt;
    if (this.rifleCd > 0) this.rifleCd -= dt;
    if (this.knifeCd > 0) this.knifeCd -= dt;
    if (this.drawT > 0) {
      this.drawT -= dt;
      if (this.drawT <= CFG.blade.draw * 0.5) this.showWeapon();
    }
    if (this.stealthT > 0) this.stealthT -= dt;
    if (this.rollT > 0) {
      this.rollT -= dt;
      // Takla sürerken hız düşmez.
      const sp = Math.hypot(this.vel.x, this.vel.z);
      if (this.onGround && sp < CFG.roll.keep) {
        this.vel.x = Math.sin(this.rollYaw) * CFG.roll.keep;
        this.vel.z = Math.cos(this.rollYaw) * CFG.roll.keep;
      }
    }
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    if (this.footOffT > 0) {
      this.footOffT -= dt;
      if (this.footOffT <= 0) this.game.hud.toast('Ayağın yeniden çıktı');
    }
    this.blindT = Math.max(0, this.blindT - dt);
    for (const k in this.techCd) {
      const id = k as TechId;
      if ((this.techCd[id] ?? 0) > 0) this.techCd[id] = Math.max(0, (this.techCd[id] ?? 0) - dt);
    }
    if (this.revealT > 0) this.revealT -= dt;
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.abilityCd > 0) this.abilityCd -= dt;
    if (this.hookOff > 0) this.hookOff -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.girdapCd > 0) this.girdapCd -= dt;
    if (this.heavyT > 0) this.heavyT -= dt;
    if (this.blockedToastT > 0) this.blockedToastT -= dt;
    if (this.gasToastT > 0) this.gasToastT -= dt;
    if (this.dead) {
      this.deadT += dt;
      this.vel.y -= P.gravity * dt;
      this.pos.addScaledVector(this.vel, dt);
      const gy = g.world.heightAt(this.pos.x, this.pos.z);
      if (this.pos.y < gy) {
        this.pos.y = gy;
        this.vel.set(0, 0, 0);
      }
      if (this.deadT > 2.8) this.respawn();
      return;
    }
    if (this.burstCd > 0) this.burstCd -= dt;
    if (this.gestureT >= 0) this.stepGesture(dt);
    if (g.cannons.manned !== null) {
      g.cannons.seat(this);
      return;
    }
    if (this.grabbedBy) {
      // Devin elinde: konum eli izler, fizik durur, kurtulma barı zamanla geriler.
      const by = this.grabbedBy;
      if (by.gone || !by.alive) {
        this.releaseGrab(by);
      } else {
        this.escape = Math.max(0, this.escape - CFG.grab.decay * dt);
        by.handWorld(tmp);
        this.pos.set(tmp.x, tmp.y - 0.9, tmp.z);
        this.vel.set(0, 0, 0);
        this.faceYaw = by.yaw + Math.PI;
        if (this.swingT >= 0) {
          this.swingT += dt;
          if (this.swingT >= CFG.sword.duration) this.swingT = -1;
        }
        return;
      }
    }
    this.wishDir(wish);
    if (g.cocoon.active) {
      // Kozanın içinde kıpırdanamaz; havadaysa olduğu yere düşer.
      wish.set(0, 0, 0);
      this.vel.x = 0;
      this.vel.z = 0;
    }
    const shift = g.input.down('ShiftLeft') || g.input.down('ShiftRight') || g.input.stickSprint;
    // Fareyle uzak bir hedefe gidiliyorsa kendiliğinden koşar.
    const mt = this.moveTarget;
    const far = mt !== null && Math.hypot(mt.x - this.pos.x, mt.z - this.pos.z) > (this.mode === 'foot' ? 14 : 28);
    const sprint = shift || far;

    if (this.mode === 'titan') {
      this.stepTitan(dt, sprint);
      return;
    }

    // Şehirde ikmal
    if (this.inTown) {
      this.hp = Math.min(this.maxHp, this.hp + 12 * dt);
      this.ammo = CFG.rifle.ammo;
    }

    if (this.mode === 'mounted') {
      const h = g.horse;
      h.drive(wish, sprint, dt, g);
      this.pos.set(h.pos.x, h.pos.y + 1.0, h.pos.z);
      this.vel.copy(h.vel);
      this.faceYaw = h.yaw;
      this.stepSwing(dt);
      return;
    }

    const hooked = this.grapple.active;
    const grounded = this.onGround && !hooked;
    if (grounded) {
      const sp = (sprint ? P.sprint : P.walk) * this.speedMul * g.blood.moveMul * this.nimble * (this.scarfOn ? CFG.perk.scarfSpeed : 1);
      const cur = Math.hypot(this.vel.x, this.vel.z);
      const rate = (cur > sp + 2 ? P.friction : P.accelGround) * dt;
      const ddx = wish.x * sp - this.vel.x;
      const ddz = wish.z * sp - this.vel.z;
      const dl = Math.hypot(ddx, ddz);
      if (dl <= rate) {
        this.vel.x = wish.x * sp;
        this.vel.z = wish.z * sp;
      } else {
        this.vel.x += (ddx / dl) * rate;
        this.vel.z += (ddz / dl) * rate;
      }
    } else {
      this.vel.y -= P.gravity * (hooked ? 0.55 : 1) * dt;
      if (wish.lengthSq() > 0) {
        const proj = this.vel.x * wish.x + this.vel.z * wish.z;
        if (proj < P.maxAirWish) {
          const add = Math.min(P.airAccel * dt, P.maxAirWish - proj);
          this.vel.x += wish.x * add;
          this.vel.z += wish.z * add;
        }
      }
      if (shift && this.gas > 0) {
        // İtiş imlecin gösterdiği yöne, hafif yukarı doğru.
        look.copy(g.aimDir);
        look.y = Math.max(look.y, 0) + 0.35;
        look.normalize();
        this.vel.addScaledVector(look, CFG.grapple.boostAccel * g.blood.boostMul * this.nimble * dt);
        this.gas = Math.max(0, this.gas - CFG.grapple.boostGasPerSec * this.gasUse * dt);
        this.puffT -= dt;
        if (this.puffT <= 0) {
          this.puffT = 0.03;
          g.particles.emit(this.pos.x, this.pos.y + 0.9, this.pos.z, -look.x * 8, -look.y * 8, -look.z * 8, 0.5, 0xcfe4ee);
        }
      }
      this.vel.multiplyScalar(1 - Math.min(1, 0.12 * dt));
    }
    const both = this.grapple.active && this.grapple2.active;
    this.grapple.apply(dt, this, both ? CFG.grapple.twinPull : 1);
    this.grapple2.apply(dt, this, both ? CFG.grapple.twinPull : 1);
    // Çift kanca: iki halat da gerginken avcıyı baktığı yöne doğru fırlatır.
    if (both && this.twin) {
      look.copy(g.aimDir);
      look.y = Math.max(look.y, 0) + 0.12;
      look.normalize();
      this.vel.addScaledVector(look, CFG.grapple.twinBoost * dt);
    }
    this.stepLunge(dt);
    const sp2 = this.vel.length();
    const vmax = this.lungeT > 0 ? TECH_CFG.lunge.speed : CFG.grapple.maxSpeed * g.blood.maxMul * this.nimble * (both && this.twin ? CFG.grapple.twinSpeed : 1);
    if (sp2 > vmax) this.vel.multiplyScalar(vmax / sp2);

    const px = this.pos.x;
    const pz = this.pos.z;
    this.pos.addScaledVector(this.vel, dt);
    if (g.world.resolve(this.pos, P.radius, COLLIDE)) {
      this.vel.x = (this.pos.x - px) / dt;
      this.vel.z = (this.pos.z - pz) / dt;
    }
    const gy = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (!this.onGround) this.airT += dt;
    if (this.pos.y <= gy) {
      // Havadan hızla inen avcı takla atarak yere iner: hızını korur.
      if (!this.onGround && this.airT > CFG.roll.minAir && this.vel.y < -CFG.roll.minFall && this.mode === 'foot' && !this.grapple.active) this.startRoll();
      this.airT = 0;
      this.pos.y = gy;
      if (this.vel.y < 0) this.vel.y = 0;
      this.onGround = true;
    } else if (this.onGround && !hooked && this.vel.y <= 0 && this.pos.y - gy < 0.7) {
      this.pos.y = gy;
    } else {
      this.onGround = false;
    }
    this.stepSwing(dt);
  }

  private stepSwing(dt: number) {
    if (this.swingT >= 0) {
      this.swingT += dt;
      if (!this.throwing && this.swingT >= CFG.sword.activeFrom && this.swingT <= CFG.sword.activeTo) this.bladeCheck(this.swingReach, this.swingBonus >= 3);
      if (this.swingT >= CFG.sword.duration) this.swingT = -1;
    }
    if (this.spinT > 0) {
      this.spinT -= dt;
      this.bladeCheck(this.has('girdap') ? CFG.skills.girdapReach : 2.6, false);
    }
  }

  private stepTitan(dt: number, sprint: boolean) {
    const g = this.game;
    const T = this.titan.def;
    if (this.titan.emerging) {
      this.vel.set(0, 0, 0);
      this.titanResting = true;
      this.titan.update(dt, this);
      return;
    }
    if (this.titan.leap) {
      // Nişanlı atlayış: yol belli, hareket girdisi yok.
      this.titanResting = false;
      this.titan.stepLeap(dt, this);
      this.titan.update(dt, this);
      if (g.meter.tick(dt, T.drain * CFG.titan.drainMult * this.char.drain, true)) this.revert();
      return;
    }
    const fl = T.flight;
    const guard = this.titan.guarding;
    const lame = this.footOffT > 0;
    const sp = (guard ? T.speed * CFG.guard.slow : sprint && !lame ? T.sprint : T.speed) * this.titan.moveMul * (lame ? CFG.maim.slow : 1);
    const rate = (this.onGround ? 46 : fl ? 30 : 10) * dt;
    const ddx = wish.x * sp - this.vel.x;
    const ddz = wish.z * sp - this.vel.z;
    const dl = Math.hypot(ddx, ddz);
    if (this.titan.wall) {
      // Sur kırma sahnesi: sura yanaşır, sonra kıpırdamaz.
      const wv = this.titan.wallVel(tmp);
      this.vel.x = wv.x;
      this.vel.z = wv.z;
    } else if (this.titan.rushT > 0) {
      // Atılım: yön kilitli, ileri savrulur.
      this.vel.x = Math.sin(this.faceYaw) * this.titan.rushSpeed;
      this.vel.z = Math.cos(this.faceYaw) * this.titan.rushSpeed;
    } else if (dl <= rate) {
      this.vel.x = wish.x * sp;
      this.vel.z = wish.z * sp;
    } else {
      this.vel.x += (ddx / dl) * rate;
      this.vel.z += (ddz / dl) * rate;
    }
    if (!this.onGround) this.vel.y -= T.gravity * dt;
    this.titan.flapping = false;
    if (fl && !this.onGround && this.footOffT <= 0) {
      // Kanat: Space basılıyken çırpıp yükselir, bırakınca süzülür; G kanatları kapatıp dalar.
      const up = this.pos.y - g.world.heightAt(this.pos.x, this.pos.z);
      if (g.input.down('Space') && up < fl.ceil && g.meter.spend(fl.drain * dt)) {
        this.titan.flapping = true;
        this.vel.y = Math.min(fl.up, this.vel.y + (T.gravity + 55) * dt);
      } else if (g.input.down('KeyG')) this.titan.jumped = true;
      else {
        this.vel.y = Math.max(this.vel.y, -fl.glide);
        this.titan.jumped = false;
      }
    }
    const px = this.pos.x;
    const pz = this.pos.z;
    this.pos.addScaledVector(this.vel, dt);
    // Çok büyük formlar ağaçları ezip geçer.
    // Sura karşı omuzlar ve kollarla birlikte gövde genişliği kadar itilir (kapıdan eğilerek geçer).
    const bodyW = Math.max(T.radius, T.height * 0.24);
    // Sur üstünde yürüyen dev korkulukların arasında, yürüme yolunda tutulur.
    const onTop = this.pos.y >= CFG.world.wallH - 0.6;
    const walled = wallPush(this.pos, onTop ? 0 : bodyW, this.pos.y);
    // Zırhlı Dev formunun hücumu halka surda gedik açar; gövde gedikten geçip koşusunu sürdürür.
    if (walled && T.id === 'koc' && this.titan.rushT > 0 && this.pos.y < CFG.world.wallH - 2) g.breaker.playerRam(this.pos.x, this.pos.z, bodyW + 2);
    if (g.world.resolve(this.pos, T.radius, T.height >= 20 ? BIG_COLLIDE : COLLIDE) || walled) {
      this.vel.x = (this.pos.x - px) / dt;
      this.vel.z = (this.pos.z - pz) / dt;
    }
    // Canavar Dev sura tırmanır: sura dayanmışken Space basılı tutulursa pençeleriyle yukarı çıkar, tepesine geçer.
    this.titan.climbing = !onTop && walled && T.id === 'coban' && g.input.down('Space');
    if (this.titan.climbing) {
      // Yerden kesilir: bu karede de yükselir ki zemin onu geri çekmesin.
      this.pos.y += CFG.climb.speed * dt;
      this.vel.y = CFG.climb.speed;
      this.onGround = false;
      this.titan.jumped = false;
      if (this.climbHintT <= 0) g.hud.callout('TIRMANIYOR');
      this.climbHintT = 1.5;
      // Tepeye varınca bir kez surun üstüne, yürüme yolunun ortasına çıkar.
      if (this.pos.y >= CFG.world.wallH - 0.7 && wallCentre(this.pos, bodyW + 1)) {
        this.pos.y = CFG.world.wallH;
        this.vel.set(0, 0, 0);
        this.onGround = true;
        this.titan.climbing = false;
        g.hud.callout('SURUN ÜSTÜNDE');
      }
    } else if (this.climbHintT > 0) this.climbHintT -= dt;
    const gy = g.world.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.pos.y <= gy) {
      if (!this.onGround && this.titan.jumped && this.vel.y < -10) this.titan.slam(this);
      this.pos.y = gy;
      this.vel.y = 0;
      this.onGround = true;
      this.titan.jumped = false;
    } else if (this.onGround && this.vel.y <= 0 && this.pos.y - gy < 1.5) {
      this.pos.y = gy;
    } else {
      this.onGround = false;
    }
    this.titan.update(dt, this);
    // Bar yalnızca hareket ederken yanar: yerinde duran dev dinlenir.
    this.titanResting = this.onGround && this.titan.rushT <= 0 && Math.hypot(this.vel.x, this.vel.z) < 0.5;
    if (g.meter.tick(dt, T.drain * CFG.titan.drainMult * this.char.drain * (1 - 0.1 * g.save.upgrades.titan) * this.titan.drainMul, !this.titanResting)) this.revert();
  }

  // ---------------------------------------------------------------- görsel
  /** Kapşon giyilip çıkarılınca modeli günceller. */
  private syncHood() {
    const inv = this.game.save.inv;
    this.glassesMesh.visible = inv.wearGlasses;
    this.scarfMesh.visible = inv.wearScarf;
    this.armSpears.forEach((sp, i) => (sp.visible = this.spears > i));
    const on = inv.wear;
    if (on === this.hoodShown) return;
    this.hoodShown = on;
    this.hood.visible = on;
    this.body.hair.visible = !on;
    for (const c of this.cloakColors) c.mat.color.copy(on ? c.hood : c.base);
  }

  /** Halat çekerken kalçadaki iki memeden geriye ince gaz püskürür. */
  private jets(dt: number) {
    if (!this.grapple.active || this.mode !== 'foot' || this.onGround) return;
    const speed = this.vel.length();
    this.jetT -= dt;
    if (this.jetT > 0 || speed < 6) return;
    this.jetT = 0.03;
    const c = Math.cos(this.faceYaw);
    const s = Math.sin(this.faceYaw);
    for (const k of [-1, 1]) {
      const back = -7 / speed;
      this.game.smoke.emit(
        this.pos.x - c * 0.24 * k - s * 0.3, this.pos.y + 0.92, this.pos.z + s * 0.24 * k - c * 0.3,
        this.vel.x * (0.55 + back * 0.4), this.vel.y * (0.55 + back * 0.4) - 1.2, this.vel.z * (0.55 + back * 0.4),
        0.34, 0xe8eef2, 0.1, 0.12, 2.4, KIND.mist,
      );
    }
  }
  private jetT = 0;

  /** Kılıç savruluyor mu. */
  get swinging() {
    return this.swingT >= 0;
  }

  animate(dt: number) {
    const g = this.game;
    this.syncHood();
    this.titan.tickHusk(dt);
    this.grapple.updateLine(g, this.twin ? -1 : 1, dt);
    this.grapple2.updateLine(g, 1, dt);
    this.jets(dt);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    const moving = hs > 0.5;

    if (this.mode === 'titan') {
      // Gardda gövde nişan yönüne döner (darbeyi karşılamak için); yoksa gidilen yöne.
      if (this.titan.guarding && this.titan.punchT < 0) this.faceYaw = turnToward(this.faceYaw, g.aimYaw(), 6 * dt);
      else if (!this.titan.busy && moving) this.faceYaw = turnToward(this.faceYaw, Math.atan2(this.vel.x, this.vel.z), 7 * dt);
      this.titan.animate(dt, this, moving);
      this.cape.mesh.visible = false;
      this.cape.reset();
      return;
    }

    const b = this.body;
    b.root.visible = !this.eaten && !(this.invuln > 0 && !this.dead && Math.floor(this.invuln * 14) % 2 === 0);
    const now = performance.now() * 0.001;
    let aL = 0;
    let aR = 0;
    let lL = 0;
    let lR = 0;
    let tilt = 0; // öne eğilme
    let twist = 0; // gövdenin kendi ekseninde dönmesi
    let bank = 0; // yana yatma
    let spread = 0;
    let outL = 0; // kolların yana açılması
    let outR = 0;
    let bob = 0;
    let headYaw = 0;
    let headPitch = 0;
    let elbowL: number | undefined;
    let elbowR: number | undefined;
    let kneeL: number | undefined;
    let kneeR: number | undefined;
    let gait: GaitPose | null = null;
    const air = !this.onGround || this.grapple.active;

    // İniş: yere sert basınca dizler bir an çöker.
    if (this.onGround && !this.wasGround) this.landT = Math.min(0.32, Math.abs(this.lastVy) / 45);
    this.wasGround = this.onGround;
    if (!this.onGround) this.lastVy = this.vel.y;
    if (this.landT > 0) this.landT -= dt;

    if (this.mode === 'mounted') {
      b.root.position.set(this.pos.x, g.horse.pos.y + 1.0, this.pos.z);
      lL = lR = -1.3;
      spread = 0.45;
      aL = aR = -0.7;
      tilt = Math.min(0.3, hs / 90);
      kneeL = kneeR = 1.25;
      // Atın adımıyla eyerde hafifçe yaylanır.
      if (hs > 2) {
        bob = Math.abs(Math.sin(now * 11)) * 0.05;
        twist = Math.sin(now * 5.5) * 0.05;
      }
    } else {
      b.root.position.copy(this.pos);
      if (this.grabbedBy) this.phase += dt * 16;
      else if (this.spinT > 0) this.faceYaw += 22 * dt;
      else if (this.swingT >= 0) this.faceYaw = turnToward(this.faceYaw, g.aimYaw(), 18 * dt);
      else if (moving) this.faceYaw = turnToward(this.faceYaw, Math.atan2(this.vel.x, this.vel.z), 14 * dt);
      if (this.grabbedBy) {
        // Devin elinde çırpınma
        b.root.position.x += Math.sin(this.phase * 2.1) * 0.06;
        lL = Math.sin(this.phase) * 0.7;
        lR = -lL;
        aL = aR = -0.4;
        twist = Math.sin(this.phase * 1.3) * 0.35;
      } else if (!air) {
        this.phase += (hs * dt * Math.PI * 2) / strideLength(hs, 1.8);
        if (moving) {
          // Yürüyüş ve koşu: eklemler gerçek adım eğrilerini izler, adım boyu hıza uyar; dönüşte gövde içe yatar.
          gait = gaitPose(this.phase, runAmount(hs, 1.8), Math.min(1, hs / 1.4));
          lL = gait.legL;
          lR = gait.legR;
          aL = gait.armL;
          aR = gait.armR;
          elbowL = gait.elbowL;
          elbowR = gait.elbowR;
          outL = outR = 0.1;
          tilt = gait.lean;
          const rate = dt > 0 ? angDiff(this.faceYaw, this.prevFace) / dt : 0;
          bank = clamp(-rate * hs * 0.006, -0.16, 0.16);
        } else {
          // Dururken: nefes alır, ağırlığını bir bacaktan öbürüne aktarır; yük taşımayan diz gevşer.
          const br = Math.sin(now * 1.7);
          const w = clamp(Math.sin(now * 0.42) * 1.7, -1, 1);
          aL = 0.06 + br * 0.03;
          aR = 0.02 - br * 0.02;
          outL = outR = 0.09 + br * 0.015;
          bank = w * 0.022;
          twist = noise1(now * 0.35) * 0.06;
          tilt = 0.03 + br * 0.014;
          bob = br * 0.004 - 0.006;
          lL = 0.05;
          lR = -0.09;
          kneeL = 0.05 + Math.max(0, w) * 0.2;
          kneeR = 0.12 + Math.max(0, -w) * 0.2;
          elbowL = -0.32;
          elbowR = -0.38;
        }
      } else {
        // Havada: gövde hıza yatar, dönüşlerde yana yatar, bacaklar geride süzülür.
        tilt = Math.min(1.1, this.vel.length() / 36);
        const lat = -this.vel.x * Math.cos(this.faceYaw) + this.vel.z * Math.sin(this.faceYaw);
        bank = clamp(lat * 0.05, -0.6, 0.6);
        lL = 0.55 + Math.sin(now * 5) * 0.08;
        lR = 0.15 + Math.cos(now * 4.3) * 0.08;
        kneeL = 0.9;
        kneeR = 0.45;
        if (this.grapple.active) {
          // Teller belden çeker: gövde hıza uzanır, kılıçlı kollar geride süzülür; yükselirken bacaklar gerilir, düşerken toplanır.
          const up = clamp(this.vel.y / 22, -1, 1);
          const sway = Math.sin(now * 3.1) * 0.07;
          tilt = Math.min(1.2, this.vel.length() / 31);
          aL = 0.95 + sway;
          aR = 0.7 - sway;
          outL = 0.42 + Math.abs(bank) * 0.5;
          outR = 0.5 + Math.abs(bank) * 0.5;
          elbowL = -0.28;
          elbowR = -0.42;
          lL = 0.5 - up * 0.3 + sway;
          lR = 0.12 + up * 0.14 - sway;
          kneeL = 0.95 - up * 0.45;
          kneeR = 0.42 - up * 0.2;
          twist = sway * 1.4 - bank * 0.25;
        } else if (this.vel.y < -6) {
          aL = aR = -1.1;
          outL = outR = 0.9;
          kneeL = kneeR = 0.6;
        } else {
          aL = aR = 0.7;
          outL = outR = 0.35;
        }
      }
    }
    if (this.landT > 0 && !air) {
      const u = this.landT / 0.32;
      gait = null;
      kneeL = kneeR = 0.3 + 1.3 * u;
      lL = lR = -0.55 * u;
      tilt += 0.35 * u;
      bob -= 0.22 * u;
      outL = outR = 0.5 * u;
    }
    // Baş nişan alınan yere bakar; gövde öne yatıkken bile ileriyi görür.
    if (!this.dead && !this.grabbedBy) {
      headYaw = clamp(angDiff(this.staged ? this.staged.gaze : g.aimYaw(), this.faceYaw), -1.1, 1.1);
      headPitch = clamp((this.staged ? 0 : -g.camPitch * 0.5) - tilt * 0.55, -0.9, 0.5);
    }
    if (this.dead) {
      gait = null;
      tilt = -1.5;
      outL = 0.9;
      outR = 0.6;
      bank = 0.15;
      twist = 0;
    }
    if (this.swingT >= 0) {
      // Vuruş: gövde omuzdan döner, kollar düz.
      const t = this.swingT / CFG.sword.duration;
      aL = aR = lerp(-2.7, 0.6, Math.min(1, t * 1.3));
      twist = lerp(-0.65, 0.7, Math.min(1, t * 1.3));
      tilt += 0.15;
      elbowL = elbowR = -0.1;
    } else if (this.spinT > 0) {
      aL = aR = -1.57;
      spread = 1.2;
      elbowL = elbowR = -0.1;
    } else if (this.heavyT > 0) {
      aR = -2.9;
      twist = -0.4;
    } else if (this.drawT > 0) {
      // Yeni kılıç: iki el çapraz bele iner, kabzaları kavrayıp öne çeker.
      const u = 1 - this.drawT / CFG.blade.draw;
      const down = u < 0.5 ? Math.sin(u * Math.PI) : 1 - (u - 0.5) * 2;
      aL = aR = lerp(-0.9, 0.35, down);
      elbowL = elbowR = lerp(-0.4, -1.25, down);
      outL = outR = lerp(0.35, -0.12, down);
      twist = down * 0.12;
    }
    if (this.gestureT >= 0) {
      // Dönüşüm hareketi: el ağza götürülüp ısırılır ya da iki el göğsün önünde buluşup yüzük parmağı keser.
      const hit = this.gestureT >= CFG.gesture.hit;
      gait = null;
      lL = lR = 0;
      twist = 0;
      headYaw = 0;
      if (this.gestureKind === 'bite') {
        // El ağza: kol öne ve yukarı, dirsek kırık, el çenenin önünde.
        aR = -1.75;
        elbowR = -2.5;
        outR = -0.55;
        aL = 0.15;
        headPitch = hit ? -0.25 : 0.12;
        tilt = hit ? -0.05 : 0.04;
      } else {
        aL = -1.35;
        aR = -1.45;
        elbowL = -1.5;
        elbowR = hit ? -0.9 : -1.7;
        outL = -0.35;
        outR = -0.45;
        headPitch = 0.2;
        tilt = 0.05;
      }
    }
    if (this.staged && this.staged.slide > 0.35) {
      // Altından kayış: gövde geriye yatar, bir bacak önde gergin, öbürü altta kırık; arkadaki el yere sürter.
      gait = null;
      tilt = -1.16;
      bob = 0.03;
      lL = -0.16;
      kneeL = 0.08;
      lR = -0.85;
      kneeR = 1.5;
      aL = 1.25;
      outL = 0.5;
      elbowL = -0.15;
      aR = 0.35;
      outR = 0.6;
      elbowR = -0.6;
      headPitch = 0.75;
      bank = 0;
    }
    const k = 1 - Math.exp(-dt * 20);
    const ks = 1 - Math.exp(-dt * (this.staged ? 18 : 9));
    this.bobY = lerp(this.bobY, bob, k);
    b.root.position.y += this.bobY;
    b.root.rotation.y = this.faceYaw;
    // Takla: gövde belinin çevresinde öne doğru tam bir tur döner.
    b.root.rotation.order = 'YXZ';
    if (this.rollT > 0 && this.mode === 'foot') {
      const th = (1 - this.rollT / CFG.roll.time) * Math.PI * 2;
      const C = 0.9;
      b.root.rotation.x = th;
      b.root.position.x -= Math.sin(this.faceYaw) * Math.sin(th) * C;
      b.root.position.z -= Math.cos(this.faceYaw) * Math.sin(th) * C;
      b.root.position.y += 0.55 - Math.cos(th) * C + 0.35;
    } else b.root.rotation.x = 0;
    this.prevFace = this.faceYaw;
    this.gaitW = lerp(this.gaitW, gait ? 1 : 0, 1 - Math.exp(-dt * 9));
    // Hızlı koşuda pozlar geride kalmasın diye eklemler adıma sıkı bağlanır.
    const kg = 1 - Math.exp(-dt * (16 + 70 * this.gaitW));
    const ka = gait ? kg : k;
    if (gait) {
      // Vuruşun gövde dönüşü yürüyüşün üstüne biner: bacaklar koşarken omuzlar savrulur.
      if (twist) gait.chestYaw = twist;
      applyGait(b, gait, kg, { arms: false, bank, lean: tilt - gait.lean });
    } else {
      b.legL.rotation.x = lerp(b.legL.rotation.x, lL, k);
      b.legR.rotation.x = lerp(b.legR.rotation.x, lR, k);
      settleHips(b, k);
      if (this.mode === 'mounted') {
        b.legL.rotation.z = lerp(b.legL.rotation.z, -spread, k);
        b.legR.rotation.z = lerp(b.legR.rotation.z, spread, k);
      }
      setLean(b, tilt, ks);
      setTwist(b, twist, bank, k);
    }
    b.armL.rotation.x = lerp(b.armL.rotation.x, aL, ka);
    b.armR.rotation.x = lerp(b.armR.rotation.x, aR, ka);
    b.armL.rotation.z = lerp(b.armL.rotation.z, this.spinT > 0 ? -spread : -outL, k);
    b.armR.rotation.z = lerp(b.armR.rotation.z, this.spinT > 0 ? spread : outR, k);
    // Baş, gövdenin dönüşünü dengeleyerek hedefe bakar.
    b.head.rotation.y = lerp(b.head.rotation.y, headYaw - b.tilt.rotation.y - b.chest.rotation.y, ks);
    b.head.rotation.x = lerp(b.head.rotation.x, headPitch, ks);
    autoBend(b, ka, { elbowL, elbowR, kneeL: gait ? gait.kneeL : kneeL, kneeR: gait ? gait.kneeR : kneeR, ankleL: gait?.ankleL, ankleR: gait?.ankleR });
    // Kılıç izi: namlular savrulurken ya da avcı dönerek keserken arkasında ince bir ışık perdesi kalır.
    const cutting = !this.dead && !this.throwing && this.weapon === 'blade' && (this.swingT >= 0 || this.spinT > 0 || this.heavyT > 0);
    this.trails[0].update(dt, b.handL, BLADE_FROM, BLADE_TO, cutting);
    this.trails[1].update(dt, b.handR, BLADE_FROM, BLADE_TO, cutting);
    // Pelerin: kumaş ağı kendi hesabını yapar; hafif bir esinti dururken de kıpırdatır.
    const sp = this.vel.length();
    const wind = Math.min(1, sp / 14);
    const wave = now * (6 + wind * 9);
    const kc = 1 - Math.exp(-dt * 7);
    this.cape.mesh.visible = b.root.visible;
    if (b.root.visible) this.cape.update(dt, 1.1, 0.6, g.world.heightAt(this.pos.x, this.pos.z));
    else this.cape.reset();
    // At kuyruğu da aynı rüzgârla savrulur.
    if (b.hairTail) b.hairTail.rotation.x = lerp(b.hairTail.rotation.x, Math.min(1.3, sp / 16) + Math.sin(wave + 0.7) * 0.1 * wind - tilt * 0.3, kc);
  }
}
