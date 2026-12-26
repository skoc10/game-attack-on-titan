import { describe, expect, it } from 'vitest';
import { gaitCycle, gaitPose, runAmount, splitLean, stepIndex, strideLength } from './gait';

const TAU = Math.PI * 2;

/** Sol ayak tabanının kalçaya göre öndeki yeri (birim boyda). */
function footZ(p: ReturnType<typeof gaitPose>) {
  return -(0.245 * Math.sin(p.legL) + 0.215 * Math.sin(p.legL + p.kneeL));
}

describe('insan yürüyüşü', () => {
  it('iki bacak yarım döngü arayla aynı hareketi yapar', () => {
    for (let i = 0; i < 12; i++) {
      const a = gaitPose((i / 12) * TAU, 0.4);
      const b = gaitPose((i / 12) * TAU + Math.PI, 0.4);
      expect(a.legL).toBeCloseTo(b.legR, 6);
      expect(a.kneeL).toBeCloseTo(b.kneeR, 6);
      expect(a.armL).toBeCloseTo(b.armR, 6);
    }
  });
  it('döngü kesintisizdir', () => {
    for (const run of [0, 0.5, 1]) {
      let prev = gaitPose(0, run);
      for (let i = 1; i <= 240; i++) {
        const q = gaitPose((i / 240) * TAU, run);
        expect(Math.abs(q.legL - prev.legL)).toBeLessThan(0.06);
        expect(Math.abs(q.kneeL - prev.kneeL)).toBeLessThan(0.1);
        expect(Math.abs(q.y - prev.y)).toBeLessThan(0.012);
        prev = q;
      }
    }
  });
  it('basan ayak yerde kaymaz: geriye gidişi gövdenin ilerleyişine yakındır', () => {
    // Sol ayak 0,1 ile 0,45 arasında yerdedir (yürüyüş).
    const at = (c: number) => footZ(gaitPose((c - 0.25) * TAU, 0));
    const back = at(0.1) - at(0.45);
    const speed = 0.62 * Math.sqrt(9.81 * 0.5 * 1.8);
    const body = (strideLength(speed, 1.8) / 1.8) * 0.35;
    expect(back / body).toBeGreaterThan(0.8);
    expect(back / body).toBeLessThan(1.3);
  });
  it('sol topuk 3π/2 evresinde yere değer ve adım sayısı o an artar', () => {
    expect(gaitCycle(Math.PI * 1.5)).toBeCloseTo(0, 6);
    expect(gaitCycle(Math.PI * 0.5, true)).toBeCloseTo(0, 6);
    expect(stepIndex(Math.PI * 1.5 + 0.01) - stepIndex(Math.PI * 1.5 - 0.01)).toBe(1);
    expect(Math.abs(stepIndex(Math.PI * 1.5 + 0.01) % 2)).toBe(1);
  });
  it('dev, insanın koştuğu hızda yürür', () => {
    expect(runAmount(5, 1.8)).toBeGreaterThan(0.9);
    expect(runAmount(5, 15)).toBeLessThan(0.05);
  });
  it('hafif eğilme belden, yatma bütün gövdeden yapılır', () => {
    expect(splitLean(0.3).chest).toBeGreaterThan(splitLean(0.3).hip);
    expect(splitLean(1.5)).toEqual({ hip: 1.5, chest: 0 });
  });
});
