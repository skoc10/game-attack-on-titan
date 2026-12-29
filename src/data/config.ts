// Tüm denge sayıları tek yerde.
export const CFG = {
  world: {
    size: 13800,
    // Her surun dört yönünde (+Z, +X, -Z, -X), kapının dışında tam daire biçimli, kendi surlu bir kapı kasabası vardır.
    // district: kasabanın yarıçapı, towns: o yönlerdeki kasabaların adları.
    walls: [
      { name: 'Taç Suru', r: 560, district: 130, towns: ['Mühürhane', 'Çanlıkapı', 'Kandilli', 'Sancaktepe'] },
      { name: 'Demir Sur', r: 1900, district: 165, towns: ['Örsköy', 'Karakule', 'Değirmenli', 'Taşhan'] },
      { name: 'Kalkan Suru', r: 3400, district: 200, towns: ['Sınırboyu', 'Kuzgunkapı', 'Yelkovan', 'Sonkale'] },
    ],
    // Surlar arasındaki ovalara dağılmış köyler: her bölgede kaç tane ve birbirine en az uzaklıkları.
    villages: { perZone: [12, 18, 22], spacing: 260 },
    wallH: 50,
    wallT: 12,
    gateHalfW: 11,
    gateH: 24,
    townR: 552,
  },
  player: {
    walk: 7,
    sprint: 10.5,
    jump: 9,
    gravity: 26,
    radius: 0.45,
    accelGround: 70,
    friction: 22,
    airAccel: 16,
    maxAirWish: 9,
    spawn: { x: 0, z: 470 },
  },
  // Serbest imleçte: ortadaki ölü bölge (yarı genişlik oranı) ve kenardaki dönüş hızı (rad/sn).
  // Fare: kilitliyken nişangâh ekranın ortasındaki `aimZone` alanında (ekranın yarı boyuna oranla) serbestçe kayar;
  // alanın kenarını itince bakış döner, nişangâh `recenter` hızıyla ortaya döner ve bakış onu izler.
  // Kilit yokken fareyi kaydırmak bakışı `freeSens` ile çevirir; imleç kenara yaklaşınca `edgeTurn` ile dönmeyi sürdürür.
  camera: { deadZone: 0.28, edgeTurn: 2.6, aimZone: 0.22, recenter: 1.8, sens: 0.0024, freeSens: 0.0016 },
  // Dokunmatik: parmak kaydırmasının piksel başına dönüşü (radyan), çubuğun yarıçapı ve ölü bölgesi (piksel).
  touch: { lookYaw: 0.0052, lookPitch: 0.0042, stickRadius: 62, stickDead: 8 },
  grapple: {
    range: 130,
    reelAccel: 44,
    gasPerSec: 2.5,
    boostAccel: 32,
    boostGasPerSec: 10,
    maxSpeed: 50,
    holdDist: 2.2,
    // Çift kanca (G): bakış yönünün sağına ve soluna `twinAngle` radyan açıyla atılır; ikisi birlikteyken her biri `twinPull` kadar çeker.
    twinAngle: 0.62,
    twinLift: 0.22,
    twinPull: 0.9,
    // İki halat da gerginken bakış yönüne ek itiş (m/sn²) ve en yüksek hızın çarpanı.
    twinBoost: 40,
    twinSpeed: 1.4,
    // Trol Dev'e saplanan kanca `snap` sn içinde kopar; teçhizat `broken` sn kanca atamaz.
    snap: 0.14,
    broken: 5,
  },
  // Kancayla savrulurken kamera ipin olduğu yana ve yanlamasına hıza göre yatar (radyan).
  camRoll: { max: 0.32, hook: 0.75, lateral: 45, rate: 4.5 },
  // Gaz kendiliğinden dolmaz; yalnızca ikmal noktalarında ve gaz kutularında dolar.
  gas: { max: 100, stationRate: 55, stationReach: 5, lowRatio: 0.2 },
  // Kılıç: count tane taşınır (biri elde, ötekiler belde); her biri max kesikte kırılır, draw saniyede yenisi çekilir.
  blade: { max: 8, count: 3, draw: 0.55 },
  // Fırlatma bıçağı: menzil, hız, göz için nişan payı, gövdeye isabetin hasarı ve sersemletmesi.
  knife: { range: 75, speed: 85, aim: 2.4, dmg: 14, stun: 0.9, cd: 0.35 },
  // Kılıç ikmal kutusu: kaç takım durur, boşalan yer kaç saniyede dolar, ne kadar yakından alınır.
  arms: { stock: 6, refill: 14, reach: 3.4 },
  // Hazine: yere bu kadar yaklaşınca nöbetçiler çıkar, bu kadar uzaklaşınca av baştan başlar; taş ve sandık erişimi, haritanın sandıktan çıkma şansı.
  treasure: { arrive: 75, leave: 420, reach: 3.6, mapChance: 0.12 },
  // Patlar Mızrak: teçhizattan fırlatılır, çarptığı yerde patlar. Zırhı deler; yakınında durana da zarar verir.
  spear: { max: 6, start: 2, perCrate: 2, speed: 100, gravity: 5, range: 190, radius: 7.5, cooldown: 0.8, selfRadius: 6.5, selfDmg: 22 },
  // Sur topları: surların üstünde aralıklarla durur. spacing/districtSpacing: halka surda ve kasaba surunda aralık (m),
  // speed/gravity: güllenin hızı ve düşüşü (menzil ≈ speed²/gravity), radius: patlama yarıçapı,
  // homing: güllenin kilitlendiği deve doğru yön düzeltmesi (m/sn²), arc: namlunun dışa bakan yönden en çok dönüşü (rad).
  // knock: dev formundaki yumruğun devi yere serme olasılığı ve yerde kalma süresi. rally: Canavar Dev'in uyandırdığı köylülerin savaşma süresi.
  // rifle: tüfek (N ile kılıç yerine): mermi, atış aralığı, menzil.
  knock: { chance: 0.4, down: 3 },
  rally: { dur: 60 },
  // climb: Canavar Dev'in sura tırmanma hızı (m/sn).
  climb: { speed: 15 },
  // Öncü Birliği avcıları: oyuncunun yanında `count` avcı; `seek` m içindeki deve dalar, `kill` olasılıkla ensesini keser, sonra `rest` sn dinlenir.
  // Karşı birlik: dev formundayken her `hostileEvery` sn'de `hostileChance` olasılıkla `hostileN` avcı gelir, her biri `passes` kez `hostileDmg` vurur.
  hunters: { count: 3, seek: 130, leash: 170, follow: 14, speed: 30, kill: 0.5, rest: [7, 13], hostileEvery: 28, hostileChance: 0.45, hostileN: 2, hostileFrom: 75, hostileDmg: 40, refill: 45, passes: 4 },
  // Kapı kanatları: açılma hızı (1/sn), avcı `stay` m'den uzaklaşınca `hold` sn sonra kendiliğinden kapanır.
  gate: { speed: 0.7, hold: 12, stay: 45 },
  // Devlerin tavrı (sıradan devlerde zarla): uysal saldırmaz, izleyen yalnızca bakar (çok yaklaşılırsa saldırır); dokunulunca ikisi de öfkelenir.
  mood: { calm: 0.08, watch: 0.1, lie: 0.4 },
  // Karakter yetenekleri: atkılı avcının kendiliğinden kaçışının beklemesi (sn) ve atkının hız/çekiş katkısı.
  perk: { dodgeCd: 5, scarfSpeed: 1.1, scarfReel: 1.2, twoHit: 2 },
  // Takla: en az `minAir` sn havada kalıp `minFall` m/sn'den hızlı düşen avcı yere değince `time` sn takla atar; hızı `keep` m/sn'nin altına inmez.
  roll: { minAir: 0.7, minFall: 9, time: 0.55, keep: 9 },
  // Devlerin huyu (sıradan devlerde zarla): sinsi önce yürür sonra koşar, atak doğrudan koşar, ağır hep yavaş, çevik hep hızlıdır; bazıları oturarak bekler.
  gait: { stalk: 0.3, rush: 0.2, slow: 0.15, fast: 0.1, stalkWalk: 0.5, stalkRun: 1.15, rushRun: 1.3, slowMul: 0.62, fastMul: 1.3, stalkT: [3, 6] as [number, number], sit: 0.14 },
  // body: gövdeye isabetin hasarı, stun: sersemletme (sn), aim: ense ve göz için nişan toleransı çarpanı. Tık basılı tutulursa seri ateş eder.
  rifle: { ammo: 24, cd: 0.32, range: 230, body: 45, stun: 1.1, aim: 1.7 },
  // İri devlerin (`bigH` m ve üstü) görüşü: uzağı `far` oranında görür; avı gözünün önündeki `cone` radyanlık açının dışındaysa
  // ancak boyunun `near` katı (+8 m) yakınındayken sezer.
  sight: { bigH: 12, far: 0.6, cone: 1.05, near: 1.5 },
  cannon: { spacing: 110, districtSpacing: 70, speed: 110, gravity: 22, cooldown: 1.6, radius: 10, reach: 3.6, homing: 40, arc: 1.45, pivot: 2.5, lockAngle: 0.09 },
  // Billur koza: içindeyken hasar alınmaz, devler oyuncuyu göremez; süre dolunca kırılır ve çevreyi sersemletir.
  cocoon: { dur: 6, cooldown: 25, heal: 0.06, stunRadius: 16, stun: 2.5 },
  // Öldürme serisi: süre dolmadan gelen her yeni öldürme av puanı çarpanını artırır.
  streak: { window: 9, step: 0.25, maxMult: 3 },
  horse: { speed: 28, trot: 12, accel: 16, turn: 3.4, teleportDist: 170 },
  sword: { base: 40, reach: 2.7, duration: 0.38, activeFrom: 0.05, activeTo: 0.3, cooldown: 0.42 },
  // minRatio: dönüşmek için gereken en az doluluk oranı.
  meter: { max: 100, normal: 10, elite: 25, boss: 100, minRatio: 0.5 },
  // Dev formlarının sayıları data/titans.ts içindedir; burada yalnızca ortak olanlar var.
  // steam: R ile çevreye kaynar buhar salar; radius dev boyunun katıdır (+8 m), devlere saniyede dps hasar verir ve iter.
  // drainMult: dev formunda hareket ederken barın azalma hızının ortak çarpanı (tüm formlara uygulanır).
  // bite: dev formunun ısırığı (F). Tek hedefe ağır, zırh delen hasar; öldürürse bar geri kazanılır.
  // Dev formunun yürüyüşü (eklem eğrileri `systems/gait.ts`te): lean dönüşe yatış sınırı; land inişte çömelme süresi (sn),
  // landDip çöküş; idleSway/idleLook duruşta salınım ve bakınma.
  titanGait: { lean: 0.12, land: 0.45, landDip: 0.06, idleSway: 0.035, idleLook: 0.22 },
  titan: { hitDrain: 3, drainMult: 0.5, steam: { name: 'Buhar', cost: 12, cd: 9, dur: 3.5, radius: 1.5, dps: 180, tick: 0.25 }, bite: { cost: 4, cd: 2.5, dmgMult: 2.6, time: 0.55, refund: 8 } },
  // Gard ve dövüş (dev formu ve devler): block önden gelen hasarın engellenen oranı, arc kalkanın kapsadığı açının
  // yarısı (rad), slow gardda yürüme hızı. Gardda yumruk seriye bağlanır: punchTime yumruğun süre çarpanı, window seriyi
  // sürdürmek için süre, step her seri vuruşun ek hasarı, finisher her `finishEvery`. vuruşa (aparkat) eklenen çarpan (gard kırar, sersemletir),
  // counter engelden sonraki `counterT` sn içinde yumrukların çarpanı.
  guard: { block: 0.75, arc: 1.75, slow: 0.4, punchTime: 0.6, window: 0.9, step: 0.15, finishEvery: 4, finisher: 1.4, finisherStun: 1.6, counter: 1.5, counterT: 1.5 },
  // Tekme: yumruktan uzağa uzanır, iter ve sersemletir, gardı kırar. dmg/reach/range yumruğun katları.
  kick: { dmg: 1.5, reach: 1.25, range: 1.1, cost: 2, cd: 1.3, stun: 1.4, push: 9, minTime: 0.55, maxTime: 1 },
  // Devlerin gardı ve tekmesi: gard olasılığı türe göre (`guardChance`), süresi ve tekrar için bekleme;
  // gardlı dev önden gelen dev yumruğunun `block` oranını engeller. Tekme olasılığı, hasar çarpanı, itme ve hazırlık süresi;
  // tekme gardı `pierce` oranında deler.
  giantGuard: { normal: 0.22, armored: 0.35, heavy: 0.5, fast: 0.12, dur: [0.9, 1.7] as [number, number], cd: [2.5, 4.5] as [number, number], block: 0.75 },
  giantKick: { chance: 0.24, titanChance: 0.3, dmg: 1.25, knock: 24, windup: 0.8, pierce: 0.5 },
  // Devlerin temposu (tür hızlarının çarpanları): walk her yürüyüşe, chase kovalarken ek olarak, turn dönüşe uygulanır.
  // Yaklaşan devin adımları yeri sarsar: `reach` × boy metre içinde, en çok `max` sarsıntı (boyla büyür); `dust` m'den uzun devlerin ayağından toz kalkar.
  tremor: { reach: 7, max: 0.45, dust: 9 },
  // Ölen dev: yere serildikten `start` sn sonra `time` sn boyunca buhara dönüşüp erir; iskeleti `bonesStay` sn kalır, `bonesFade` sn'de kaybolur.
  dissolve: { start: 1.2, time: 6.5, bonesStay: 26, bonesFade: 4 },
  // Kan soyları. Çelik: B ile `dur` sn uyanış (`cd` sn bekleme): koşu, itiş, kanca çekişi ve en yüksek hız artar, gaz `gas` katı yanar.
  // Taç: dev formunda kükreyince `chance` olasılıkla `count` dost dönüşümcü `radius` m yanında belirir, `dur` sn savaşır;
  // `seek` m içindeki düşmanları bulur, yumruğu formun yumruğunun `dmg` katı vurur.
  // İşaret fişeği: sandıktan `perCrate` çıkar (en çok `max`, başta `start`); `range` m'ye kadar atılır, `burn` sn yanar.
  // Yandığı yerin `radius` m çevresindeki devler oraya yürür; av `notice` m'den yakına gelince ona döner.
  // Köylüler: oyuncunun `near` m yakınındaki köylere (en çok `maxVillages` köy) köy başına `perVillage` köylü kurulur, `far` m'de kaldırılır.
  // `inside` m'den uzaktaysa köyün dışındadır; her yürüyüşte `outChance` olasılıkla `outDist` m uzağa çıkar.
  // Devi `sight` m'den görünce kaçar; köyün dışındaysa dev peşine düşer, yakalarsa `eatTime` sn'de yer.
  // Şehirde `city`, kapı kasabasında `town` kişi yaşar ve iş yapar. Gizli dönüşümcü olasılığı: kasabada `shifterTown`,
  // köylerde bölgeye göre `shifterVillage`; vurulan dönüşümcü `revealTime` sn kaçtıktan sonra deve dönüşür.
  villagers: { city: 16, town: 6, shifterTown: 0.06, shifterVillage: [0.1, 0.15, 0.2] as [number, number, number], revealTime: 2, near: 420, far: 620, maxVillages: 4, perVillage: [3, 5] as [number, number], inside: 48, outChance: 0.25, outDist: [70, 150] as [number, number], sight: 90, walk: 1.5, run: 4.5, eatTime: 2.2 },
  // Dev yıkıcılar (Dağ Devi, Muazzam Dev): ilk doğuş ve öldükten sonra yeniden doğma (sn); tekme hazırlığı ve beklemesi;
  // tekmenin `kill` oranı içindekiler ölür; sura yakın (`wallNear` m) olan oyuncuya da sur yıkılırken hasar gelir.
  colossus: { first: 200, respawn: 600, windup: 1.8, cd: 7, kill: 0.22, wallNear: 60, wallKill: 22, eyeCone: 0.55, notice: 1.6, footSteam: 12, steamMult: 2.5, kickH: 0.35 },
  // Buz Âlemi ve Büyük Yürüyüş: dev formundan çıkınca âlemin açılma şansı, ilk açılış ve sonraki açılışlar için bekleme (sn);
  // yürüyüşün süresi (sn), Koruyucu Dev'in doğduğu uzaklık (m); yürüyen devler avına `engage` m'den yakınken saldırır, yoksa koldaki yerini korur;
  // Buz Yürek'e inen her kesik canın `heart` payını götürür; göğüs tablasında `guards` nöbetçi durur, düşünce `guardDelay` sn sonra yenisi gelir.
  march: { morphH: 100, morphAt: 0.5, morphSpeed: 0.7, morphDmg: 1.6, chance: 0.35, firstDelay: 20, cooldown: 240, time: 300, dist: 560, engage: 120, heart: 0.045, guards: 5, guardWaves: 3, guardDelay: 14, reward: { coins: 1500, xp: 2500 }, survive: { coins: 600, xp: 500 } },
  // Dev yıkıcıların görüşü ve buharı: avını yalnızca gözünün önündeki `eyeCone` radyanlık açıda ve `notice` sn baktıktan sonra fark eder;
  // buharı oyuncuyu yalnızca ayaklarının dibinde (gövde + `footSteam` m) yakar. Oyuncunun dev yıkıcı formunda buhar (R) `steamMult` kat güçlüdür.
  // Dönüşümcü yeme: dev formunda, yenilmiş bir dönüşümcünün gövdesi erimeden F ile yenir. Bar dolar, `dur` sn boyunca darbeler `buff` kat sert vurur;
  // formun iğnesi varsa bir iğne daha, yoksa `coins` av puanı kazanılır.
  devour: { buff: 1.5, dur: 20, coins: 800 },
  // Dönüşüm patlaması: yarıçap `base + boy × perM` m, hasar `dmg + boy × dmgPerM` (merkezden uzaklaştıkça azalır), `stun` sn sersemletir.
  // Dev yıkıcı formlarda yarıçap `colossal` kat; `megaChance` olasılıkla bir de `mega` kat büyür (sur boyunda bir patlama).
  blast: { base: 18, perM: 1.3, dmg: 120, dmgPerM: 14, stun: 2.5, colossal: 2.4, megaChance: 0.25, mega: 1.8 },
  // Takılan eşyalar: Kızıl Atkı kurtulma hızı katı.
  gear: { scarfEscape: 1.3 },
  // Dönüşüm hareketi: el ağza ya da yüzük parmağa `hit` sn'de değer, dönüşüm `total` sn'de başlar.
  gesture: { hit: 0.6, total: 0.95 },
  // Kükreyiş süreleri (sn): Canavar Dev'in buyruğu, düşman dönüşümcünün kükremesi, oyuncunun dev formu.
  roar: { giant: 1.8, shifter: 1.3, titan: 1.6, inhale: 0.3 },
  flare: { start: 1, max: 5, perCrate: 2, range: 160, speed: 55, gravity: 30, burn: 14, radius: 320, notice: 28 },
  // Beceri ağacı: Çevik Adım hız katı, Derin Nefes gaz katı, Kaçış hızı/dokunulmazlık/bekleme/gaz,
  // Kol Kesme'de kolların yeniden çıkma süresi, Girdap'ın erişimi, süresi ve beklemesi.
  skills: { cevik: 1.12, nefes: 0.8, dash: 30, dashInvuln: 0.45, dashCd: 1.4, dashGas: 3, armRegrow: 12, girdapReach: 3.4, girdapTime: 0.75, girdapCd: 3.5 },
  blood: {
    celik: { dur: 12, cd: 40, move: 1.3, boost: 1.35, reel: 1.25, maxSpeed: 1.2, gas: 0.45 },
    tac: { chance: 0.45, count: 2, dur: 30, radius: 45, seek: 450, dmg: 1 },
  },
  // `minH` m'den uzun devler yürürken yolundaki evleri ezip geçer; `structuresH` m'den uzunlar ve atılanlar kuleleri ve öbür yapıları da yıkar.
  trample: { minH: 8, structuresH: 15 },
  // Gezgin Kanatlı Anormal: sur dışındaki oyuncunun ufkunda hep bir tane dolaşır (ilk doğuş ve ölünce yeniden doğuş, sn).
  prowler: { first: 45, respawn: 130, dist: [170, 260] as [number, number], level: 3 },
  // Devlerin yaşam belirtileri: durup etrafına bakma (`look` sn, `lookChance` olasılık), ardından arkasına dönme (`around`).
  life: { look: [2.5, 5], lookChance: 0.4, around: 0.45 },
  // Tepinme: dev olduğu yerde 2-4 kez zıplar, her inişte yer sarsılır. `height` boyun katı, `time` bir sıçrayışın süresi,
  // `cd` iki tepinme arası, `idle` sakin devin bekleme dolunca tepinme olasılığı, `dmg` iniş darbesinin vuruş çarpanı.
  hop: { height: 0.16, time: 0.95, cd: [8, 16], idle: 0.35, dmg: 0.5 },
  giantPace: { walk: 1.4, chase: 1.35, turn: 1.4 },
  // Devlerin gücü: can ve vuruş çarpanları; bazı devler (bigChance) türünün boyunun big katı kadar iri doğar.
  // Oyuncu dev formundayken doğan anormal devler `abnormalTitan` kat iri olur.
  giantPower: { hp: 1.4, dmg: 1.3, bigChance: 0.12, big: [1.2, 1.5] as [number, number], abnormalTitan: 1.8 },
  // Düşman dönüşümcüler: oyuncunun dönüşebildiği dev formlarına giren düşmanlar. İlki `first` sn sonra,
  // sonrakiler `every` aralığında, oyuncudan `dist` uzaklıkta, kendi güçleriyle saldırır.
  // Kız Dev: dev ağaçlar ormanına giren oyuncuyu kovalar. hp dev gücüne karşı can, respawn öldükten sonra yeniden doğma
  // süresi (sn), bonus öldürünce ek av puanı, mountedChase oyuncu attayken koşusuna eklenen çarpan (dörtnala yetişmeye yakın).
  // Zırhlı Dev: sur ötesinde dolaşır, oyuncu `notice` m yakınındayken `firstCharge` sn sonra surdan `runup` m geri çekilip
  // `speed` m/sn ile toslar; Kalkan Suru'nda 2×`halfWidth` m'lik gedik açar (kapılardan `gateClear` radyan uzakta).
  // Öldürülünce gedik `repair` sn sonra onarılır, kendisi `respawn` sn sonra yeniden doğar.
  // Göz kesiği: kılıçla gözleri kesilen dev `blind` sn kör kalır ve `stun` sn sersemler (bölüm sonu devleri ve dönüşümcülerde `heavy` katı).
  // Körken avını ancak `sense` m (+ boyunun üçte biri) yakınında sezer, el yordamıyla savurduğu darbelerin `miss` kadarı boşa gider.
  eyes: { blind: 9, stun: 1.6, heavy: 0.5, sense: 12, miss: 0.6 },
  // Oyuncunun Zırhlı Dev formu: hücumla (Q) halka sura toslayınca 2×`halfWidth` m'lik gedik açar; gedik `repair` sn sonra onarılır.
  wallBreak: { halfWidth: 13, repair: 90, pour: 5 },
  breaker: { first: 20, firstCharge: 25, notice: 700, runup: 260, speed: 44, halfWidth: 17, gateClear: 0.16, repair: 45, respawn: 480, again: 1e9 },
  // Canavar Dev: dış bölgede (Kalkan Suru'nun dışında) doğar; kükreyişi `radius` m içindeki devleri `dur` sn buyruğu altına alır.
  shepherd: { first: 60, respawn: 420, radius: 320, dur: 22 },
  huntress: { hp: 2600, respawn: 300, bonus: 800, mountedChase: 1.12, first: 4 },
  shifter: { first: 75, every: [130, 220] as [number, number], dist: [220, 370] as [number, number], hp: 900, armoredHp: 1300 },
  // Devlerin ısırığı: yerdeki ava eğilip dişler. Yumruktan sert vurur, öncesinde başını geri çeker.
  bite: { chance: 0.3, titanChance: 0.4, dmgMult: 1.4, windup: 0.75, lunge: 0.45, knock: 8 },
  // Yakalama: devler oyuncuyu eliyle tutup ağzına götürür; oyuncu kurtulma barını doldurarak sıyrılır.
  // Dev formunda sakatlanma: alınan darbede `foot` olasılıkla ayak kopar (`regrow` sn sonra yeniden çıkar, o sürede hız `slow` katı, koşu ve sıçrama yok),
  // `eye` olasılıkla gözler vurulur (`blind` sn ekranın bölümleri kararır). Dev formunda yenen insan barı `eatGain` doldurur.
  maim: { foot: 0.1, eye: 0.12, regrow: 30, slow: 0.55, blind: 10, eatGain: 8, noGrabH: 16 },
  grab: {
    minHeight: 7,
    eatBase: 2.9,
    eatPerM: 0.05,
    squeeze: 5,
    biteBase: 45,
    bitePerM: 3,
    slashGain: 18,
    burstGain: 45,
    burstGas: 12,
    decay: 12,
  },
  spawn: { maxAlive: 14, minDist: 140, maxDist: 270, despawn: 440, interval: 1.2 },
  crate: { count: 170, respawn: 240, reach: 3.6, medicHeal: 0.6, coins: 60 },
  // Çanta: en çok kaç sargı, fırlatma bıçağı ve hazine haritası taşınır.
  inv: { sargiMax: 3, knifeMax: 8, mapMax: 5 },
  // Orman Kapşonu: giyiliyken devler oyuncuyu ancak bu oranda yakından fark eder; saldırınca `reveal` saniye görünür olur.
  hood: { sight: 0.45, reveal: 4 },
} as const;

/** Kapı kasabasının dairesi ana sura bu oranda (yarıçapına göre) biner: iki sur tek gövde gibi birleşir. */
const TOWN_SINK = 0.1;
type Wall = { r: number; district: number };
/** Kapı kasabasının merkezinin dünyanın ortasına uzaklığı. */
export const townCentre = (w: Wall) => w.r + w.district * (1 - TOWN_SINK);
/** Kapı kasabasının dış kapısının dünyanın ortasına uzaklığı. */
export const outerGate = (w: Wall) => townCentre(w) + w.district;

export type MeterKind = 'normal' | 'elite' | 'boss';
