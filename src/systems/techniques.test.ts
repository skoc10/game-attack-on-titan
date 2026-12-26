import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { CALM_PRICE, SKINS, SKIN_IDS, TECHS, TECH_IDS, buyCalm, buyTech, dreadShake, nextTech, pickSkin, techBlock } from '../data/techniques';
import { GIANT_TYPES } from '../enemies/giantTypes';
import { HOUSE_SCALE } from '../world/ruins';
import { CINEMA, sceneLength, shotAt } from '../data/cinema';
import { CHAPTERS } from '../data/story';
import { CHARACTERS } from '../data/characters';
import { SPAWN_TABLES } from '../world/spawner';
import { DOORS, wallPush } from '../world/layout';
import { wheelLetters, wheelSize } from '../ui/formWheel';
import { huntable } from '../world/hunters';
import { HATED_FORM, ignoresTitan } from '../enemies/giantTypes';
import { BRICK, breakBricks, holeRadius, houseBricks } from './bricks';
import { chestHit, RaidState } from './raidState';
import { HOP_LAND, HOP_OFF, hopPose, kneeFlex, landCrouch, runBlend } from './gait';
import { tuneQuality } from './quality';
import { RAID_BY_ID, tierRaid, waveSize } from '../data/raids';
import { buyTitanPack, pickTitanSkin, skinFor, TITAN_PACK_PRICE, TITAN_SKINS } from '../data/titanSkins';
import { FORMS } from '../data/titans';
import { progressFor } from './storyRules';
import { freeUnlocked, newSave, sanitizeSave } from './progression';

describe('özellikler sayfası', () => {
  it('teknikler çeşitlidir: kimi çok gaz yakar, kimi hiç; kimi kılıç köreltir, kimi köreltmez', () => {
    const all = TECH_IDS.map((id) => TECHS[id]);
    expect(all.length).toBeGreaterThanOrEqual(8);
    expect(all.some((t) => t.gas >= 10)).toBe(true);
    expect(all.some((t) => t.gas > 0 && t.gas <= 2)).toBe(true);
    expect(all.some((t) => t.gas === 0)).toBe(true);
    expect(all.some((t) => t.blade >= 3)).toBe(true);
    expect(all.some((t) => t.blade === 0)).toBe(true);
    for (const t of all) expect(t.price).toBeGreaterThan(0);
  });

  it('teknik av puanıyla alınır, alınınca seçilir; L sırayla dolaşır', () => {
    const s = newSave();
    expect(buyTech(s, 'kesis')).toBe(false);
    s.coins = 600;
    expect(buyTech(s, 'kesis')).toBe(true);
    expect(s.coins).toBe(300);
    expect(s.tech).toBe('kesis');
    expect(buyTech(s, 'kesis')).toBe(false);
    expect(buyTech(s, 'sirt')).toBe(true);
    expect(s.tech).toBe('sirt');
    expect(nextTech(s)).toBe('kesis');
    expect(nextTech(s)).toBe('sirt');
    expect(nextTech(newSave())).toBeNull();
  });

  it('kullanım: bekleme, gaz ve kılıç yetmeli', () => {
    expect(techBlock('kesis', { gas: 100, blades: 20, cd: 0 })).toBeNull();
    expect(techBlock('kesis', { gas: 100, blades: 20, cd: 1 })).toBe('cd');
    expect(techBlock('kesis', { gas: 5, blades: 20, cd: 0 })).toBe('gas');
    expect(techBlock('kesis', { gas: 100, blades: 1, cd: 0 })).toBe('blade');
    expect(techBlock('sessiz', { gas: 2, blades: 0, cd: 0 })).toBeNull();
  });

  it('yaklaşan dev ekranı titretir: yakın ve iri olan daha çok; soğukkanlılık av puanıyla alınır', () => {
    expect(dreadShake(500, 15)).toBe(0);
    expect(dreadShake(10, 15)).toBeGreaterThan(dreadShake(40, 15));
    expect(dreadShake(10, 15)).toBeGreaterThan(dreadShake(10, 5));
    const s = newSave();
    expect(buyCalm(s)).toBe(false);
    s.coins = CALM_PRICE;
    expect(buyCalm(s)).toBe(true);
    expect(s.calm).toBe(true);
    expect(s.coins).toBe(0);
    expect(buyCalm(s)).toBe(false);
  });

  it('kostüm: alınır, giyilir, sahip olunan ücretsiz değiştirilir', () => {
    const s = newSave();
    expect(s.skin).toBe('ozgun');
    expect(pickSkin(s, 'gece')).toBe(false);
    s.coins = SKINS.gece.price + 10;
    expect(pickSkin(s, 'gece')).toBe(true);
    expect(s.skin).toBe('gece');
    expect(s.coins).toBe(10);
    expect(pickSkin(s, 'ozgun')).toBe(true);
    expect(pickSkin(s, 'gece')).toBe(true);
    expect(s.coins).toBe(10);
    for (const id of SKIN_IDS) if (id !== 'ozgun') expect(SKINS[id].cloak).toBeDefined();
  });

  it('kayıt: bilinmeyen teknik ve kostüm atılır, seçili olan sahip olunanlardan olur', () => {
    const s = sanitizeSave({ techs: ['sirt', 'yok'], tech: 'kesis', calm: true, skins: ['kar', 'x'], skin: 'altin' });
    expect(s.techs).toEqual(['sirt']);
    expect(s.tech).toBe('sirt');
    expect(s.calm).toBe(true);
    expect(s.skins).toEqual(['ozgun', 'kar']);
    expect(s.skin).toBe('ozgun');
    expect(sanitizeSave({}).techs).toEqual([]);
  });
});

describe('denge ayarları', () => {
  it('tüfek seri ateş eder, çift kanca öne fırlatır', () => {
    expect(CFG.rifle.cd).toBeLessThan(0.5);
    expect(CFG.rifle.body).toBeGreaterThan(0);
    expect(CFG.grapple.twinBoost).toBeGreaterThan(0);
    expect(CFG.grapple.twinSpeed).toBeGreaterThan(1);
  });

  it('sıradan devler 3–15 m; iri doğanlar ölçülü; dev formundayken anormaller daha iri', () => {
    expect(GIANT_TYPES.normal.minH).toBe(3);
    expect(GIANT_TYPES.normal.maxH).toBe(15);
    expect(CFG.giantPower.big[1]).toBeLessThanOrEqual(1.5);
    expect(CFG.giantPower.abnormalTitan).toBeGreaterThan(1);
  });

  it('iri devler uzağı az görür; Koruyucu Dev’in ikinci formu surun iki katı; evler iri', () => {
    expect(CFG.sight.far).toBeLessThan(1);
    expect(CFG.sight.cone).toBeLessThan(Math.PI / 2);
    expect(CFG.march.morphH).toBeGreaterThanOrEqual(CFG.world.wallH * 2);
    expect(HOUSE_SCALE.plan).toBeGreaterThan(1);
    expect(HOUSE_SCALE.height).toBeGreaterThan(1);
  });
});

describe('ara sahneler ve yeni devler', () => {
  it('her sezonun bir ara sahnesi vardır: en az üç çekim, her çekimde yazı', () => {
    for (const c of CHAPTERS) {
      const s = CINEMA[c.id];
      expect(s, c.id).toBeDefined();
      expect(s.shots.length).toBeGreaterThanOrEqual(3);
      for (const sh of s.shots) {
        expect(sh.dur).toBeGreaterThan(2);
        expect(sh.text.length).toBeGreaterThan(10);
      }
    }
  });

  it('çekimler sırayla oynar, süre dolunca sahne biter', () => {
    const s = CINEMA.s1;
    expect(shotAt(s, 0)).toEqual({ index: 0, u: 0 });
    expect(shotAt(s, s.shots[0].dur + 0.01)?.index).toBe(1);
    expect(shotAt(s, sceneLength(s) - 0.01)?.index).toBe(s.shots.length - 1);
    expect(shotAt(s, sceneLength(s) + 1)).toBeNull();
  });

  it('yeni türler doğma tablolarındadır ve her tablonun toplamı 1 kalır', () => {
    for (const t of Object.values(SPAWN_TABLES)) expect(t.reduce((n, x) => n + x[1], 0)).toBeCloseTo(1, 5);
    expect(SPAWN_TABLES.outer.some((x) => x[0] === 'hulk')).toBe(true);
    expect(SPAWN_TABLES.inner.some((x) => x[0] === 'glutton')).toBe(true);
    expect(GIANT_TYPES.hulk.minH).toBeGreaterThan(GIANT_TYPES.normal.maxH);
    expect(GIANT_TYPES.hulk.legCuts).toBe(2);
  });

  it('devlerin huyları: olasılıklar 1’i aşmaz, sinsi önce yürür sonra koşar, atak daha hızlı koşar', () => {
    const G = CFG.gait;
    expect(G.stalk + G.rush + G.slow + G.fast).toBeLessThan(1);
    expect(G.stalkWalk).toBeLessThan(1);
    expect(G.stalkRun).toBeGreaterThan(1);
    expect(G.rushRun).toBeGreaterThan(G.stalkRun);
    expect(G.slowMul).toBeLessThan(1);
    expect(G.fastMul).toBeGreaterThan(1);
    expect(G.sit).toBeGreaterThan(0);
  });

  it('takla hızı korur; İz Sürücü’nün yeni adı İdil', () => {
    expect(CFG.roll.keep).toBeGreaterThan(CFG.player.walk);
    expect(CHARACTERS.sena.name).toBe('İdil');
  });
});

describe('kapılar, talim ve yetenekler', () => {
  it('kapalı kanat geçit vermez, açılınca verir', () => {
    const d = DOORS[0];
    const at = () => ({ x: d.x, z: d.z });
    d.open = 1;
    expect(wallPush(at(), 0.5, 0)).toBe(false);
    d.open = 0;
    expect(wallPush(at(), 0.5, 0)).toBe(true);
    d.open = 1;
    expect(DOORS.length).toBe(8);
  });

  it('yeni oyuncuya serbest av kapalıdır; talim bitince açılır', () => {
    const s = newSave();
    expect(freeUnlocked(s)).toBe(false);
    s.story.mission = 1;
    expect(freeUnlocked(s)).toBe(true);
  });

  it('hikâye talimle başlar: üç maket, kılıçla', () => {
    const m = CHAPTERS[0].missions[0];
    expect(m.id).toBe('s1m0');
    expect(m.spawns?.[0].kinds).toContain('dummy');
    expect(m.spawns?.[0].fixed?.length).toBe(3);
    expect(GIANT_TYPES.dummy.speed).toBe(0);
    expect(GIANT_TYPES.dummy.dmg).toBe(0);
  });

  it('karakter yetenekleri: kılıç ustası, atkı ustası, iki yumruk', () => {
    expect(CHARACTERS.kuzey.eyeKill).toBe(true);
    expect(CHARACTERS.defne.scarfArt).toBe(true);
    expect(CHARACTERS.defne.blood).toBe('celik');
    expect(CHARACTERS.zeren.twoHit).toBe(true);
    expect(CFG.mood.calm + CFG.mood.watch).toBeLessThan(0.5);
  });
});

describe('gözsüz dev ve sırıtkan yüz', () => {
  it('Gözsüz uzundur, göremez ve dış halkada doğar', () => {
    const t = GIANT_TYPES.blind;
    expect(t.sightless).toBe(true);
    expect(t.minH).toBeGreaterThan(GIANT_TYPES.normal.maxH);
    expect(SPAWN_TABLES.outer.some((x) => x[0] === 'blind')).toBe(true);
    for (const tb of Object.values(SPAWN_TABLES)) expect(tb.reduce((n, x) => n + x[1], 0)).toBeCloseTo(1, 5);
  });

  it('Gözsüz hikâye görevlerinde karşımıza çıkar', () => {
    const withBlind = CHAPTERS.flatMap((c) => c.missions).filter((m) => m.spawns?.some((s) => s.kinds?.includes('blind')));
    expect(withBlind.length).toBeGreaterThanOrEqual(3);
  });
});

describe('teknik talimi ve dev çarkı', () => {
  it('talim dört tekniği sırayla öğretir, sonra maketleri kestirir', () => {
    const o = CHAPTERS[0].missions[0].objectives;
    const techs = o.filter((x) => x.kind === 'tech');
    expect(techs.length).toBe(4);
    expect(o[o.length - 1].kind).toBe('kill');
    for (const t of techs) if (t.kind === 'tech') expect(TECHS[t.tech]).toBeDefined();
    expect(progressFor(techs[0], { type: 'tech', id: 'firlat' })).toBe(1);
    expect(progressFor(techs[0], { type: 'tech', id: 'kesis' })).toBe(0);
  });

  it('çark dev sayısıyla büyür; aynı harfle başlayanlar iki harfle ayrılır', () => {
    expect(wheelSize(6)).toBeGreaterThan(wheelSize(2));
    expect(wheelLetters(['Öfke Devi', 'Zırhlı Dev'])).toEqual(['Ö', 'Z']);
    expect(wheelLetters(['Kız Dev', 'Koruyucu Dev'])).toEqual(['Kı', 'Ko']);
  });
});

describe('avcılar', () => {
  it('avcılar görev devine, bölüm sonu devine, makete ve dost deve dokunmaz', () => {
    const base = { alive: true, ally: false, tag: '', form: null, type: { kind: 'normal' } };
    expect(huntable(base)).toBe(true);
    expect(huntable({ ...base, tag: 's2-zirhli' })).toBe(false);
    expect(huntable({ ...base, ally: true })).toBe(false);
    expect(huntable({ ...base, type: { kind: 'boss' } })).toBe(false);
    expect(huntable({ ...base, type: { kind: 'dummy' } })).toBe(false);
    expect(huntable({ ...base, alive: false })).toBe(false);
  });

  it('karşı birlik seyrek gelir ve sınırlı sayıda saldırır', () => {
    const C = CFG.hunters;
    expect(C.hostileChance).toBeLessThan(1);
    expect(C.hostileEvery).toBeGreaterThanOrEqual(20);
    expect(C.passes * C.hostileN * C.hostileDmg).toBeLessThan(400);
    expect(C.kill).toBeLessThan(1);
  });
});

describe('sakatlanma ve iri devler', () => {
  it('kopan ayak yarım dakikada çıkar, körlük kısa sürer; olasılıklar düşüktür', () => {
    const M = CFG.maim;
    expect(M.regrow).toBe(30);
    expect(M.blind).toBeLessThan(M.regrow);
    expect(M.foot + M.eye).toBeLessThan(0.5);
    expect(M.slow).toBeLessThan(1);
  });

  it('iri devler yakalamaz: Dağ Yarması ve Gözsüz eşiğin üstündedir', () => {
    expect(GIANT_TYPES.hulk.minH).toBeGreaterThanOrEqual(CFG.maim.noGrabH);
    expect(GIANT_TYPES.blind.minH).toBeGreaterThanOrEqual(CFG.maim.noGrabH);
    expect(CFG.maim.noGrabH).toBeGreaterThan(CFG.grab.minHeight);
  });
});

describe('dev kostümleri', () => {
  it('her kostüm var olan bir forma aittir, kimlikler tekildir', () => {
    expect(new Set(TITAN_SKINS.map((x) => x.id)).size).toBe(TITAN_SKINS.length);
    for (const d of TITAN_SKINS) {
      expect(FORMS[d.form], d.id).toBeDefined();
      expect(d.price).toBeGreaterThan(0);
    }
    expect(TITAN_SKINS.filter((x) => x.form === 'haykiran').length).toBe(2);
    // Her formun en az bir kostümü vardır.
    for (const id of Object.keys(FORMS)) expect(TITAN_SKINS.some((x) => x.form === id), id).toBe(true);
  });

  it('paket açılmadan kostüm alınmaz; alınan kostüm giyilir, yeniden seçilince çıkar', () => {
    const s = newSave();
    s.coins = TITAN_PACK_PRICE + 500;
    expect(pickTitanSkin(s, 'goblin')).toBe('locked');
    expect(buyTitanPack(s)).toBe(true);
    expect(buyTitanPack(s)).toBe(false);
    expect(pickTitanSkin(s, 'goblin')).toBe('bought');
    expect(s.coins).toBe(0);
    expect(skinFor(s, 'haykiran')?.id).toBe('goblin');
    expect(pickTitanSkin(s, 'biyikli')).toBe('poor');
    expect(pickTitanSkin(s, 'goblin')).toBe('off');
    expect(skinFor(s, 'haykiran')).toBeNull();
    expect(pickTitanSkin(s, 'goblin')).toBe('on');
  });

  it('kayıt temizlenirken paket ve giyilen kostümler korunur, uydurma kimlikler atılır', () => {
    const s = newSave();
    s.titanPack = true;
    s.titanSkins = ['kurt', 'yok'];
    s.titanSkin = { avci: 'kurt', koc: 'altin' };
    const d = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(d.titanSkins).toEqual(['kurt']);
    expect(d.titanSkin).toEqual({ avci: 'kurt' });
  });
});

describe('dev formuna saldırı kuralı', () => {
  const calm = { provoked: false, boss: false, tagged: false, raid: false };
  it('devler yalnızca Hücum Devi’ne kendiliğinden saldırır', () => {
    expect(HATED_FORM).toBe('haykiran');
    expect(ignoresTitan('haykiran', calm)).toBe(false);
    for (const f of ['ofke', 'koc', 'avci', 'muazzam']) expect(ignoresTitan(f, calm)).toBe(true);
  });
  it('vurulan dev, bölüm sonu devi, görev devi ve baskın devi her forma saldırır', () => {
    expect(ignoresTitan('koc', { ...calm, provoked: true })).toBe(false);
    expect(ignoresTitan('koc', { ...calm, boss: true })).toBe(false);
    expect(ignoresTitan('koc', { ...calm, tagged: true })).toBe(false);
    expect(ignoresTitan('koc', { ...calm, raid: true })).toBe(false);
  });
});

describe('delinebilen yıkık evler', () => {
  const house = () => houseBricks(0, 0, 12, 10, 5, 0, () => 0);
  it('darbe yalnızca değdiği yerdeki tuğlaları söker, ev ayakta kalır', () => {
    const list = house();
    const total = list.length;
    const b = list[0];
    const out = breakBricks(list, b.x, b.z, 1.5, b.y - 1, b.y + 1);
    expect(out.length).toBeGreaterThan(0);
    expect(out.length).toBeLessThan(total * 0.2);
    expect(list.filter((x) => x.alive).length).toBe(total - out.length);
    // Uzaktaki tuğlalara dokunulmaz.
    expect(list.every((x) => x.alive || Math.hypot(x.x - b.x, x.z - b.z) <= 1.5 + BRICK)).toBe(true);
  });
  it('güçlü darbe daha büyük delik açar', () => {
    expect(holeRadius(12)).toBeGreaterThan(holeRadius(4));
    const weak = house();
    const strong = house();
    const b = weak[0];
    expect(breakBricks(strong, b.x, b.z, holeRadius(12), 0, 20).length).toBeGreaterThan(breakBricks(weak, b.x, b.z, holeRadius(4), 0, 20).length);
  });
});

describe('Taş Sur Baskını', () => {
  const def = RAID_BY_ID.tas;
  it('önce 8 sıradan ve 2 anormal dev, sonra Muazzam Dev dalgası', () => {
    expect(def.kind).toBe('purge');
    expect(def.waves[0].giants).toEqual([['normal', 8], ['abnormal', 2]]);
    expect(waveSize(def.waves[0])).toBe(10);
    expect(def.waves).toHaveLength(2);
    expect(tierRaid(def, 'B').waves[0].giants).toEqual(def.waves[0].giants);
  });
  it('devler ölünce ikinci dalga (ihanet) gelir, o da ölünce kazanılır', () => {
    const st = new RaidState(def);
    expect(st.tick(def.prep + 0.1, 0)).toEqual([{ type: 'wave', index: 0 }]);
    expect(st.tick(1, 10)).toEqual([]);
    expect(st.tick(1, 0)).toEqual([]);
    expect(st.tick(def.rest + 0.1, 0)).toEqual([{ type: 'wave', index: 1 }]);
    expect(st.tick(1, 1)).toEqual([]);
    expect(st.tick(1, 0)).toEqual([{ type: 'won' }]);
  });
  it('gülle yalnızca göğüs hizasında tam hasar verir', () => {
    expect(chestHit(0.65)).toBe(true);
    expect(chestHit(0.3)).toBe(false);
    expect(chestHit(0.95)).toBe(false);
  });
});

describe('devlerin insansı hareketleri', () => {
  it('yürürken yalnızca savrulan bacağın dizi bükülür', () => {
    const [l0, r0] = kneeFlex(0);
    expect(r0).toBeGreaterThan(0.9);
    expect(l0).toBeCloseTo(0.1);
    const [l1, r1] = kneeFlex(Math.PI);
    expect(l1).toBeGreaterThan(0.9);
    expect(r1).toBeCloseTo(0.1);
  });
  it('tepinme: çömelir, havalanır, tepe noktasına çıkar, iner ve doğrulur', () => {
    expect(hopPose(0)).toEqual({ y: 0, crouch: 0, air: false });
    expect(hopPose(HOP_OFF * 0.99).crouch).toBeGreaterThan(0.95);
    const top = hopPose((HOP_OFF + HOP_LAND) / 2);
    expect(top.air).toBe(true);
    expect(top.y).toBeCloseTo(1);
    expect(hopPose(HOP_LAND).air).toBe(false);
    expect(hopPose(HOP_LAND).crouch).toBeCloseTo(1);
    expect(hopPose(1).crouch).toBeCloseTo(0);
  });
});

describe('görüntü kalitesi', () => {
  it('akıcıyken çözünürlük tavana kadar yükselir', () => {
    expect(tuneQuality({ ratio: 1.5, ceiling: 2 }, 16.7)).toEqual({ ratio: 1.75, ceiling: 2 });
    expect(tuneQuality({ ratio: 2, ceiling: 2 }, 16.7)).toEqual({ ratio: 2, ceiling: 2 });
  });
  it('takılınca düşer ve o düzeye bir daha çıkmaz', () => {
    const low = tuneQuality({ ratio: 2, ceiling: 2 }, 30);
    expect(low).toEqual({ ratio: 1.75, ceiling: 1.75 });
    expect(tuneQuality(low, 16.7)).toEqual(low);
    expect(tuneQuality({ ratio: 1, ceiling: 1 }, 40)).toEqual({ ratio: 1, ceiling: 1 });
  });
  it('arada kalan kare süresinde değişmez', () => {
    expect(tuneQuality({ ratio: 1.5, ceiling: 2 }, 20)).toEqual({ ratio: 1.5, ceiling: 2 });
  });
});

describe('dev formunun insansı yürüyüşü', () => {
  it('yürüyüşte koşu payı yok, tam koşuda dolu, arada artar', () => {
    expect(runBlend(0, 15, 22)).toBe(0);
    expect(runBlend(12, 15, 22)).toBe(0);
    expect(runBlend(22, 15, 22)).toBe(1);
    expect(runBlend(30, 15, 22)).toBe(1);
    expect(runBlend(19, 15, 22)).toBeGreaterThan(runBlend(16, 15, 22));
    expect(runBlend(16, 15, 15)).toBe(1);
  });
  it('inişte hızla çömelir, sonra doğrulur', () => {
    expect(landCrouch(0)).toBe(0);
    expect(landCrouch(1)).toBe(0);
    expect(landCrouch(0.25)).toBeCloseTo(1, 5);
    expect(landCrouch(0.1)).toBeGreaterThan(0.5);
    expect(landCrouch(0.6)).toBeGreaterThan(landCrouch(0.9));
  });
});
