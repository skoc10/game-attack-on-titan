import { describe, expect, it } from 'vitest';
import { CFG, outerGate, townCentre } from '../data/config';
import { mulberry32 } from '../core/rng';
import {
  DISTRICTS,
  EDGE,
  HALF_T,
  STORY_VILLAGES,
  districtAt,
  districtHalf,
  districtLots,
  inSafe,
  onRoad,
  placeVillages,
  ringOf,
  spawnable,
  wallDist,
  wallBetween,
  wallPush,
  WALK_IN,
  WALK_OUT,
  wallSolid,
  wallTopAt,
  zoneName,
} from './layout';
import { CASTLE, CIVICS, SMITHS, SMITH_HALF, TOWN_SQUARE, armsSpots, cityLots } from './city';

const W = CFG.world;
const [w0, w1, w2] = W.walls;

describe('kapı kasabaları', () => {
  it('her surun dört yönünde birer kasaba var, adları benzersiz', () => {
    expect(DISTRICTS).toHaveLength(12);
    expect(new Set(DISTRICTS.map((d) => d.name)).size).toBe(12);
    const east = DISTRICTS.find((d) => d.ring === 1 && d.dir === 1)!;
    expect(east.x).toBeCloseTo(townCentre(w1));
    expect(east.z).toBeCloseTo(0);
  });
  it('kasaba surun dışında, ana sura dayanan neredeyse tam bir dairedir', () => {
    for (const d of DISTRICTS) {
      const R = W.walls[d.ring].r;
      // Çevresinin en az beşte dördü kendi surudur; geri kalanı kapının önündeki ana sur parçasıdır.
      expect(districtHalf(d)).toBeGreaterThan(Math.PI * 0.8);
      expect(districtHalf(d)).toBeLessThan(Math.PI);
      // Dairenin sura değdiği iki uç ana surun üstündedir ve kapı kulelerine değmez.
      const a = d.ang + districtHalf(d);
      const ex = d.x + Math.sin(a) * d.r;
      const ez = d.z + Math.cos(a) * d.r;
      expect(Math.hypot(ex, ez)).toBeCloseTo(R, 3);
      expect(Math.min(Math.abs(ex), Math.abs(ez))).toBeGreaterThan(W.gateHalfW + 7 + 10);
    }

    expect(districtAt(0, w1.r + 60)?.name).toBe(w1.towns[0]);
    expect(districtAt(-(w2.r + 100), 0)?.name).toBe(w2.towns[3]);
    expect(districtAt(0, w1.r - 60)).toBeNull(); // surun iç tarafı kasaba değil
    expect(districtAt(w1.r * 0.7, w1.r * 0.7)).toBeNull(); // iki kapı arası
  });
});

describe('bölgeler', () => {
  it('kasabalar kendi surunun içinden sayılır', () => {
    expect(ringOf(0, 0)).toBe(0);
    expect(ringOf(0, w0.r + 40)).toBe(0);
    expect(ringOf(0, outerGate(w0) + 30)).toBe(1);
    expect(ringOf(0, w1.r + 100)).toBe(1);
    expect(ringOf(w1.r * 0.75, w1.r * 0.75)).toBe(2);
    expect(ringOf(0, -(w2.r + 150))).toBe(2);
    expect(ringOf(0, outerGate(w2) + 40)).toBe(3);
  });
  it('Taç Suru kasabaları güvenli bölgedir, devler oraya doğmaz', () => {
    expect(inSafe(w0.r + 50, 0)).toBe(true);
    expect(inSafe(w0.r * 0.8, w0.r * 0.8)).toBe(false);
    expect(spawnable(0, w0.r + 60)).toBe(false);
    expect(spawnable(0, outerGate(w0) + 120)).toBe(true);
    expect(zoneName(0, w0.r + 40)).toContain('Güvenli');
    expect(zoneName(0, w1.r + 50)).toBe(`${w1.towns[0]} Kasabası — ${w1.name}`);
    expect(zoneName(w1.r * 0.75, w1.r * 0.75)).toBe('Kalkan Ormanları');
  });
});

describe('sur gövdesi', () => {
  it('halka surda gövdeye giren dışarı itilir', () => {
    const a = Math.PI / 4;
    const p = { x: Math.sin(a) * (w1.r + 2), z: Math.cos(a) * (w1.r + 2) };
    expect(wallPush(p, 0.5, 0)).toBe(true);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(w1.r + HALF_T + 0.5);
  });
  it('dört yöndeki kapılardan ve kasabanın dış kapısından geçilir', () => {
    for (const [x, z] of [
      [0, w1.r],
      [w1.r, 0],
      [0, -w1.r],
      [-w1.r, 0],
      [0, outerGate(w1)],
      [outerGate(w2), 0],
    ]) {
      const p = { x: x + 1, z };
      expect(wallPush(p, 0.5, 0), `${x},${z}`).toBe(false);
      expect(wallSolid(x, 2, z, 0.3)).toBe(false);
      expect(wallSolid(x, W.gateH + 4, z, 0.3)).toBe(true); // kapı kemeri
    }
  });
  it('kasabanın daire suru da gövdedir; üstünde yürünür', () => {
    const d = DISTRICTS.find((q) => q.ring === 2 && q.dir === 2)!;
    const a = d.ang + 0.6;
    const x = d.x + Math.sin(a) * d.r;
    const z = d.z + Math.cos(a) * d.r;
    expect(wallDist(x, z)).toBeLessThan(0.01);
    expect(wallSolid(x, 5, z, 0.3)).toBe(true);
    expect(wallTopAt(x, z)).toBe(W.wallH);
    const p = { x: d.x + Math.sin(a) * (d.r - 1), z: d.z + Math.cos(a) * (d.r - 1) };
    expect(wallPush(p, 0.5, 0)).toBe(true);
    expect(Math.hypot(p.x - d.x, p.z - d.z)).toBeCloseTo(d.r - HALF_T - 0.5);
  });
  it('sur üstünde korkulukların içine girilmez; dış korkuluğun üstüne zıplayan aşar', () => {
    const a = Math.PI / 4;
    const out = { x: Math.sin(a) * (w1.r + HALF_T - 0.2), z: Math.cos(a) * (w1.r + HALF_T - 0.2) };
    expect(wallPush(out, 0.45, W.wallH)).toBe(true);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(w1.r + WALK_OUT - 0.45);
    const inn = { x: Math.sin(a) * (w1.r - HALF_T + 0.1), z: Math.cos(a) * (w1.r - HALF_T + 0.1) };
    expect(wallPush(inn, 0.45, W.wallH)).toBe(true);
    expect(Math.hypot(inn.x, inn.z)).toBeCloseTo(w1.r + WALK_IN + 0.45);
    const mid = { x: Math.sin(a) * w1.r, z: Math.cos(a) * w1.r };
    expect(wallPush(mid, 0.45, W.wallH)).toBe(false);
    const jump = { x: Math.sin(a) * (w1.r + HALF_T - 0.2), z: Math.cos(a) * (w1.r + HALF_T - 0.2) };
    expect(wallPush(jump, 0.45, W.wallH + 2)).toBe(false);
  });
  it('kapı kemerinden uzun dev kapıdan geçemez', () => {
    const short = { x: 1, z: w1.r };
    expect(wallPush(short, 2, 0, 15)).toBe(false);
    const tall = { x: 1, z: w1.r };
    expect(wallPush(tall, 2, 0, 30)).toBe(true);
  });
  it('surun ardındaki noktaya hat sur gövdesinden geçer; kapıdan ve sur üstünden geçmez', () => {
    const a = Math.PI / 4;
    const o = (r: number) => [Math.sin(a) * r, Math.cos(a) * r] as const;
    const [ox, oz] = o(w1.r + 12);
    const [ix, iz] = o(w1.r - 10);
    expect(wallBetween(ox, oz, ix, iz, 1)).toBe(true);
    expect(wallBetween(ox, oz, ix, iz, W.wallH + 1)).toBe(false);
    expect(wallBetween(0, w1.r + 12, 0, w1.r - 10, 1)).toBe(false); // kapı geçidi
    const [px, pz] = o(w1.r + 30);
    expect(wallBetween(ox, oz, px, pz, 1)).toBe(false); // ikisi de dışarıda
  });
  it('dünyanın kenarından dışarı çıkılmaz', () => {
    const p = { x: EDGE + 50, z: 0 };
    expect(wallPush(p, 0.5, 0)).toBe(true);
    expect(p.x).toBeCloseTo(EDGE);
  });
});

describe('köyler ve evler', () => {
  it('köyler her bölgede istenen sayıda, birbirinden, surlardan ve yollardan uzak', () => {
    const v = placeVillages(mulberry32(20261113));
    W.villages.perZone.forEach((n, i) => expect(v.filter((q) => q.zone === i + 1)).toHaveLength(n));
    for (const a of v) {
      expect(ringOf(a.x, a.z)).toBe(a.zone);
      expect(wallDist(a.x, a.z)).toBeGreaterThan(90);
      expect(onRoad(a.x, a.z, 70)).toBe(false);
      expect(districtAt(a.x, a.z)).toBeNull();
      for (const b of v) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(W.villages.spacing);
    }
  });
  it('kasaba evleri dairenin içinde, surlardan, caddeden ve ortadaki demirci meydanından uzak', () => {
    const rng = mulberry32(5);
    for (const d of DISTRICTS) {
      const lots = districtLots(d, rng);
      expect(lots.length, d.name).toBeGreaterThan(40);
      for (const l of lots) expect(Math.hypot(l.x - d.x, l.z - d.z)).toBeGreaterThan(TOWN_SQUARE);
      for (const l of lots) {
        for (const [cx, cz] of [
          [l.x - l.w / 2, l.z - l.d / 2],
          [l.x + l.w / 2, l.z - l.d / 2],
          [l.x - l.w / 2, l.z + l.d / 2],
          [l.x + l.w / 2, l.z + l.d / 2],
        ]) {
          expect(districtAt(cx, cz)).toBe(d);
          expect(wallDist(cx, cz)).toBeGreaterThan(HALF_T + 4);
          expect(onRoad(cx, cz, 12)).toBe(false);
        }
      }
    }
  });
});

describe('büyük şehir', () => {
  const R = w0.r;
  const lots = cityLots(mulberry32(3));

  it('surun içi evlerle doludur; caddeler, şato meydanı, kamu yapıları ve doğuş alanı boştur', () => {
    expect(lots.length).toBeGreaterThan(700);
    for (const l of lots) {
      // Evler dünyaya konurken 1,28 kat büyütülür.
      const hw = l.w * 0.64;
      const hd = l.d * 0.64;
      const r = Math.hypot(l.x, l.z);
      expect(r + Math.hypot(hw, hd)).toBeLessThan(R - HALF_T - 10);
      expect(r - Math.hypot(hw, hd)).toBeGreaterThan(CASTLE.plaza - 1);
      expect(Math.min(Math.abs(l.x) - hw, Math.abs(l.z) - hd)).toBeGreaterThan(12);
      for (const c of CIVICS) expect(Math.abs(l.x - c.x) > c.w / 2 + hw || Math.abs(l.z - c.z) > c.d / 2 + hd).toBe(true);
      for (const s of SMITHS) expect(Math.abs(l.x - s.x) > SMITH_HALF + hw || Math.abs(l.z - s.z) > SMITH_HALF + hd).toBe(true);
      const sp = CFG.player.spawn;
      expect(Math.hypot(l.x - sp.x, l.z - sp.z)).toBeGreaterThan(24);
    }
  });

  it('şehirde birkaç, her kapı kasabasının tam ortasında bir demirci vardır; kasabalarda şato yoktur', () => {
    expect(SMITHS.filter((s) => Math.hypot(s.x, s.z) < R).length).toBeGreaterThanOrEqual(4);
    for (const d of DISTRICTS) {
      const own = SMITHS.filter((s) => Math.hypot(s.x - d.x, s.z - d.z) < d.r);
      expect(own, d.name).toHaveLength(1);
      expect(Math.hypot(own[0].x - d.x, own[0].z - d.z)).toBeLessThan(TOWN_SQUARE);
      expect(onRoad(own[0].x, own[0].z, 8)).toBe(false);
    }
    expect(Math.hypot(CASTLE.x, CASTLE.z)).toBe(0);
  });

  it('kılıç ikmali şatoda, her demircide ve sur kapılarındadır; hiçbiri surun gövdesinde değildir', () => {
    const spots = armsSpots();
    expect(spots.filter((s) => s.name === CASTLE.name)).toHaveLength(2);
    for (const s of SMITHS) expect(spots.some((q) => Math.hypot(q.x - s.x, q.z - s.z) < 12)).toBe(true);
    for (const s of spots) expect(wallDist(s.x, s.z)).toBeGreaterThan(HALF_T + 4);
  });

  it('hikâye köyleri köyler arasındadır ve yerleri sabittir', () => {
    const v = placeVillages(mulberry32(1));
    for (const [id, s] of Object.entries(STORY_VILLAGES)) {
      const q = v.find((x) => x.id === id)!;
      expect([q.x, q.z, q.zone]).toEqual([s.x, s.z, s.zone]);
      expect(ringOf(s.x, s.z)).toBe(s.zone);
      expect(wallDist(s.x, s.z)).toBeGreaterThan(90);
    }
  });
});
