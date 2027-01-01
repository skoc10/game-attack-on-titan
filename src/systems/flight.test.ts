import { describe, expect, it } from 'vitest';
import { FLIGHT, ropeWave, rush, shotTime, shotWeight, takeoffShot } from './flight';

describe('kancayla uçuşun görüntüsü', () => {
  const base = { grounded: true, since: 99, foe: Infinity, dist: 60 };
  it('kalkış çekimi sık sık ve dövüşün ortasında gelmez', () => {
    expect(takeoffShot(base)).toBe(true);
    expect(takeoffShot({ ...base, since: FLIGHT.groundGap - 0.1 })).toBe(false);
    expect(takeoffShot({ ...base, grounded: false, since: FLIGHT.groundGap + 1 })).toBe(false);
    expect(takeoffShot({ ...base, grounded: false, since: FLIGHT.airGap })).toBe(true);
    expect(takeoffShot({ ...base, foe: FLIGHT.foe - 1 })).toBe(false);
    expect(takeoffShot({ ...base, dist: FLIGHT.minDist - 1 })).toBe(false);
  });
  it('zaman başta ağırlaşır, çekim bitince olağan hızda akar', () => {
    expect(shotTime(0)).toBeCloseTo(FLIGHT.slow);
    expect(shotTime(FLIGHT.shot)).toBe(1);
    expect(shotTime(-1)).toBe(1);
    expect(shotTime(FLIGHT.shot - 0.05)).toBeCloseTo(1);
  });
  it('kamera çekimden oyuncuya kesintisiz döner', () => {
    expect(shotWeight(0)).toBe(1);
    expect(shotWeight(FLIGHT.shot - FLIGHT.back)).toBe(1);
    let was = 1;
    for (let t = 0; t <= FLIGHT.shot; t += 0.01) {
      const w = shotWeight(t);
      expect(w).toBeLessThanOrEqual(was + 1e-9);
      expect(was - w).toBeLessThan(0.06);
      was = w;
    }
    expect(shotWeight(FLIGHT.shot)).toBe(0);
  });
  it('hız hissi yürürken yoktur, tam hızda doruktadır', () => {
    expect(rush(8)).toBe(0);
    expect(rush(30)).toBeGreaterThan(0.2);
    expect(rush(60)).toBe(1);
  });
  it('tel iki ucundan tutuludur, gerildikçe durulur', () => {
    expect(ropeWave(0, 0.05, 60)).toBeCloseTo(0);
    expect(ropeWave(1, 0.05, 60)).toBeCloseTo(0);
    const worst = (age: number) => Math.max(...Array.from({ length: 50 }, (_, i) => Math.abs(ropeWave(i / 49, age, 60))));
    expect(worst(0.05)).toBeGreaterThan(0.3);
    expect(worst(1)).toBeLessThan(0.01);
  });
});
