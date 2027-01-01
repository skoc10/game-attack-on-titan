import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../core/rng';
import { DODGE, ESCAPE, EscapeRun, hurtHp, planBeats, runTime, type DodgeKey, type EscapeEvent } from './escape';

/** Koşuyu sonuna dek oynatır: `press` ekrandaki tuşa göre ne basılacağını söyler. */
function play(run: EscapeRun, press: (want: DodgeKey) => DodgeKey | null) {
  const ev: EscapeEvent[] = [];
  for (let k = 0; k < 6000 && !run.over; k++) {
    const p = run.prompt;
    ev.push(...run.tick(1 / 60, p && p.answer === null ? press(p.key) : null));
  }
  return ev;
}

describe('kaçış koşusu', () => {
  it('ilk üç tehlikede her yön bir kez gelir, aynı yön üst üste üç kez gelmez', () => {
    for (let seed = 1; seed < 60; seed++) {
      const b = planBeats(9, mulberry32(seed));
      expect(new Set(b.slice(0, 3).map((x) => x.side)).size).toBe(3);
      for (let i = 2; i < b.length; i++) expect(b[i].side === b[i - 1].side && b[i].side === b[i - 2].side).toBe(false);
    }
  });

  it('tuşlar üst üste binmez ve süreleri kısalarak gider', () => {
    const b = planBeats(8, mulberry32(3));
    for (let i = 1; i < b.length; i++) {
      expect(b[i].t - b[i].lead).toBeGreaterThan(b[i - 1].t + 0.3);
      expect(b[i].lead).toBeLessThan(b[i - 1].lead);
    }
    expect(b[0].t - b[0].lead).toBeGreaterThan(1);
  });

  it('soldan gelene D, sağdan gelene A, yukarıdan gelene S kurtarır', () => {
    expect(DODGE).toEqual({ left: 'D', right: 'A', top: 'S' });
    const run = new EscapeRun(planBeats(6, mulberry32(5)));
    const ev = play(run, (k) => k);
    expect(run.misses).toBe(0);
    expect(ev.filter((e) => e.type === 'impact' && e.ok)).toHaveLength(6);
    expect(ev.at(-1)).toEqual({ type: 'done' });
    expect(run.t).toBeGreaterThanOrEqual(runTime(run.beats));
  });

  it('yanlış ya da hiç basılmayan tuş isabettir; üçüncüsünde yakalanılır', () => {
    for (const press of [(k: DodgeKey): DodgeKey => (k === 'A' ? 'D' : 'A'), () => null]) {
      const run = new EscapeRun(planBeats(8, mulberry32(7)));
      const ev = play(run, press);
      expect(run.misses).toBe(ESCAPE.caught);
      expect(ev.at(-1)).toEqual({ type: 'caught' });
    }
  });

  it('erken basılan tuş sayılmaz, ilk basıştan sonrası da değiştirilemez', () => {
    const run = new EscapeRun([{ t: 2, s: 20, side: 'top', lead: 1 }]);
    expect(run.tick(0.5, 'A')).toEqual([]);
    expect(run.tick(0.6, null)).toEqual([{ type: 'warn', i: 0 }]);
    expect(run.tick(0.1, 'S')).toEqual([{ type: 'answer', i: 0, ok: true }]);
    expect(run.tick(0.1, 'D')).toEqual([]);
    expect(run.tick(1, null)).toContainEqual({ type: 'impact', i: 0, ok: true });
  });

  it('açılışta avcı ölmez', () => {
    let hp = 100;
    for (let i = 0; i < 10; i++) hp = hurtHp(hp, 100);
    expect(hp).toBe(100 * ESCAPE.floor);
    // Zaten az canı olanın canı artmaz.
    expect(hurtHp(20, 100)).toBe(20);
  });
});
