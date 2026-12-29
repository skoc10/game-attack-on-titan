import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { mulberry32 } from '../core/rng';
import { addItem, newInv, sanitizeInv } from './inventory';
import { newSave, sanitizeSave, WORLD_VERSION } from './progression';
import { swordBars, swordEdges, swordsLeft, wearSwords } from './swords';
import { heat, huntSpots, LOOT_IDS, newTreasure, pickSite, rollLoot, sanitizeTreasure, type TreasureSite } from './treasure';

const M = CFG.blade.max;

describe('üç kılıç', () => {
  it('kılıç bitince kırılır, belden sıradaki çekilir; üçüncü de kırılınca elde kılıç kalmaz', () => {
    const s = { edge: M, spare: CFG.blade.count - 1 };
    expect(CFG.blade.count).toBe(3);
    expect(wearSwords(s, M, M - 1)).toBe(0);
    expect(s).toEqual({ edge: 1, spare: 2 });
    expect(wearSwords(s, M)).toBe(1);
    expect(s).toEqual({ edge: M, spare: 1 });
    expect(wearSwords(s, M, M)).toBe(1);
    expect(swordsLeft(s)).toBe(1);
    expect(wearSwords(s, M, M)).toBe(1);
    expect(s).toEqual({ edge: 0, spare: 0 });
    expect(swordsLeft(s)).toBe(0);
    expect(wearSwords(s, M)).toBe(0);
  });

  it('büyük bedel iki kılıca bölünür', () => {
    const s = { edge: 2, spare: 1 };
    expect(wearSwords(s, M, 4)).toBe(1);
    expect(s).toEqual({ edge: M - 2, spare: 0 });
    expect(swordEdges({ edge: 3, spare: 2 }, M)).toBe(3 + 2 * M);
  });

  it('göstergede üç kılıç durur', () => {
    expect(swordBars({ edge: M / 2, spare: 1 }, M, 3)).toEqual([0.5, 1, 0]);
    expect(swordBars({ edge: 0, spare: 0 }, M, 3)).toEqual([0, 0, 0]);
  });
});

describe('envanter: bıçak ve harita', () => {
  it('oyuna bıçak ve bir hazine haritasıyla başlanır; eski kayıtlar da bunları alır', () => {
    const inv = newInv();
    expect(inv.knives).toBeGreaterThan(0);
    expect(inv.maps).toBe(1);
    expect(sanitizeInv({ sargi: 1 })).toMatchObject({ sargi: 1, knives: inv.knives, maps: 1 });
    expect(sanitizeInv({ knives: 0, maps: 0 })).toMatchObject({ knives: 0, maps: 0 });
    expect(sanitizeInv({ knives: 999, maps: -4 })).toMatchObject({ knives: CFG.inv.knifeMax, maps: 0 });
  });

  it('çanta dolunca fazlası alınmaz', () => {
    const inv = newInv();
    addItem(inv, 'knives', 100);
    expect(inv.knives).toBe(CFG.inv.knifeMax);
    expect(addItem(inv, 'knives', 1)).toBe(0);
  });
});

describe('hazine', () => {
  const sites: TreasureSite[] = [0, 1, 2, 3].map((id) => ({ id, name: `y${id}`, x: 0, z: 900 + id * 600, zone: id % 3 }));

  it('sandıktan her zaman birbirinden farklı tam üç şey çıkar', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const l = rollLoot(mulberry32(i), i % 3);
      expect(l).toHaveLength(3);
      expect(new Set(l.map((x) => x.id)).size).toBe(3);
      for (const x of l) {
        expect(x.n).toBeGreaterThan(0);
        seen.add(x.id);
      }
    }
    expect([...seen].sort()).toEqual([...LOOT_IDS].sort());
  });

  it('yer: bulunmamış ve makul uzaklıkta; hepsi uzaksa en yakını', () => {
    expect(pickSite(sites, 0, 0, [], 0)!.id).toBe(0);
    expect(pickSite(sites, 0, 0, [0], 0.99)!.id).toBe(1);
    expect(pickSite(sites, 0, -9000, [0], 0.5)!.id).toBe(1);
    expect(pickSite([], 0, 0, [], 0.5)).toBeNull();
  });

  it('üç taş ve sandık yerin yakınında, hep aynı noktadadır', () => {
    const a = huntSpots(sites[0], mulberry32(5));
    expect(a).toEqual(huntSpots(sites[0], mulberry32(5)));
    expect(a.stones).toHaveLength(3);
    for (const s of a.stones) expect(Math.hypot(s.x - sites[0].x, s.z - sites[0].z)).toBeLessThan(CFG.treasure.arrive);
    for (let i = 0; i < 3; i++) expect(Math.hypot(a.stones[i].x - a.stones[(i + 1) % 3].x, a.stones[i].z - a.stones[(i + 1) % 3].z)).toBeGreaterThan(12);
  });

  it('sıcak–soğuk ipucu yaklaştıkça ısınır', () => {
    expect([80, 30, 15, 8, 2].map(heat).map((h) => h.split(' ')[0])).toEqual(['Buz', 'Soğuk', 'Ilık', 'Sıcak', 'Çok']);
  });

  it('kayıt: yarım kalan av sürer, nöbetçi adımı baştan başlar, bozuk kayıt temizlenir', () => {
    const s = newSave();
    s.treasure = { hunt: { site: 4, step: 'stones', lit: [0, 2] }, done: [1, 2], found: 2 };
    expect(sanitizeSave(JSON.parse(JSON.stringify(s))).treasure).toEqual(s.treasure);
    expect(sanitizeTreasure({ hunt: { site: 1, step: 'guard', lit: [] } }).hunt!.step).toBe('go');
    expect(sanitizeTreasure({ hunt: { site: -1 }, done: 'x', found: 'y' })).toEqual(newTreasure());
  });

  it('dünya büyüdü: eski dünyanın doğuş noktaları sıfırlanır, yenininkiler korunur', () => {
    const old = { ...newSave(), camps: [1, 2, 3], camp: 2, world: undefined };
    expect(sanitizeSave(JSON.parse(JSON.stringify(old)))).toMatchObject({ camps: [], camp: -1, world: WORLD_VERSION });
    const now = { ...newSave(), camps: [1, 2, 3], camp: 2 };
    expect(sanitizeSave(JSON.parse(JSON.stringify(now)))).toMatchObject({ camps: [1, 2, 3], camp: 2 });
  });
});
