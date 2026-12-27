import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { FORM_TRAITS, rollSize, scaleDef } from '../data/formTraits';
import { claimRare, RARE_SKINS, rareFor, raresOf, RARITY, rollRare, toggleRare, type RareSave } from '../data/rareSkins';
import { TITAN_SKINS } from '../data/titanSkins';
import { FORM_IDS, FORMS } from '../data/titans';
import { BOSSES, GIANT_TYPES } from '../enemies/giantTypes';
import { SPAWN_TABLES } from '../world/spawner';
import { standGap } from '../world/wallFront';
import { addMastery, canUnlock, hasPower, MASTERY_GAIN, masteryLevel, masteryMult, masteryNeed, MAX_MASTERY, POWER_NODES, powerPoints, POWERS, sanitizeMastery, unlockPower, upgradeAbility, type MasterySave } from './mastery';
import { canLeapTo, leapHeight, leapPlan, NAPE_LEAP, napeHits } from './napeLeap';
import { newSave, sanitizeSave } from './progression';
import { TitanMeter } from './titanMeter';
import { WALL_HIT, WALL_SCENE, WALL_TOTAL, wallPose } from './wallScene';

const rareSave = (): RareSave => ({ rareSeen: [], rareOwned: [], rareOn: {} });

describe('şansla çıkan özel görünüşler', () => {
  it('her formun en az bir özel görünüşü vardır, Pençe Devi’nin çeşidi en çoktur', () => {
    for (const id of FORM_IDS) expect(raresOf(id).length, id).toBeGreaterThan(0);
    for (const id of FORM_IDS) if (id !== 'pence') expect(raresOf('pence').length).toBeGreaterThan(raresOf(id).length);
    expect(new Set(RARE_SKINS.map((s) => s.id)).size).toBe(RARE_SKINS.length);
  });

  it('parayla satılan kostümlerle karışmaz', () => {
    const sold = new Set(TITAN_SKINS.map((s) => s.id));
    for (const s of RARE_SKINS) expect(sold.has(s.id), s.id).toBe(false);
  });

  it('dönüşümlerin çoğu olağan görünüşle olur; çıkma payı nadirliklerin toplamıdır', () => {
    for (const id of FORM_IDS) {
      const sum = raresOf(id).reduce((n, s) => n + RARITY[s.rarity].chance, 0);
      expect(sum).toBeLessThan(0.55);
      expect(rollRare(id, sum - 1e-6)).not.toBeNull();
      expect(rollRare(id, sum + 1e-6)).toBeNull();
    }
    expect(RARITY.efsane.chance).toBeLessThan(RARITY.destansi.chance);
    expect(RARITY.destansi.chance).toBeLessThan(RARITY.nadir.chance);
  });

  it('çıkan görünüş alınmadan seçilemez; alınınca her dönüşümde giyilir', () => {
    const s = rareSave();
    const got = rareFor(s, 'pence', 0)!;
    expect(got.form).toBe('pence');
    expect(s.rareSeen).toEqual([got.id]);
    expect(toggleRare(s, got.id)).toBe('locked');
    expect(rareFor(s, 'pence', 0.999)).toBeNull();
    expect(claimRare(s, got.id)).toBe(true);
    expect(claimRare(s, got.id)).toBe(false);
    expect(toggleRare(s, got.id)).toBe('on');
    expect(rareFor(s, 'pence', 0.999)).toBe(got);
    expect(rareFor(s, 'ofke', 0.999)).toBeNull();
    expect(toggleRare(s, got.id)).toBe('off');
    expect(rareFor(s, 'pence', 0.999)).toBeNull();
  });

  it('kayıtta alınmamış görünüş giyili sayılmaz', () => {
    const a = RARE_SKINS[0];
    const b = RARE_SKINS[1];
    const s = sanitizeSave({ ...newSave(), rareOwned: [a.id, 'yok'], rareSeen: [b.id, 7], rareOn: { [a.form]: b.id } } as never);
    expect(s.rareOwned).toEqual([a.id]);
    expect(s.rareSeen).toEqual([a.id, b.id]);
    expect(s.rareOn).toEqual({});
    expect(sanitizeSave({ ...newSave(), rareOwned: [a.id], rareOn: { [a.form]: a.id } } as never).rareOn).toEqual({ [a.form]: a.id });
  });
});

describe('boy ve özel güç', () => {
  it('her formun kendi boy aralığı ve özel gücü vardır', () => {
    for (const id of FORM_IDS) {
      const t = FORM_TRAITS[id];
      expect(t.size[0], id).toBeLessThan(1.001);
      expect(t.size[1], id).toBeGreaterThan(1);
      expect(t.special.cost).toBeGreaterThan(0);
    }
    expect(new Set(FORM_IDS.map((id) => FORM_TRAITS[id].special.name)).size).toBe(FORM_IDS.length);
  });

  it('zar boyu aralığın içinde tutar', () => {
    expect(rollSize([0.8, 1.2], 0)).toBeCloseTo(0.8);
    expect(rollSize([0.8, 1.2], 1)).toBeCloseTo(1.2);
    expect(rollSize([0.8, 1.2], 0, 1)).toBeCloseTo(1);
  });

  it('iri olan sert vurur, ufak olan hızlıdır', () => {
    const d = FORMS.pence;
    const big = scaleDef(d, 1.2);
    const small = scaleDef(d, 0.8);
    expect(big.height).toBeCloseTo(d.height * 1.2);
    expect(big.punch.dmg).toBeGreaterThan(d.punch.dmg);
    expect(big.speed).toBeLessThan(d.speed);
    expect(small.speed).toBeGreaterThan(d.speed);
    expect(scaleDef(d, 1)).toBe(d);
  });

  it('uzun saçlı Ulu Dev oynanabilir formların en büyüğüdür', () => {
    for (const id of FORM_IDS) if (id !== 'ulu') expect(FORMS.ulu.height).toBeGreaterThan(FORMS[id].height * FORM_TRAITS[id].size[1]);
  });
});

describe('dev ustalığı', () => {
  const fresh = (): MasterySave => ({ mastery: {}, powers: {} });

  it('ısırık yumruktan çok puan verir; puan arttıkça darbeler sertleşir', () => {
    expect(MASTERY_GAIN.bite).toBeGreaterThan(MASTERY_GAIN.punch);
    expect(MASTERY_GAIN.power).toBeGreaterThan(MASTERY_GAIN.punch);
    expect(masteryMult(0)).toBe(1);
    expect(masteryMult(masteryNeed(5))).toBeGreaterThan(masteryMult(masteryNeed(4)));
    expect(masteryLevel(masteryNeed(3) - 1)).toBe(2);
    expect(masteryLevel(1e9)).toBe(MAX_MASTERY);
  });

  it('her devin ustalığı ayrıdır ve seviye atlayınca güç puanı gelir', () => {
    const s = fresh();
    expect(addMastery(s, 'pence', masteryNeed(2))).toBe(2);
    expect(powerPoints(s, 'pence')).toBe(2);
    expect(powerPoints(s, 'ofke')).toBe(0);
    addMastery(s, 'pence', 1e9);
    expect(s.mastery.pence).toBe(masteryNeed(MAX_MASTERY));
  });

  it('güç puan ve önceki güç ister; açılınca puanı harcar', () => {
    const s = fresh();
    addMastery(s, 'pence', masteryNeed(3));
    expect(canUnlock(s, 'pence', 'q')).toBe(false);
    expect(unlockPower(s, 'pence', 'vur')).toBe(true);
    expect(unlockPower(s, 'pence', 'vur')).toBe(false);
    expect(unlockPower(s, 'pence', 'q')).toBe(true);
    expect(powerPoints(s, 'pence')).toBe(0);
    expect(unlockPower(s, 'pence', 'deri')).toBe(false);
  });

  it('en yüksek ustalıkta bütün güçler açılabilir', () => {
    expect(POWER_NODES.reduce((n, id) => n + POWERS[id].cost, 0)).toBeLessThanOrEqual(MAX_MASTERY);
  });

  it('ustalaşılmış güç daha kuvvetli ve daha sıktır', () => {
    const a = FORM_TRAITS.pence.special;
    const b = upgradeAbility(a);
    expect(b.cd).toBeLessThan(a.cd);
    expect('dmg' in a && 'dmg' in b && b.dmg > a.dmg).toBe(true);
  });

  it('kayıtta puanı yetmeyen ya da bilinmeyen güç sayılmaz', () => {
    const s = sanitizeMastery({ mastery: { pence: masteryNeed(3), ofke: -5, yok: 99 }, powers: { pence: ['q', 'vur', 'soluk', 'uydurma'], ofke: ['vur'] } }, FORM_IDS);
    expect(s.mastery).toEqual({ pence: masteryNeed(3) });
    expect(hasPower(s, 'pence', 'vur') && hasPower(s, 'pence', 'q')).toBe(true);
    expect(hasPower(s, 'pence', 'soluk')).toBe(false);
    expect(s.powers.ofke).toBeUndefined();
  });
});

describe('nişanlı ense atlayışı', () => {
  it('yarı yarıya tutar', () => {
    let hit = 0;
    for (let i = 0; i < 1000; i++) if (napeHits((i + 0.5) / 1000)) hit++;
    expect(hit).toBe(500);
  });

  it('yalnızca erimindeki yere atlanır', () => {
    expect(canLeapTo(NAPE_LEAP.min - 1)).toBe(false);
    expect(canLeapTo(50)).toBe(true);
    expect(canLeapTo(NAPE_LEAP.max + 1)).toBe(false);
  });

  it('yay hedefin üstüne çıkar, sonra hedefe iner', () => {
    const p = leapPlan(60, 13);
    const path = Array.from({ length: 101 }, (_, i) => leapHeight(0, 9, p.rise, i / 100));
    expect(path[0]).toBe(0);
    expect(path[100]).toBeCloseTo(9);
    const top = path.indexOf(Math.max(...path));
    expect(path[top]).toBeGreaterThan(9 + 8);
    expect(top).toBeGreaterThan(50);
  });

  it('yalnızca çene devlerinde vardır', () => {
    expect(FORM_IDS.filter((id) => FORMS[id].napeLeap).sort()).toEqual(['kanat', 'kapan', 'pence']);
  });
});

describe('sur kırma sahnesi', () => {
  it('eller dayanır, bacak gerilir, sonra tekme iner', () => {
    const press = wallPose(WALL_SCENE.press * 0.95);
    const wind = wallPose(WALL_SCENE.press + WALL_SCENE.wind * 0.98);
    const hit = wallPose(WALL_HIT - 1e-3);
    expect([press.phase, wind.phase, hit.phase, wallPose(WALL_HIT + 0.1).phase]).toEqual(['press', 'wind', 'kick', 'recover']);
    expect(press.arm).toBeLessThan(-1.4);
    expect(press.push).toBeGreaterThan(0.9);
    expect(wind.legR).toBeGreaterThan(1);
    expect(hit.legR).toBeLessThan(-1.3);
  });

  it('duruş sıçramadan akar', () => {
    let last = wallPose(0);
    for (let t = 1 / 60; t < WALL_TOTAL; t += 1 / 60) {
      const p = wallPose(t);
      for (const k of ['arm', 'tilt', 'legL', 'head'] as const) expect(Math.abs(p[k] - last[k]), `${k} ${t.toFixed(2)}`).toBeLessThan(0.36);
      last = p;
    }
  });

  it('dev büyüdükçe surdan daha geride durur', () => {
    expect(standGap(90)).toBeGreaterThan(standGap(45));
  });
});

describe('yeni devler', () => {
  it('Trol Dev kancayı kırar, bütün sıradan devlerden hızlıdır ve kanca 5 saniye gider', () => {
    const t = GIANT_TYPES.troll;
    expect(t.snapsHook).toBe(true);
    expect(CFG.grapple.broken).toBe(5);
    expect(CFG.grapple.snap).toBeLessThan(0.3);
    for (const k of Object.keys(GIANT_TYPES) as (keyof typeof GIANT_TYPES)[]) {
      if (k === 'troll') continue;
      expect(GIANT_TYPES[k].snapsHook ?? false, k).toBe(false);
      expect(t.speed, k).toBeGreaterThan(GIANT_TYPES[k].speed);
    }
  });

  it('çeneli dev, yerde koşan ve uçan anormali vardır; her birinin boyu oynar', () => {
    expect(GIANT_TYPES.flyer.flies!.alt).toBeGreaterThan(15);
    expect(GIANT_TYPES.snapper.crawl).toBe(true);
    for (const k of ['jaw', 'snapper', 'flyer', 'troll'] as const) expect(GIANT_TYPES[k].maxH).toBeGreaterThan(GIANT_TYPES[k].minH);
  });

  it('doğuş olasılıkları bire tamamlanır', () => {
    for (const [zone, table] of Object.entries(SPAWN_TABLES)) expect(table.reduce((n, [, w]) => n + w, 0), zone).toBeCloseTo(1, 5);
  });

  it('yenen patron formunu öğretir; öğrenilen form iğnesiz seçilir', () => {
    expect(BOSSES.ulu.grants).toBe('ulu');
    const m = new TitanMeter({ ...CFG.meter } as never);
    m.setInnate(null);
    expect(m.owns('ulu')).toBe(false);
    expect(m.learn('ulu')).toBe(true);
    expect(m.learn('ulu')).toBe(false);
    m.pick('ulu');
    expect(m.selected).toBe('ulu');
    expect(sanitizeSave({ ...newSave(), learned: ['ulu', 'uydurma'] } as never).learned).toEqual(['ulu']);
  });
});
