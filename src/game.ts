import * as THREE from 'three';
import { CFG } from './data/config';
import { Input } from './core/input';
import { GameAudio } from './core/audio';
import { Blasts } from './core/blasts';
import { Decals } from './core/decals';
import { Particles } from './core/particles';
import { SlashFx } from './core/slashfx';
import { Shockwaves } from './core/shockwave';
import { Lightning } from './core/lightning';
import { PostFx } from './core/post';
import { Spears } from './player/spears';
import { Cannons } from './world/cannons';
import { Boulders } from './enemies/boulders';
import { Cocoon } from './player/cocoon';
import { Npcs } from './world/npcs';
import { Inventory } from './player/inventory';
import { killStyle, type KillStyle } from './systems/contracts';
import { combatIntensity } from './core/audioMath';
import { clearSave, loadSave, storeSave } from './core/save';
import { Camps } from './world/camps';
import { Bloodline } from './player/bloodline';
import { BLOOD, KIND } from './systems/fxRules';
import { Flares } from './player/flares';
import { Crystals } from './world/crystals';
import { Villagers } from './world/villagers';
import { Footprints } from './world/footprints';
import { Remains } from './world/remains';
import { PowerPage } from './ui/powerPage';
import { SkillTree } from './ui/skillTree';
import { RARITY } from './data/rareSkins';
import { TechPage } from './ui/techPage';
import { Cinema } from './world/cinema';
import { IntroDirector } from './world/intro/director';
import { FlightCam } from './player/flight';
import { Gates } from './world/gates';
import { FormWheel } from './ui/formWheel';
import { Hunters } from './world/hunters';
import { dreadShake } from './data/techniques';
import { Trials } from './world/trials';
import { skillPointsFor } from './data/skills';
import { Demolition } from './world/demolish';
import { Timber } from './world/timber';
import { tickWind } from './core/wind';
import { clamp, lerp } from './core/rng';
import { World } from './world/world';
import { crateColor, Crates, type Crate } from './world/crates';
import { Spawner } from './world/spawner';
import { Stations } from './world/stations';
import { Armory } from './world/armory';
import { Knives } from './world/knives';
import { Treasure } from './world/treasure';
import { TITAN_IDS, TITANS, type TitanId } from './data/titans';
import { Grass } from './world/grass';
import { tickWater } from './core/water';
import { LOW_POWER } from './core/device';
import { SUN_DIR } from './core/atmosphere';
import { buildEnvironment } from './world/terrain';
import { spawnable, zoneName } from './world/layout';
import { Player } from './player/player';
import { Horse } from './player/horse';
import type { AimHit } from './player/grapple';
import type { Giant } from './enemies/giant';
import { TitanMeter } from './systems/titanMeter';
import { addXp, buyChar, freeUnlocked, classUnlocked, CLASS_UNLOCK, coinsFor, newSave, ownsChar, selectChar, streakMult, type ClassId, type GameMode, type SaveData } from './systems/progression';
import { CHARACTERS, type CharId } from './data/characters';
import { Story } from './systems/story';
import type { StoryEvent } from './systems/storyRules';
import { buildBeacon } from './world/beacon';
import { QuestLog } from './systems/quests';
import { CLASSES } from './player/classes';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { Minimap } from './ui/minimap';
import { BigMap } from './ui/bigmap';
import { March } from './world/march';
import { blastRadius } from './systems/blast';
import { Raid } from './world/raid';
import { SLOW_MS, tuneQuality, type Quality } from './systems/quality';
import { BrickHouses } from './world/brickHouses';
import { Breaker } from './world/breaker';
import type { RaidId } from './data/raids';
import { TouchControls } from './ui/touch';

const target = new THREE.Vector3();
const look = new THREE.Vector3();

/** Masaüstünde güneş gölgesinin oyuncu çevresinde kapsadığı alanın yarı kenarı (m). */
export const SHADOW_HALF = 200;

export class Game {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(70, 1, 0.5, 10000);
  readonly input: Input;
  readonly audio = new GameAudio();
  readonly meter = new TitanMeter();
  readonly world: World;
  readonly particles: Particles;
  /** Işık saçmayan duman parçacıkları (dev formunun ağzından çıkan duman). */
  readonly smoke: Particles;
  readonly slashes: SlashFx;
  readonly rings: Shockwaves;
  /** Yerde kalan izler: kan, yanık, çatlak. */
  readonly decals: Decals;
  readonly blasts: Blasts;
  readonly spears: Spears;
  readonly cannons: Cannons;
  readonly boulders: Boulders;
  readonly cocoon: Cocoon;
  readonly npcs: Npcs;
  readonly inventory: Inventory;
  /** Patlama sürerken yapılan öldürmeler mızrağa yazılır (kesik izi çizilmez). */
  /** Öldürmeyi patlayan bir silah yaptıysa hangisi (kılıç ve dev formu dışında). */
  killBy: 'spear' | 'cannon' | null = null;
  /** Öldürme serisi ve bitmesine kalan süre. */
  streak = 0;
  streakT = 0;
  readonly player: Player;
  readonly horse: Horse;
  readonly crates: Crates;
  readonly stations: Stations;
  readonly armory: Armory;
  readonly knives: Knives;
  readonly treasure: Treasure;
  /** Yapılardaki doğuş noktaları. */
  readonly camps: Camps;
  /** Köylerde dolaşan köylüler. */
  readonly villagers: Villagers;
  /** Kristal Dev'in kristalleri ve dev yıkıcıların ayak izleri. */
  readonly crystals: Crystals;
  readonly footprints: Footprints;
  readonly remains: Remains;
  /** Beceri ağacı paneli (K) ve işaret fişekleri (J). */
  readonly skillTree: SkillTree;
  readonly powerPage: PowerPage;
  readonly techPage: TechPage;
  readonly cinema: Cinema;
  /** Baskın açılışları: sahne ve A / S / D ile kaçış. */
  readonly intro: IntroDirector;
  /** Kancayla uçuşun kamerası. */
  readonly flight = new FlightCam(this);
  /** Verilirse güneş ışığı bu yönden gelir (tüneldeki meşale ışığı). */
  lampDir: THREE.Vector3 | null = null;
  readonly gates: Gates;
  readonly wheel: FormWheel;
  readonly hunters: Hunters;
  readonly flares: Flares;
  /** Kan soyu: Çelik Soyu uyanışı ve Taç Soyu'nun dost dönüşümcüleri. */
  readonly blood: Bloodline;
  /** Dev tekmesiyle yıkılan evler ve molozları. */
  readonly demolition: Demolition;
  readonly timber: Timber;
  readonly grass: Grass;
  private readonly sun: THREE.DirectionalLight;
  private skyTime = 0;
  readonly spawner = new Spawner();
  readonly quests: QuestLog;
  readonly story: Story;
  readonly hud: Hud;
  readonly menu: Menu;
  readonly minimap: Minimap;
  /** Tam ekran harita (M). */
  readonly bigmap: BigMap;
  /** Baskınlar: köy savunması ve sur kuşatması. */
  readonly raid: Raid;
  readonly bricks: BrickHouses;
  /** Çizim çözünürlüğü: akıcıysa yükselir (daha net), takılırsa düşer. */
  private quality: Quality = { ratio: 1, ceiling: 1 };
  private frameMs = 0;
  private frameN = 0;
  private slowStreak = 0;
  readonly march: March;
  readonly trials: Trials;
  /** Zırhlı Dev: surlara toslayıp gedik açan zırhlı dev. */
  readonly breaker: Breaker;
  /** Haritada konan işaret; dünyada üstünde bir ok durur, ekranda yönü gösterilir. */
  mark: { x: number; z: number } | null = null;
  private readonly markObj: THREE.Group;
  readonly touch: TouchControls;
  readonly giants: Giant[] = [];
  readonly stats = { kills: 0, needlesFound: 0, transforms: 0 };
  readonly debug: boolean;
  save: SaveData;
  camYaw = 0;
  camPitch = -0.1;
  camDist = 6.5;
  /** Engeller hesaba katıldıktan sonraki gerçek kamera mesafesi. */
  camEff = 6.5;
  running = false;
  started = false;
  aim: AimHit | null = null;
  zone = '';
  /** İmlecin ekran konumu (NDC) ve dünyada gösterdiği yer. */
  readonly cursor = new THREE.Vector2();
  readonly aimDir = new THREE.Vector3(0, 0, 1);
  readonly aimPoint = new THREE.Vector3();
  /** Kilitli farede nişangâhın ekranın ortasına göre kayması (−1..1, ekranın yarı boyuna oranla). */
  readonly aimOff = new THREE.Vector2();
  aimOnGround = false;
  private readonly cursorRay = new THREE.Raycaster();
  private readonly marker: THREE.Mesh;
  /** Görev hedefini uzaktan gösteren ışık sütunu. */
  private readonly waypoint: THREE.Mesh;
  private yawPending = 0;
  private pitchPending = 0;
  private lowGasWarned = false;
  /** Son karenin süresi (girdi zamanlamaları için). */
  frameDt = 0;
  private wasLocked = false;
  private lockHintT = -1;
  private last = 0;
  frameNo = 0;
  private slowT = 0;
  private shake = 0;
  private loadoutDirty = false;
  readonly bolt: Lightning;
  /** Masaüstünde parıltı ve renk düzenlemesi (dokunmatik cihazlarda yok: doğrudan çizilir). */
  private readonly post: PostFx | null;
  /** Dönüşüm çakmasında gök ışığı bir an parlar. */
  private readonly hemi: THREE.HemisphereLight;
  get hemiLight() {
    return this.hemi;
  }
  get sunLight() {
    return this.sun;
  }
  private skyFlashT = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.debug = new URLSearchParams(location.search).has('debug');
    // Dokunmatik cihazlar (tablet, telefon) çoğunlukla daha zayıf: çözünürlük ve gölge haritası küçülür.
    const lowPower = LOW_POWER;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    // Masaüstünde ekranın tam çözünürlüğüne (2 kata) kadar çıkılır; kare süresi uzarsa kendiliğinden düşer.
    const dpr = window.devicePixelRatio || 1;
    this.quality = { ratio: Math.min(dpr, lowPower ? 1.25 : 1.5), ceiling: Math.max(1, Math.min(dpr, lowPower ? 1.25 : 2)) };
    this.renderer.setPixelRatio(this.quality.ratio);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const fogColor = new THREE.Color(0xbfd0de);
    this.scene.background = fogColor;
    this.scene.fog = new THREE.Fog(fogColor, 90, 3400);
    this.hemi = new THREE.HemisphereLight(0xc3d8f2, 0x7d7050, 1.3);
    this.scene.add(this.hemi);
    this.scene.environment = buildEnvironment(this.renderer);
    this.post = lowPower || new URLSearchParams(location.search).has('nopost') ? null : new PostFx(this.renderer, this.scene, this.camera);
    // Güneş: gölge haritası oyuncuyu izleyen alanı kapsar. Masaüstünde 400 m (uzaktaki devler ve ağaçlar da gölge düşürür),
    // zayıf cihazlarda 220 m; harita alanla birlikte büyür ki gölgenin keskinliği aynı kalsın.
    this.sun = new THREE.DirectionalLight(0xffe3b8, 3.1);
    this.sun.castShadow = true;
    const shadowSize = lowPower ? 1024 : 4096;
    const shadowHalf = lowPower ? 110 : SHADOW_HALF;
    this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -shadowHalf;
    sc.right = sc.top = shadowHalf;
    sc.near = 20;
    sc.far = 700;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.5;
    this.scene.add(this.sun, this.sun.target);

    this.input = new Input(canvas);
    this.save = loadSave();
    this.world = new World(this.scene, fogColor);
    this.particles = new Particles(this.scene);
    this.smoke = new Particles(this.scene, 900, true);
    this.slashes = new SlashFx(this.scene, 16);
    this.rings = new Shockwaves(this.scene);
    const ground = (x: number, z: number) => this.world.heightAt(x, z);
    this.decals = new Decals(this.scene, ground, lowPower ? 90 : 220);
    this.blasts = new Blasts(this.scene, this.particles, this.smoke, this.decals, ground, lowPower);
    this.particles.ground = ground;
    this.smoke.ground = ground;
    this.particles.onSplat = (x, _y, z, size) => {
      // Her damla değil, irileri iz bırakır.
      if (size > 0.24 && Math.random() < 0.3) this.decals.add('blood', x, z, 0.4 + size * 3 + Math.random() * 0.6, BLOOD.min + Math.random() * (BLOOD.max - BLOOD.min));
    };
    // Kan yerde tüter: ince buhar yükselir, leke kurudukça ağarır ve seyrelir.
    this.decals.onSteam = (x, y, z, size, left) => {
      const r = size * 0.22;
      this.smoke.emit(x + (Math.random() - 0.5) * r, y + 0.15, z + (Math.random() - 0.5) * r, (Math.random() - 0.5) * 0.4, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.4, 1.3 + Math.random() * 0.7, left > 0.75 ? 0xecd6ce : 0xf2efea, 1.4, size * (0.34 + left * 0.12), 1.8, KIND.mist);
    };
    this.spears = new Spears(this.scene);
    this.cannons = new Cannons(this.scene);
    this.boulders = new Boulders(this.scene);
    this.cocoon = new Cocoon(this.scene);
    this.player = new Player(this);
    this.horse = new Horse(this, CFG.player.spawn.x + 4, CFG.player.spawn.z + 2);
    this.crates = new Crates(this.scene, this.world.villages);
    this.stations = new Stations(this.scene, this.world);
    this.armory = new Armory(this.scene, this.world);
    this.knives = new Knives(this.scene);
    this.camps = new Camps(this);
    this.blood = new Bloodline(this);
    this.skillTree = new SkillTree(this);
    this.powerPage = new PowerPage(this);
    this.techPage = new TechPage(this);
    this.cinema = new Cinema(this);
    this.intro = new IntroDirector(this);
    this.gates = new Gates(this);
    this.wheel = new FormWheel(this);
    this.hunters = new Hunters(this);
    this.crystals = new Crystals(this);
    this.villagers = new Villagers(this);
    this.footprints = new Footprints(this);
    this.remains = new Remains(this);
    this.flares = new Flares(this);
    this.demolition = new Demolition(this);
    this.timber = new Timber(this);
    this.grass = new Grass(this.scene, this.world, lowPower);
    this.quests = new QuestLog(this);
    this.story = new Story(this);
    this.npcs = new Npcs(this);
    this.inventory = new Inventory(this);
    this.scene.add(buildBeacon());
    this.hud = new Hud(this);
    this.minimap = new Minimap(this, this.hud.minimapCanvas);
    this.bigmap = new BigMap(this);
    this.raid = new Raid(this);
    this.bricks = new BrickHouses(this);
    this.march = new March(this);
    this.trials = new Trials(this);
    this.breaker = new Breaker(this);
    this.treasure = new Treasure(this);
    this.menu = new Menu(this);
    this.touch = new TouchControls(this, document.getElementById('hud')!, canvas);
    this.input.onTouchChange = () => {
      this.touch.reset();
      if (!this.running) this.menu.render(); // kontroller listesi dokunmatik/klavye arasında değişir
    };
    this.player.applyLoadout();
    if (!this.save.bossDefeated) this.spawner.spawnBoss(this);

    this.bolt = new Lightning(this.scene);

    // Sağ tıkla verilen yürüme hedefini gösteren halka.
    const ring = new THREE.RingGeometry(0.55, 0.85, 24);
    ring.rotateX(-Math.PI / 2);
    this.marker = new THREE.Mesh(
      ring,
      new THREE.MeshBasicMaterial({ color: 0xe8c36a, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.marker.visible = false;
    this.scene.add(this.marker);

    this.waypoint = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 180, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffe07a,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );
    this.waypoint.visible = false;
    this.scene.add(this.waypoint);
    this.markObj = buildMarkArrow();
    this.scene.add(this.markObj);

    window.addEventListener('resize', () => this.resize());
    this.resize();
    canvas.addEventListener('mousedown', () => {
      if (this.running && !this.input.locked && !this.pageOpen) this.input.requestLock();
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      this.aimOff.set(0, 0);
      // Esc fare kilidini açar: oyunu duraklat.
      // Sahne sürerken Esc oyunu duraklatmaz, sahneyi geçer (tarayıcı kilidi açarken tuşu bize vermeyebilir).
      if (!locked && this.wasLocked && this.running && (this.cinema.active || this.intro.active)) this.input.simulatePress('Escape');
      else if (!locked && this.wasLocked && this.running && !this.bigmap.open && !this.pageOpen) this.pause();
      this.wasLocked = locked;
    });
    // Tablette uygulama değiştirilince ya da ekran kilitlenince oyun duraklar.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.running) this.pause();
    });
    this.hud.setVisible(false);
    if (this.debug) (window as unknown as { __game: Game }).__game = this;
    this.sharpenTextures();
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Dokuların eğik açıdan da net görünmesi için (yer, sur, ev yüzeyleri) yön duyarlı süzme açılır. */
  private sharpenTextures() {
    const max = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    if (max <= 1) return;
    this.scene.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const map = (m as THREE.MeshStandardMaterial).map;
        if (map && map.anisotropy < max) {
          map.anisotropy = max;
          map.needsUpdate = true;
        }
      }
    });
  }

  /** Kare süresini ölçer; yaklaşık saniyede bir çözünürlüğü akıcılığa göre ayarlar. */
  private measure(ms: number) {
    // Sekme arkadayken ya da uzun duraklamalarda ölçüm yapılmaz.
    if (ms <= 0 || ms > 200) return;
    this.frameMs += ms;
    this.frameN += 1;
    if (this.frameMs < 1000) return;
    const avg = this.frameMs / this.frameN;
    this.frameMs = 0;
    this.frameN = 0;
    // Tek seferlik bir takılma (yükleme, sekme değişimi) kaliteyi düşürmesin: iki ölçüm üst üste yavaş olmalı.
    this.slowStreak = avg > SLOW_MS ? this.slowStreak + 1 : 0;
    if (avg > SLOW_MS && this.slowStreak < 2) return;
    const next = tuneQuality(this.quality, avg);
    if (next.ratio !== this.quality.ratio) {
      this.quality = next;
      this.renderer.setPixelRatio(next.ratio);
      this.resize();
    } else this.quality = next;
  }

  private resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.post?.setSize(w, h, this.renderer.getPixelRatio());
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- akış
  start() {
    if (this.loadoutDirty) {
      this.player.applyLoadout();
      this.loadoutDirty = false;
    }
    this.audio.unlock();
    if (!this.started) {
      // Menü arkasındaki dönen kamera yerine caddenin ucundaki şatoya bakarak başla.
      this.camYaw = Math.PI;
      this.player.faceYaw = Math.PI;
      this.camPitch = -0.1;
    }
    this.input.endFrame(); // duraklamışken birikmiş tuş basışlarını at
    this.running = true;
    this.started = true;
    this.menu.hide();
    this.hud.setVisible(true);
    this.renderer.domElement.classList.add('playing');
    this.input.requestLock();
    if (this.input.touch) this.enterFullscreen();
    if (this.lockHintT < 0) this.lockHintT = 1.2;
    this.last = performance.now();
  }

  pause() {
    this.running = false;
    this.audio.frame({ x: 0, z: 0, yaw: 0 }, 0, 0, false);
    this.hud.setVisible(false);
    this.menu.show();
    this.renderer.domElement.classList.remove('playing');
    if (document.pointerLockElement) document.exitPointerLock();
    this.touch.reset();
    this.input.releaseAll();
  }

  /** Dokunmatik cihazda tarayıcı çubuklarını gizlemek için tam ekranı dener (desteklenmezse sessizce geçer). */
  private enterFullscreen() {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (document.fullscreenElement || doc.webkitFullscreenElement) return;
    try {
      if (el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      else el.webkitRequestFullscreen?.();
    } catch {
      /* tam ekran yok */
    }
  }

  setClass(id: ClassId) {
    if (this.save.cls === id) return;
    this.save.cls = id;
    this.loadoutChanged();
  }

  /** Karakteri seçer; sahip değilse ve av puanı yetiyorsa satın alır. İşlem yapıldıysa true döner. */
  pickChar(id: CharId) {
    const s = this.save;
    if (s.char === id) return false;
    const ok = ownsChar(s, id) ? selectChar(s, id) : buyChar(s, id);
    if (ok) this.loadoutChanged();
    return ok;
  }

  /** Av puanı ekler (dev öldürme ve görev ödülleri). */
  grantCoins(amount: number) {
    if (amount <= 0) return;
    this.save.coins += Math.round(amount);
    storeSave(this.save);
  }

  loadoutChanged() {
    this.loadoutDirty = true;
    storeSave(this.save);
  }

  /** Fareyle tıklanan bir sayfa (özellikler, baskınlar, beceriler, dev çarkı, konuşma) açık mı. Envanter şeridi fareyi bırakmaz. */
  get pageOpen() {
    return this.techPage.open || this.trials.open || this.skillTree.open || this.powerPage.open || this.wheel.open || this.npcs.open !== null || this.march.talking;
  }

  private pageWas = false;
  /** Sayfa açılınca fare kilidi bırakılır ve imleç görünür; kapanınca yeniden kilitlenir. */
  private syncCursor() {
    const on = this.pageOpen;
    if (on === this.pageWas) return;
    this.pageWas = on;
    document.body.classList.toggle('pageOpen', on);
    if (this.input.touch) return;
    if (on) {
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (this.running) this.input.requestLock();
  }

  setMode(mode: GameMode) {
    if (this.save.mode === mode) return;
    // Talim bitmeden yalnızca hikâye oynanır.
    if (mode !== 'story' && !freeUnlocked(this.save)) return;
    this.save.mode = mode;
    this.story.restart();
    storeSave(this.save);
  }

  /** Hikâyede daha önce ulaşılmış bir sezonun başına döner. */
  playChapter(chapter: number) {
    this.save.mode = 'story';
    this.story.jump(chapter);
    storeSave(this.save);
  }

  /** Etkin görevin haritada gösterilecek hedefi (baskın sürerken savunulan yer). */
  objectiveTarget(): [number, number] | null {
    const raid = this.trials.target ?? this.raid.target;
    if (raid) return raid;
    return this.save.mode === 'story' ? this.story.target : (this.quests.current?.target ?? null);
  }

  /** Haritada bir yere işaret koyar. */
  setMark(x: number, z: number) {
    const h = CFG.world.size / 2 - 60;
    this.mark = { x: clamp(x, -h, h), z: clamp(z, -h, h) };
    this.audio.hook();
  }

  clearMark() {
    this.mark = null;
  }

  /** Menüden: seçilen baskını başlatır (oyuncu savunacağı yere taşınır). */
  startRaid(id: RaidId) {
    if (!freeUnlocked(this.save)) return;
    this.start();
    this.raid.begin(id);
  }

  /** İşaret oku: yakındayken küçük, uzaklaştıkça büyür ki ufukta da görünsün; yerdeki halka ve ışık sütunuyla. */
  private updateMark() {
    const m = this.mark;
    const o = this.markObj;
    o.visible = m !== null;
    if (!m) return;
    const p = this.player.pos;
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d < 14) {
      this.mark = null;
      o.visible = false;
      this.hud.toast('İşarete vardın');
      return;
    }
    const k = clamp(d / 70, 1, 9);
    const now = performance.now() * 0.001;
    const gy = this.world.heightAt(m.x, m.z);
    o.position.set(m.x, gy, m.z);
    const arrow = o.children[0];
    arrow.scale.setScalar(k);
    arrow.position.y = (7 + Math.sin(now * 3) * 1.2) * k;
    arrow.rotation.y = now * 1.6;
    o.children[1].scale.setScalar(k);
  }

  /** Yakındaki bölüm sonu devi (can barı için). */
  bossInView() {
    const p = this.player.pos;
    let best: Giant | null = null;
    let bd = 340;
    for (const g of this.giants) {
      if (!g.heavy || !g.alive) continue;
      const d = Math.hypot(g.pos.x - p.x, g.pos.z - p.z);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    return best;
  }

  private storyEvent(e: StoryEvent) {
    if (this.save.mode === 'story') this.story.emit(e);
  }

  resetProgress() {
    const mode = this.save.mode;
    clearSave();
    this.save = newSave();
    this.save.mode = mode;
    this.story.restart();
    this.camps.paint();
    this.blood.clear();
    this.flares.clear();
    this.loadoutDirty = true;
    this.meter.value = 0;
    this.meter.clearNeedles();
    if (!this.spawner.boss) this.spawner.spawnBoss(this);
  }

  lookDir(out: THREE.Vector3) {
    const cp = Math.cos(this.camPitch);
    return out.set(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
  }

  /** Oyuncudan imlecin gösterdiği noktaya doğru yatay yön açısı. */
  aimYaw() {
    const p = this.player.pos;
    const dx = this.aimPoint.x - p.x;
    const dz = this.aimPoint.z - p.z;
    return dx * dx + dz * dz > 0.25 ? Math.atan2(dx, dz) : Math.atan2(this.aimDir.x, this.aimDir.z);
  }

  /** İmleç ışınını araziyle kesiştirir: yürüme hedefi ve nişan yönü buradan gelir. */
  private updateCursor() {
    const inp = this.input;
    // Dokunmatikte nişan ekranın ortasıdır; kilitli farede ortadaki alanda kayan nişangâhtır.
    if (inp.centerAim) this.cursor.set(0, 0);
    else if (inp.locked) this.cursor.copy(this.aimOff);
    else this.cursor.set((inp.mouseX / window.innerWidth) * 2 - 1, -(inp.mouseY / window.innerHeight) * 2 + 1);
    this.cursorRay.setFromCamera(this.cursor, this.camera);
    const o = this.cursorRay.ray.origin;
    const d = this.cursorRay.ray.direction;
    this.aimDir.copy(d);
    const below = (t: number) => o.y + d.y * t < this.world.heightAt(o.x + d.x * t, o.z + d.z * t);
    let lo = 0;
    let hi = 1;
    let found = false;
    while (hi < 900) {
      if (below(hi)) {
        found = true;
        break;
      }
      lo = hi;
      hi += 1.5 + hi * 0.05;
    }
    if (found) {
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) / 2;
        if (below(mid)) hi = mid;
        else lo = mid;
      }
      this.aimPoint.copy(o).addScaledVector(d, hi);
    } else {
      // Ufka/gökyüzüne bakıyor: o yönde uzak bir nokta.
      const p = this.player.pos;
      const l = Math.hypot(d.x, d.z) || 1;
      this.aimPoint.set(p.x + (d.x / l) * 60, p.y, p.z + (d.z / l) * 60);
    }
    this.aimOnGround = found;
  }

  /** Kameranın yatışı (radyan, sola yatış pozitif). */
  private camRoll = 0;

  shakeCam(amount: number) {
    this.shake = Math.max(this.shake, amount);
  }

  // ---------------------------------------------------------------- olaylar
  grantXp(amount: number) {
    if (amount <= 0) return;
    const before = this.save.level;
    const gained = addXp(this.save, amount);
    if (gained > 0) {
      this.audio.levelUp();
      this.hud.banner(`SEVİYE ${this.save.level}`, 'Yeni yükseltme puanı — Esc ile menüden harca');
      for (const id of Object.keys(CLASSES) as ClassId[]) {
        if (CLASS_UNLOCK[id] > before && classUnlocked(this.save, id)) this.hud.toast(`Yeni sınıf açıldı: ${CLASSES[id].name}`);
      }
    }
    storeSave(this.save);
  }

  onGiantKilled(g: Giant, source: 'blade' | 'titan') {
    this.stats.kills += 1;
    this.save.kills += 1;
    this.meter.addKill(g.type.meter, (1 + 0.15 * this.save.upgrades.meter) * CHARACTERS[this.save.char].meter);
    this.audio.kill(g.type.kind === 'boss');
    if (source === 'titan' && this.player.mode === 'titan') this.player.titan.gain('kill');
    const style = this.killFx(g, source);
    // Seri: süre dolmadan gelen her öldürme av puanı çarpanını büyütür.
    this.streak = this.streakT > 0 ? this.streak + 1 : 1;
    this.streakT = CFG.streak.window;
    const mult = streakMult(this.streak, CFG.streak.step, CFG.streak.maxMult);
    const coins = Math.round(coinsFor(g.type.xp) * mult);
    this.save.coins += coins;
    this.hud.toast(`${g.type.name} öldürüldü  +${g.type.xp} XP · +${coins} puan${mult > 1 ? ` (seri ×${mult.toFixed(2).replace(/0$/, '')})` : ''}`);
    if (g.tag === 'huntress') {
      // Kız Dev düştü: dev barı dolar, ek av puanı.
      this.meter.value = this.meter.max;
      this.grantCoins(CFG.huntress.bonus);
      this.hud.banner('KIZ DEV DÜŞTÜ', `Ormanın avcısı yere serildi · +${CFG.huntress.bonus} puan · dev barın doldu`);
    } else if (g.form) {
      // Dönüşümcü düştü: ensesinden kendi formunun iğnesi çıkar.
      const id = g.form.id;
      if ((TITAN_IDS as string[]).includes(id)) {
        this.meter.addNeedle(id as TitanId);
        this.hud.banner(`${g.form.name.toLocaleUpperCase('tr')} DÜŞTÜ`, `${g.form.needle} senin — T ile bu deve dönüşebilirsin`);
      } else this.hud.banner(`${g.form.name.toLocaleUpperCase('tr')} DÜŞTÜ`, 'Dev barın doldu');
      if (this.player.mode === 'titan' && !g.ally) this.hud.toast('Gövdesi erimeden yanına git ve F ile ye — gücü sana geçer');
    }
    if (g.type.kind === 'boss') {
      this.meter.value = this.meter.max;
      if (g.tag === 'gate') this.save.bossDefeated = true;
      this.hud.banner(`${g.type.name.toLocaleUpperCase('tr')} DÜŞTÜ`, g.tag === 'gate' ? 'Demir Sur kapısı yeniden açık' : 'Dev barın doldu');
      if (g.powerOf && !this.meter.owns(g.powerOf)) this.hud.toast('Gövdesi erimeden dev formunda yanına git ve F ile ye — formu kalıcı olarak senin olur');
    }
    this.grantXp(g.type.xp);
    // Beceri puanı: her öldürme puan verir; ilkinde ağacın nasıl açılacağı söylenir.
    const sp = skillPointsFor({ boss: g.type.kind === 'boss', elite: g.isElite || g.form !== null });
    const firstPts = this.save.skillPts === 0 && this.save.skills.length === 0;
    this.save.skillPts += sp;
    if (firstPts) this.hud.toast(`+${sp} beceri puanı — K ile beceri ağacını aç`);
    this.npcs.emit({ type: 'kill', giant: g.type.kind, elite: g.isElite, by: this.killBy ?? source, style });
    this.npcs.emit({ type: 'streak', n: this.streak });
    const p = this.player;
    this.storyEvent({ type: 'kill', giant: g.type.kind, by: source, form: p.mode === 'titan' ? p.titan.def.id : null, tag: g.tag });
  }

  /**
   * Öldürme efekti. Kılıçla: ensede çapraz iki kesik izi, gidiş yönüne fışkıran kan ve buhar;
   * hızla içinden geçildiyse iz uzar, zaman daha çok yavaşlar. Dev formunda: tek büyük darbe izi.
   */
  private killFx(g: Giant, source: 'blade' | 'titan'): KillStyle | null {
    const p = this.player;
    const at = g.napeWorld(target);
    const speed = p.vel.length();
    if (speed > 3) look.copy(p.vel).divideScalar(speed);
    else look.set(Math.sin(p.faceYaw), 0, Math.cos(p.faceYaw));
    const lying = g.state === 'dead' && g.wasLying;
    if (this.killBy !== null) {
      // Patlamanın kendi efekti var; yalnızca ensede bir alev patlaması eklenir.
      this.particles.burst(at, 50, g.h + 12, 0.9, 0xffb040, g.h * 0.1);
      this.slowT = 0.2;
      return null;
    }
    if (source === 'titan') {
      const col = p.titan.def.color;
      this.slashes.spawn(at, look, g.h * 0.45 + 3, col, 0.2, 0.4);
      this.particles.burst(at, 60, g.h * 1.4 + 10, 1.1, col, g.h * 0.15);
      this.shakeCam(0.6);
      return null;
    }
    const style = killStyle({ lying, above: p.pos.y + 1 - at.y, vy: p.vel.y, speed });
    if (style === 'dive') {
      // Dalış kesiği: yukarıdan inen dikey bir iz ile onu kesen yatay iz (artı biçimi), yerde toz halkası.
      const size = 2.4 + g.h * 0.16;
      this.audio.slash(1);
      this.slashes.spawn(at, look, size * 1.25, 0xffffff, Math.PI / 2, 0.4);
      this.slashes.spawn(at, look, size, 0xffd27a, 0, 0.46);
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 6 + Math.random() * 14;
        this.particles.emit(at.x, at.y, at.z, Math.cos(a) * sp, -4 - Math.random() * 14, Math.sin(a) * sp, 0.6 + Math.random() * 0.5, i % 3 === 0 ? 0xff4a3a : 0xc8201a, -14);
      }
      const gy = this.world.heightAt(g.pos.x, g.pos.z) + 0.4;
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        this.particles.emit(g.pos.x + Math.cos(a) * 2, gy, g.pos.z + Math.sin(a) * 2, Math.cos(a) * (14 + g.h), 1.5, Math.sin(a) * (14 + g.h), 1, 0xa39a86);
      }
      this.rings.spawn(g.pos.x, gy, g.pos.z, 10 + g.h * 0.8, 0xffe2b0, 0.55);
      this.hud.flash('#ffffff', 0.28, 0.3);
      this.hud.callout('DALIŞ KESİĞİ');
      this.slowT = 0.45;
      this.shakeCam(0.9);
      return style;
    }
    const power = Math.min(1, speed / 38);
    const size = 1.8 + g.h * 0.13 + power * 2.2;
    this.audio.slash(power);
    this.slashes.spawn(at, look, size, 0xffffff, 0.55);
    this.slashes.spawn(at, look, size * 0.92, 0xff7a6a, -0.55, 0.36);
    // Kan: kesiğin gittiği yöne doğru dar bir koni halinde fışkırır.
    const jet = 26 + Math.round(power * 44);
    for (let i = 0; i < jet; i++) {
      const sp = (8 + Math.random() * 16) * (0.6 + power);
      this.particles.emit(
        at.x,
        at.y,
        at.z,
        look.x * sp + (Math.random() - 0.5) * 7,
        look.y * sp + Math.random() * 7 + (lying ? 6 : 1),
        look.z * sp + (Math.random() - 0.5) * 7,
        0.5 + Math.random() * 0.6,
        i % 3 === 0 ? 0xff4a3a : 0xc8201a,
        -16,
      );
    }
    if (power > 0.45) {
      // Hızlı geçiş: yol boyunca beyaz bir iz ve kısa bir parlama.
      for (let i = 0; i < 26; i++) {
        const along = -3 + i * 0.5;
        const jx = (Math.random() - 0.5) * 1.6;
        const jy = (Math.random() - 0.5) * 1.6;
        this.particles.emit(at.x + look.x * along + jx, at.y + look.y * along + jy, at.z + look.z * along + jx, look.x * 34, look.y * 34, look.z * 34, 0.2 + Math.random() * 0.2, 0xfff4e0);
      }
      this.hud.flash('#ffffff', 0.12 + power * 0.14, 0.25);
    }
    if (style === 'pass') this.hud.callout('KESİP GEÇTİN');
    else if (style === 'ground') this.hud.callout('SON DARBE');
    this.slowT = 0.14 + power * 0.26;
    this.shakeCam(0.3 + power * 0.5);
    return style;
  }

  /**
   * Bacak kesiği efekti: ayak bileğinde yere paralel bir kesik izi, yana fışkıran kan ve toz.
   * Dev yere düşüyorsa iz büyür ve yer sarsılır.
   */
  legFx(at: THREE.Vector3, g: Giant, down: boolean) {
    const p = this.player;
    const hs = Math.hypot(p.vel.x, p.vel.z);
    if (hs > 2) look.set(p.vel.x / hs, 0, p.vel.z / hs);
    else look.set(Math.sin(p.faceYaw), 0, Math.cos(p.faceYaw));
    const size = 1.5 + g.h * 0.1 + (down ? 1 : 0);
    this.audio.slash(down ? 0.6 : 0.25);
    this.audio.hit();
    this.slashes.spawn(at, look, size, 0xffffff, 0.08, 0.28);
    this.slashes.spawn(at, look, size * 0.85, 0xff7a6a, -0.2, 0.34);
    // Kan, kesiğin iki yanına alçaktan saçılır.
    const n = down ? 44 : 22;
    for (let i = 0; i < n; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const sp = 5 + Math.random() * 11;
      this.particles.emit(at.x, at.y + 0.4, at.z, look.x * sp * 0.6 + look.z * side * sp * 0.7, 1 + Math.random() * 5, look.z * sp * 0.6 - look.x * side * sp * 0.7, 0.45 + Math.random() * 0.5, i % 3 === 0 ? 0xff4a3a : 0xc8201a, -14);
    }
    const gy = this.world.heightAt(at.x, at.z) + 0.3;
    for (let i = 0; i < (down ? 30 : 12); i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.emit(at.x, gy, at.z, Math.cos(a) * 7, 1.5, Math.sin(a) * 7, 0.9, 0xa39a86);
    }
    if (down) {
      this.rings.spawn(g.pos.x, gy, g.pos.z, 5 + g.h * 0.5, 0xd8cdb4, 0.5);
      this.hud.callout('DİZ ÇÖKTÜ');
      this.slowT = Math.max(this.slowT, 0.18);
      this.shakeCam(0.6);
    } else this.shakeCam(0.25);
  }

  /**
   * Isırık efekti: üstten ve alttan kapanan iki diş izi, saçılan kıvılcım ve kan.
   * `yaw` ısıranın baktığı yöndür; izler ona dik durur.
   */
  biteFx(at: THREE.Vector3, yaw: number, size: number, color: number) {
    look.set(0, -1, 0);
    this.slashes.spawn(at, look, size, color, -yaw, 0.22);
    look.set(0, 1, 0);
    this.slashes.spawn(at, look, size, color, yaw, 0.22);
    this.particles.burst(at, 26, 9 + size * 3, 0.45, 0xfff6e4, size * 0.3, 0, 1.1);
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 4 + Math.random() * (6 + size * 2);
      this.particles.emit(at.x, at.y, at.z, Math.cos(a) * sp, 2 + Math.random() * 7, Math.sin(a) * sp, 0.5 + Math.random() * 0.4, i % 3 === 0 ? 0xff4a3a : 0xc8201a, -16);
    }
    this.audio.bite(size / 3.5);
  }

  onCrateOpened(c: Crate) {
    const p = this.player;
    this.audio.pickup();
    let color = crateColor(c);
    if (c.content === 'needle') {
      const def = TITANS[c.form];
      const first = this.meter.needles[c.form] === 0;
      this.meter.addNeedle(c.form);
      this.stats.needlesFound += 1;
      color = def.color;
      this.hud.toast(`${def.needle} bulundu → ${def.name}`);
      if (first && this.meter.totalNeedles > 1) this.hud.toast('Tab ile hangi deve dönüşeceğini seç');
      this.storyEvent({ type: 'needle', form: c.form });
    } else if (c.content === 'gas') {
      p.gas = p.maxGas;
      this.hud.toast('Gaz tüpleri dolduruldu');
    } else if (c.content === 'spear') {
      const got = Math.min(CFG.spear.perCrate, p.maxSpears - p.spears);
      p.spears += got;
      this.hud.toast(got > 0 ? `Patlar mızrak +${got} — Q ile fırlat` : 'Mızrak kılıfın dolu');
    } else if (c.content === 'medic') {
      this.inventory.giveSargi(1);
    } else if (c.content === 'hood') {
      this.inventory.giveHood();
    } else if (c.content === 'gear') {
      this.inventory.giveGear();
    } else if (c.content === 'flare') {
      const got = this.flares.give(CFG.flare.perCrate);
      this.hud.toast(got > 0 ? `İşaret fişeği +${got} — J ile at, yandığı yere devler yürür` : 'Fişek kesen dolu');
    } else if (c.content === 'coin') {
      this.grantCoins(CFG.crate.coins);
      this.hud.toast(`Ganimet: +${CFG.crate.coins} av puanı`);
    } else {
      p.fillSwords();
      p.ammo = CFG.rifle.ammo;
      this.inventory.giveKnives(2);
      this.hud.toast('Üç yeni kılıç ve mermi alındı');
    }
    // Her sandığın dibinden, küçük bir şansla, hazine haritası çıkar.
    if (Math.random() < CFG.treasure.mapChance) this.inventory.giveMap();
    this.npcs.emit({ type: 'crate', content: c.content });
    target.set(c.x, c.y + 1, c.z);
    this.particles.burst(target, 30, 8, 1, color, 1, 4);
    this.grantXp(10);
  }

  /** Dev formunda bir ev yıkıldı: ilkinde ne olduğunu söyler. */
  onHouseWrecked() {
    const n = this.demolition.count;
    if (n === 1) this.hud.toast('Evi yıktın — dev formunda tekme, yumruk, ezme ve atılım evleri ve yapıları yerle bir eder');
    else if (n % 10 === 0) this.hud.toast(`${n} ev yıkıldı`);
  }

  onTransform() {
    const p = this.player.pos;
    this.stats.transforms += 1;
    this.audio.transform();
    this.hud.flash('#fff6c8', 0.95, 0.7);
    const def = this.player.titan.def;
    const form = this.player.titan;
    if (form.rare && form.claimable) {
      // Şansın tuttu: özel görünüş çıktı; L'ye basılırsa kalıcı olur.
      const R = RARITY[form.rare.rarity];
      this.hud.banner(`${R.name.toLocaleUpperCase('tr')}: ${form.rare.name.toLocaleUpperCase('tr')}`, `Özel görünüş çıktı — dev formundayken L’ye bas, senin olsun (şansı %${String(Math.round(R.chance * 1000) / 10).replace('.', ',')})`);
      this.hud.flash(R.color, 0.5, 1);
    } else this.hud.banner(def.name.toLocaleUpperCase('tr'), form.rare ? `${form.rare.name} · ${Math.round(def.height)} m` : `${def.tagline} · ${Math.round(def.height)} m`);
    this.shakeCam(1.2);
    this.bolt.strike(p.x, p.y, p.z, 260 + def.height * 4);
    this.skyFlashT = 0.5;
    // Çakma anında yerde patlayan ışık ve toz; dev bundan sonra buharın içinden yükselir.
    target.set(p.x, p.y + 4, p.z);
    this.particles.burst(target, 90, 40, 1.2, def.color, 8, 6);
    this.particles.burst(target, 30, 30, 0.4, 0xffffff, 3, 0, 1);
    this.particles.burst(target, 40, 24, 1.3, 0x7d7564, def.radius * 2, 2, 2.4, 1.4);
    this.blasts.dustRing(p.x, p.z, def.radius * 1.5, 18 + def.height * 0.6, 0xa89a82, 34);
    this.decals.add('scorch', p.x, p.z, 6 + def.height * 0.7, 70);
    this.decals.add('crack', p.x, p.z, 8 + def.height * 0.9, 70);
    this.rings.spawn(p.x, p.y, p.z, 34 + def.height, def.color, 0.7);
    this.rings.spawn(p.x, p.y, p.z, 20, 0xffffff, 0.45);
    // Dönüşüm patlaması: form ne kadar iriyse o kadar geniş ve sert; dev yıkıcılarda dev gibi, bazen sur boyunda.
    const B = CFG.blast;
    const mega = def.colossal !== undefined && Math.random() < B.megaChance;
    const R = blastRadius(def.height, def.colossal !== undefined, mega);
    const dmg = B.dmg + def.height * B.dmgPerM;
    for (const g of this.giants) {
      if (!g.alive || g.ally) continue;
      const d = Math.hypot(g.pos.x - p.x, g.pos.z - p.z);
      if (d > R + g.radius) continue;
      g.titanHit(dmg * (1 - 0.7 * Math.min(1, d / R)), this, def.colossal !== undefined, p, true, { push: 6 });
      if (g.alive) g.stun(g.heavy ? B.stun * 0.5 : B.stun);
    }
    this.audio.explosion(p.x, p.z);
    this.rings.spawn(p.x, p.y, p.z, R, 0xffe2a0, 0.9);
    this.rings.spawn(p.x, p.y, p.z, R * 0.6, 0xffffff, 0.6);
    this.blasts.explode(target, Math.min(20, 5 + R * 0.12));
    this.particles.burst(target, 120, R * 0.9, 1.2, 0xffb04a, R * 0.1, 3);
    this.smoke.burst(target, Math.min(90, Math.round(R * 0.6)), R * 0.5, 3, 0xd8d2c8, R * 0.3, 5, 3 + R * 0.04, 2);
    if (def.colossal) {
      this.demolition.smash(p.x, p.z, R * 0.5, p);
      this.shakeCam(mega ? 2.6 : 1.8);
      if (mega) {
        this.rings.spawn(p.x, p.y + 20, p.z, R * 0.8, 0xff7a4a, 1.2);
        this.hud.flash('#ffd9a0', 1, 1.1);
        this.hud.callout('DEV PATLAMA');
      }
    }
    this.storyEvent({ type: 'transform', form: def.id });
  }

  /** Uzakta bir dönüşüm: gökten yıldırım düşer, gök gürler; ses uzaklıkla kısılır. */
  strikeAt(x: number, y: number, z: number, height: number, color: number) {
    this.bolt.strike(x, y, z, 260 + height * 4);
    const p = this.player.pos;
    const d = Math.hypot(x - p.x, z - p.z);
    const k = Math.max(0.25, 1 - d / 700);
    this.skyFlashT = 0.35 * k + 0.1;
    this.audio.transform(1, k);
    this.shakeCam(0.9 * k);
    target.set(x, y + 4, z);
    this.particles.burst(target, 80, 40, 1.2, color, 8, 6);
    this.rings.spawn(x, y, z, 30 + height, color, 0.7);
  }

  /** Çığırtkan avını gördü: yakındaki devler uyanır, çevrede yenileri belirir. */
  onScream(g: Giant) {
    this.hud.banner('ÇIĞLIK', 'Çığırtkan sürüyü çağırıyor — önce onu sustur');
    this.shakeCam(0.5);
    for (const o of this.giants) {
      if (o !== g && Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) < 170) o.alert();
    }
    let made = 0;
    for (let tries = 0; tries < 16 && made < 3; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = 45 + Math.random() * 40;
      const x = g.pos.x + Math.sin(a) * d;
      const z = g.pos.z + Math.cos(a) * d;
      if (!spawnable(x, z)) continue;
      if (this.world.solidAt(x, this.world.heightAt(x, z) + 2, z, 3)) continue;
      this.spawner.spawn(made === 2 ? 'runner' : 'normal', x, z, this).alert();
      made++;
    }
  }

  /** Canavar Dev kükredi: çevresindeki devler bir süre onun buyruğuyla oyuncuya koşar. */
  onCommand(g: Giant) {
    const C = CFG.shepherd;
    let n = 0;
    for (const o of this.giants) {
      if (o === g || !o.alive || o.heavy || Math.hypot(o.pos.x - g.pos.x, o.pos.z - g.pos.z) > C.radius) continue;
      o.command(C.dur);
      n++;
    }
    this.audio.roar();
    this.rings.spawn(g.pos.x, g.pos.y, g.pos.z, C.radius * 0.4, 0xff6a4a, 1.2);
    const p = this.player.pos;
    this.shakeCam(Math.max(0.2, 0.9 - Math.hypot(g.pos.x - p.x, g.pos.z - p.z) / 400));
    this.hud.banner('CANAVAR DEV KÜKREDİ', n > 0 ? `${n} dev onun buyruğuyla üstüne geliyor — önce Canavar Dev'i devir` : 'Sürüsünü çağırıyor');
  }

  onPlayerHurt() {
    this.audio.hurt();
    this.hud.flash('#8a0f0f', 0.5, 0.45);
    this.shakeCam(0.7);
  }

  onPlayerGrabbed(g: Giant) {
    this.audio.hurt();
    this.hud.flash('#8a0f0f', 0.45, 0.5);
    this.shakeCam(0.8);
    this.hud.banner('YAKALANDIN', `${g.type.name} seni ağzına götürüyor — kurtul!`);
  }

  onBrokeFree(at: THREE.Vector3) {
    this.audio.hit();
    this.shakeCam(0.5);
    this.particles.burst(at, 30, 14, 0.8, 0xff5a4a, 1.5);
    this.hud.toast('Kurtuldun!');
  }

  onPlayerDied() {
    this.trials.onPlayerDied();
    this.hud.banner('DÜŞTÜN', 'Birlik seni surlara geri taşıyor…');
  }

  // ---------------------------------------------------------------- döngü
  private frame(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    if (this.running) this.measure(now - this.last);
    this.last = now;
    // Dokunmatik cihaz dik tutulurken "yatay çevir" uyarısı çıkar; o sırada oyun akmaz.
    const portraitHold = this.input.touch && window.innerHeight > window.innerWidth;
    if (this.running) {
      if (!portraitHold) this.update(dt);
    } else this.idleCamera(dt);
    this.updateEnvironment(dt);
    this.draw();
    requestAnimationFrame((t) => this.frame(t));
  }

  private draw() {
    const shot = this.running && !this.intro.active && !this.cinema.active;
    if (shot) this.flight.present();
    if (this.post) {
      this.post.rush = shot && !this.flight.active ? this.flight.blur : 0;
      this.post.render();
    } else this.renderer.render(this.scene, this.camera);
    this.flight.restore();
  }

  /** Gökyüzü, güneş gölgesi ve otlar oyuncuyu/kamerayı izler. */
  private updateEnvironment(dt: number) {
    const p = this.player.pos;
    this.skyTime += dt;
    this.world.sky.position.copy(this.camera.position);
    this.world.mountains.position.set(this.camera.position.x, 0, this.camera.position.z);
    (this.world.sky.material as THREE.ShaderMaterial).uniforms.time.value = this.skyTime;
    if (this.post) this.post.shafts.enabled = this.world.sky.visible;
    // Gölge haritası titremesin diye merkez birkaç metrelik adımlarla kayar.
    const cx = Math.round(p.x / 6) * 6;
    const cz = Math.round(p.z / 6) * 6;
    const cy = Math.round(p.y / 6) * 6;
    this.sun.target.position.set(cx, cy, cz);
    const sd = this.lampDir ?? SUN_DIR;
    this.sun.position.set(cx + sd.x * 350, cy + sd.y * 350, cz + sd.z * 350);
    this.sun.target.updateMatrixWorld();
    this.grass.update(p.x, p.z);
    tickWater(dt);
    this.world.update(dt, p.x, p.z);
    this.gust = tickWind(dt);
  }

  /** Dinleyici, rüzgâr ve savaş müziği yoğunluğu. Yoğunluk saniyede birkaç kez yeniden hesaplanır. */
  private audioT = 0;
  private audioIntensity = 0;
  /** Dinleyicinin çevresindeki orman yoğunluğu (yumuşatılmış) ve rüzgârın şiddeti. */
  private forest = 0;
  private gust = 0.5;
  private updateAudio(dt: number) {
    const p = this.player;
    this.audioT -= dt;
    if (this.audioT <= 0) {
      this.audioT = 0.3;
      let chasing = 0;
      for (const g of this.giants) {
        if (!g.alive || g.state === 'wander' || g.state === 'downed') continue;
        if (Math.hypot(g.pos.x - p.pos.x, g.pos.z - p.pos.z) < 95) chasing++;
      }
      // Ormanın içinde rüzgâr ve yaprak hışırtısı gürleşir (şehirde ağaç yok).
      const cam0 = this.camera.position;
      const dense = p.inTown ? 0 : this.world.forestDensity(cam0.x, cam0.z);
      this.forest += (dense - this.forest) * 0.35;
      this.audioIntensity = p.dead ? 0 : combatIntensity({ chasing, boss: this.bossInView() !== null, grabbed: p.grabbedBy !== null, titan: p.mode === 'titan' });
    }
    const cam = this.camera.position;
    this.audio.frame({ x: cam.x, z: cam.z, yaw: this.camYaw }, p.mode === 'titan' ? 0 : p.vel.length(), this.audioIntensity, this.running, { forest: this.forest, gust: this.gust });
  }

  private idleCamera(dt: number) {
    if (this.started) return;
    this.camYaw += dt * 0.04;
    this.camPitch = 0.12;
    this.updateCamera(dt);
  }

  /** Bir kare ilerletir. Testler için dışarıdan da çağrılabilir. */
  update(dt: number) {
    const inp = this.input;
    this.frameNo += 1;
    this.frameDt = dt;
    this.syncCursor();
    if (this.cinema.active) {
      // Ara sahne: dünya durur, yalnızca kamera ve yazı ilerler.
      this.cinema.update(dt);
      this.hud.update(dt);
      inp.endFrame();
      return;
    }
    if (this.intro.active) {
      // Baskın açılışı: dünya durur, sahnenin kendi oyuncuları ve kaçan avcı kıpırdar.
      this.intro.update(dt);
      this.hud.update(dt);
      this.updateAudio(dt);
      inp.endFrame();
      // Sahne bitti: Esc ile geçildiyse oyun farenin kilidini geri ister.
      if (!this.intro.active && !inp.touch && !document.pointerLockElement) inp.requestLock();
      return;
    }
    if (this.bigmap.open) {
      // Harita açıkken dünya durur; tuşlar haritaya gider.
      this.bigmap.keys(dt);
      inp.endFrame();
      return;
    }
    // Kamera: tekerlek sağa/sola çevirir (Shift ile yukarı/aşağı), orta tuşla sürükleme ve ok tuşları da çalışır.
    if (this.inventory.scroll(inp.wheelYaw)) inp.wheelYaw = 0; // envanter açıkken tekerlek eşya seçer
    this.yawPending += inp.wheelYaw;
    this.pitchPending += inp.wheelPitch;
    inp.wheelYaw = 0;
    inp.wheelPitch = 0;
    const ease = 1 - Math.exp(-dt * 14);
    const yawStep = this.yawPending * ease;
    const pitchStep = this.pitchPending * ease;
    this.yawPending -= yawStep;
    this.pitchPending -= pitchStep;
    const keyTurn = (inp.down('ArrowLeft') ? 1 : 0) - (inp.down('ArrowRight') ? 1 : 0);
    const keyPitch = (inp.down('ArrowUp') ? 1 : 0) - (inp.down('ArrowDown') ? 1 : 0);
    // Fareyle yönlendirme: kilitliyken fare hareketi doğrudan çevirir; serbest imleçte
    // imleç ekranın ortasından ne kadar yana kayarsa kamera o yöne o kadar hızlı döner.
    let mouseYaw = 0;
    let mousePitch = 0;
    const C = CFG.camera;
    if (inp.touch) {
      // Dokunmatikte parmak kaydırması fareden biraz daha hızlı çevirir.
      mouseYaw = -inp.lookDX * CFG.touch.lookYaw;
      mousePitch = -inp.lookDY * CFG.touch.lookPitch;
    } else if (inp.locked) {
      // Kilitli fare: nişangâh ortadaki alanda kayar; alanın kenarını iten hareket bakışı çevirir.
      // Nişangâh yavaşça ortaya döner, bakış da onunla birlikte o yöne kayar.
      const w = window.innerWidth / 2;
      const h = window.innerHeight / 2;
      const Z = C.aimZone;
      let ox = this.aimOff.x + inp.mouseDX / w;
      let oy = this.aimOff.y - inp.mouseDY / h;
      const cx = clamp(ox, -Z, Z);
      const cy = clamp(oy, -Z, Z);
      mouseYaw = -(ox - cx) * w * C.sens;
      mousePitch = (oy - cy) * h * C.sens * 0.92;
      ox = cx;
      oy = cy;
      const back = Math.min(1, C.recenter * dt);
      // Ortaya dönen pay kadar bakış nişangâhın yönüne döner: nişangâhın altındaki yer ekranda yerinde kalır.
      const tv = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
      const th = tv * this.camera.aspect;
      const nx2 = ox * (1 - back);
      const ny2 = oy * (1 - back);
      mouseYaw += -(Math.atan(ox * th) - Math.atan(nx2 * th));
      mousePitch += Math.atan(oy * tv) - Math.atan(ny2 * tv);
      this.aimOff.set(nx2, ny2);
    } else if (inp.inside) {
      // Serbest imleç: fareyi kaydırmak bakışı çevirir; imleç kenara yaklaşınca dönmeye devam eder.
      mouseYaw = -inp.freeDX * C.freeSens;
      mousePitch = -inp.freeDY * C.freeSens * 0.8;
      const nx = (inp.mouseX / window.innerWidth) * 2 - 1;
      const over = Math.abs(nx) - C.deadZone;
      if (over > 0) mouseYaw += -Math.sign(nx) * Math.pow(over / (1 - C.deadZone), 1.4) * C.edgeTurn * dt;
    }
    this.camYaw += mouseYaw - yawStep * 0.0024 - inp.dragDX * 0.005 + keyTurn * 1.8 * dt;
    this.camPitch = clamp(this.camPitch + mousePitch - pitchStep * 0.0016 - inp.dragDY * 0.004 + keyPitch * 1.2 * dt, -1.1, 1.2);
    if (this.lockHintT > 0) {
      this.lockHintT -= dt;
      if (this.lockHintT <= 0) {
        this.lockHintT = 0;
        this.hud.toast(
          inp.touch
            ? 'Solda parmağınla yürü, sağda ekranı kaydırarak bak'
            : inp.locked
              ? 'Fareyi kaydır: nişangâh ortada kayar, kenarını itince bakışın döner'
              : 'Fareyi kaydırarak bak; imleç kenara gelince dönmeye devam edersin',
        );
      }
    }

    // Biriyle konuşurken tuşlar pencereye gider: oyuncu girdisi ve duraklatma o karede işlenmez.
    const talking = this.npcs.open !== null || this.march.talking;
    if (talking) {
      this.inventory.setOpen(false);
      if (this.march.talking) this.march.keys();
      else this.npcs.keys();
    } else if (this.trials.open || (inp.pressed('KeyO') && freeUnlocked(this.save))) {
      // Büyük Baskınlar sayfası: rakamlar baskını başlatır ya da sandık açar.
      this.inventory.setOpen(false);
      this.trials.keys();
    } else if (this.wheel.open) {
      // Dev çarkı açıkken oyun durur.
      this.wheel.keys();
      this.hud.update(dt);
      inp.endFrame();
      return;
    } else if (this.techPage.open || inp.pressed('KeyU')) {
      // Özellikler sayfası: rakamlar teknik alır ya da seçer; oyuncu yürümeye devam eder.
      this.inventory.setOpen(false);
      this.techPage.keys();
    } else if (this.powerPage.open) {
      // Dev Güçleri sayfası (L): rakamlar güç açar, tıklama form ve görünüş seçer; dev yürümeye devam eder.
      this.inventory.setOpen(false);
      this.powerPage.keys();
    } else if (this.skillTree.open || inp.pressed('KeyK')) {
      // Beceri ağacı açıkken rakamlar ve Esc ağaca gider; oyuncu yürümeye devam eder.
      this.inventory.setOpen(false);
      this.skillTree.keys();
    } else if (this.inventory.open || inp.pressed('KeyI') || inp.pressed('KeyH')) {
      // Envanter açıkken Esc ve rakamlar şeride gider; oyuncu yürümeye devam eder.
      this.inventory.keys();
    } else if (inp.pressed('KeyP') || inp.pressed('Escape')) {
      inp.endFrame();
      this.pause();
      return;
    }
    if (inp.pressed('KeyM') && !talking) {
      // Büyük harita açılır; açıkken oyun durur (aşağıdaki dal).
      this.bigmap.show();
      this.hud.update(dt);
      inp.endFrame();
      return;
    }
    if (this.debug && !talking && !this.inventory.open) this.debugKeys();

    let sdt = dt;
    if (this.slowT > 0) {
      this.slowT -= dt;
      sdt = dt * 0.25;
    } else sdt = dt * this.flight.time;

    this.updateCursor();
    if (!talking) this.player.handleInput();
    const steps = Math.max(1, Math.ceil(sdt / (1 / 90)));
    const h = sdt / steps;
    for (let i = 0; i < steps; i++) this.player.step(h);
    // Buz Âlemi açıkken dünya donar: devler, at ve baskınlar kıpırdamaz.
    // Göl baskınında da dünyanın geri kalanı bekler; yalnızca baskının devleri kıpırdar.
    const bay = this.trials.inBay;
    const frozen = this.march.inRealm || bay;
    if (bay) for (const g of this.giants) if (g.tag === 'trial' || !g.alive) g.update(sdt, this);
    if (!frozen) {
      for (const g of this.giants) g.update(sdt, this);
      this.horse.update(sdt, this);
      this.spawner.update(sdt, this);
      this.raid.update(sdt);
    }
    this.bricks.update(sdt);
    this.march.update(sdt);
    this.trials.update(sdt);
    this.breaker.update(sdt);
    this.camps.update(sdt);
    this.blood.update(sdt);
    this.flares.update(sdt);
    this.crystals.update(sdt);
    if (!frozen) this.villagers.update(sdt);
    if (!frozen) this.hunters.update(sdt);
    this.footprints.update(sdt);
    this.remains.update(sdt);
    this.demolition.update(sdt);
    this.timber.update(sdt);
    if (!frozen) this.crates.update(sdt, this.player.pos.x, this.player.pos.z);
    this.stations.update(sdt, this);
    this.armory.update(sdt);
    this.knives.update(sdt, this);
    this.treasure.update(sdt);
    const gasRatio = this.player.gas / this.player.maxGas;
    if (gasRatio < CFG.gas.lowRatio && !this.lowGasWarned && this.player.mode !== 'titan') {
      this.lowGasWarned = true;
      this.hud.toast('Gaz azaldı — mavi bayraklı ikmal noktası bul');
    } else if (gasRatio > 0.5) this.lowGasWarned = false;
    const mt = this.player.moveTarget;
    this.marker.visible = mt !== null;
    if (mt) this.marker.position.set(mt.x, this.world.heightAt(mt.x, mt.z) + 0.15, mt.z);
    this.player.animate(sdt);
    this.particles.update(sdt);
    this.smoke.update(sdt);
    this.slashes.update(sdt);
    this.rings.update(sdt);
    this.decals.update(sdt);
    this.blasts.update(sdt);
    this.spears.update(sdt, this);
    this.cannons.update(sdt, this);
    this.boulders.update(sdt, this);
    this.cocoon.update(sdt, this);
    this.npcs.update(sdt);
    this.gates.update(sdt);
    if (this.streakT > 0) {
      this.streakT -= dt;
      if (this.streakT <= 0) this.streak = 0;
    }
    this.updateAudio(dt);
    if (this.save.mode === 'story') this.story.update(dt);
    else this.quests.update();
    const wp = this.objectiveTarget();
    const wpOn = wp !== null && Math.hypot(wp[0] - this.player.pos.x, wp[1] - this.player.pos.z) > 16;
    this.waypoint.visible = wpOn;
    if (wp && wpOn) this.waypoint.position.set(wp[0], this.world.heightAt(wp[0], wp[1]) + 90, wp[1]);

    this.updateMark();
    this.bolt.update(dt);
    this.tickSky(dt);

    const z = zoneName(this.player.pos.x, this.player.pos.z);
    if (z !== this.zone) {
      if (this.zone) this.hud.banner(z.split(' — ')[0], z.split(' — ')[1] ?? '');
      this.zone = z;
    }

    this.updateCamera(dt);
    if (this.frameNo % 2 === 0) this.aim = this.player.mode !== 'titan' && !this.player.dead && this.player.hookOff <= 0 ? this.player.grapple.aim(this) : null;
    this.hud.update(dt);
    this.touch.update();
    if (this.frameNo % 2 === 0) this.minimap.draw();
    inp.endFrame();
  }

  /** Yıldırımın gökyüzünde bıraktığı parlama söner. */
  tickSky(dt: number) {
    if (this.skyFlashT <= 0) return;
    this.skyFlashT = Math.max(0, this.skyFlashT - dt);
    this.hemi.intensity = 1.15 + this.skyFlashT * 7 * (0.6 + 0.4 * Math.abs(Math.sin(this.skyFlashT * 60)));
  }

  /** Sahne kamerasını sarsıntı kadar oynatır. */
  jolt(pos: THREE.Vector3, dt: number) {
    if (this.shake <= 0.001) return;
    const s = this.shake * 0.4;
    pos.x += (Math.random() - 0.5) * s;
    pos.y += (Math.random() - 0.5) * s;
    pos.z += (Math.random() - 0.5) * s;
    this.shake *= Math.exp(-dt * 6);
  }

  private updateCamera(dt: number) {
    const p = this.player;
    const speed = p.vel.length();
    const fl = this.flight;
    fl.update(dt);
    const gunner = this.cannons.manned !== null;
    const want = gunner ? 10 : p.mode === 'titan' ? p.titan.def.camDist : p.mode === 'mounted' ? 9.5 : 6.5 + Math.min(4, speed * 0.07) * (1 - fl.flow * 0.8) - fl.flow * 1.5;
    this.camDist = lerp(this.camDist, want, 1 - Math.exp(-dt * 4));
    const off = gunner ? 4.2 : p.mode === 'titan' ? p.titan.def.height * 0.85 : p.mode === 'mounted' ? 2.3 : 1.7 - fl.flow * 0.3;
    target.set(p.pos.x, p.pos.y + off, p.pos.z).add(fl.lag);
    this.lookDir(look);
    const cam = this.camera;
    // Kamera sur ya da binanın içine girmesin: engele kadar yaklaş.
    const ox = -look.x;
    const oy = -look.y + 0.1;
    const oz = -look.z;
    let free = this.camDist;
    for (let s = 0.6; s < this.camDist; s += 0.4) {
      if (this.world.solidAt(target.x + ox * s, target.y + oy * s, target.z + oz * s)) {
        free = Math.max(0.8, s - 0.5);
        break;
      }
    }
    this.camEff = free < this.camEff ? free : Math.min(free, lerp(this.camEff, free, 1 - Math.exp(-dt * 6)));
    cam.position.set(target.x + ox * this.camEff, target.y + oy * this.camEff, target.z + oz * this.camEff);
    if (p.gestureT >= 0 && p.mode !== 'titan') {
      // Dönüşüm hareketi: kamera yüze yaklaşır, el ile yüz kadrajda.
      const fx = Math.sin(p.faceYaw);
      const fz = Math.cos(p.faceYaw);
      const k = Math.min(1, p.gestureT / 0.25);
      cam.position.lerp(look.set(p.pos.x + fx * 1.9 + fz * 0.6, p.pos.y + 1.5, p.pos.z + fz * 1.9 - fx * 0.6), k);
      cam.lookAt(p.pos.x, p.pos.y + 1.5, p.pos.z);
      cam.updateMatrixWorld();
      this.lookDir(look);
      return;
    }
    const minY = this.world.heightAt(cam.position.x, cam.position.z) + 0.6;
    if (cam.position.y < minY) cam.position.y = minY;
    // Yaklaşan dev yaya avcının ekranını titretir; Soğukkanlılık alınınca titremez.
    if (p.mode !== 'titan' && !p.dead && !this.save.calm) {
      let dread = 0;
      for (const gi of this.giants) {
        if (!gi.alive || gi.ally || gi.state === 'downed') continue;
        dread = Math.max(dread, dreadShake(Math.hypot(gi.pos.x - p.pos.x, gi.pos.z - p.pos.z), gi.h));
      }
      if (dread > 0) this.shakeCam(dread);
    }
    if (this.shake > 0.001) {
      const s = this.shake * (p.mode === 'titan' ? 1.6 : 0.5);
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.position.z += (Math.random() - 0.5) * s;
      this.shake *= Math.exp(-dt * 6);
    }
    if (fl.blur > 0.05 && !this.save.calm) {
      // Rüzgâr: hız arttıkça kamera ince ince titrer.
      const t = performance.now() * 0.001;
      const k = fl.blur * fl.blur * 0.055;
      cam.position.x += Math.sin(t * 31) * k;
      cam.position.y += Math.sin(t * 37 + 1) * k;
    }
    target.addScaledVector(look, 30);
    cam.lookAt(target);
    // Baskındaki top sahnesi: kamera güllenin ardından devin gözüne gider.
    const shot = this.raid.camView();
    if (shot) {
      cam.position.copy(shot.pos);
      cam.lookAt(shot.look);
      cam.updateMatrixWorld();
      return;
    }
    // Kancayla savrulurken kamera ipin olduğu yana ve yanlamasına kayışa doğru yatar.
    const R = CFG.camRoll;
    let rollWant = 0;
    if (p.mode === 'foot' && !p.onGround && !gunner) {
      // Kameranın sol yönü (sağ yön: -cos, sin).
      const rx = Math.cos(this.camYaw);
      const rz = -Math.sin(this.camYaw);
      let side = 0;
      for (const h of [p.grapple, p.grapple2]) {
        if (!h.active) continue;
        const dx = h.anchor.x - p.pos.x;
        const dz = h.anchor.z - p.pos.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.5) side += (dx * rx + dz * rz) / d;
      }
      const lateral = (p.vel.x * rx + p.vel.z * rz) / R.lateral;
      rollWant = clamp(side * R.hook * Math.min(1, speed / 18) + lateral, -1, 1) * R.max;
    }
    this.camRoll = lerp(this.camRoll, rollWant, 1 - Math.exp(-dt * R.rate));
    if (Math.abs(this.camRoll) > 1e-4) cam.rotateZ(this.camRoll);
    const fov = 70 + clamp(speed / 50, 0, 1) * 16 + fl.flow * 3 + fl.punch * 7 * fl.flow;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = lerp(cam.fov, fov, 1 - Math.exp(-dt * 5));
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }

  private debugKeys() {
    const inp = this.input;
    const p = this.player;
    if (inp.pressed('Digit1')) this.meter.value = this.meter.max;
    if (inp.pressed('Digit2')) for (const id of TITAN_IDS) this.meter.addNeedle(id);
    if (inp.pressed('Digit3')) {
      p.pos.set(0, 0, CFG.world.walls[1].r - 260);
      p.vel.set(0, 0, 0);
    }
    if (inp.pressed('Digit4')) {
      this.lookDir(look);
      this.spawner.spawn('normal', p.pos.x + look.x * 30, p.pos.z + look.z * 30, this);
    }
    if (inp.pressed('Digit5')) this.grantXp(200);
    if (inp.pressed('Digit6')) this.grantCoins(500);
    if (inp.pressed('Digit7')) p.spears = p.maxSpears;
  }
}

/** Haritada konan işaretin dünyadaki oku: aşağı bakan dönen ok, yerde halka ve ince bir ışık sütunu. */
function buildMarkArrow() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0x5fd8ff, fog: false });
  const arrow = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(2.2, 4.2, 4), mat);
  head.rotation.x = Math.PI; // uç aşağıda
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4, 1.1), mat);
  shaft.position.y = 4;
  arrow.add(head, shaft);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.4, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.7, depthWrite: false, fog: false }),
  );
  ring.position.y = 0.3;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 220, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x5fd8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }),
  );
  beam.position.y = 110;
  group.add(arrow, ring, beam);
  group.visible = false;
  return group;
}
