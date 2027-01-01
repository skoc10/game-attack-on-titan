import { describe, expect, it } from 'vitest';
import { planBeats } from '../systems/escape';
import { INTROS, ME } from './intros';
import { RAIDS } from './raids';
import { TRIALS } from './trials';

describe('baskın açılışları', () => {
  const ids = [...TRIALS.map((t) => t.id), ...RAIDS.map((r) => r.id)];
  it('her baskının bir açılışı vardır', () => {
    for (const id of ids) expect(INTROS[id], id).toBeDefined();
    expect(Object.keys(INTROS).sort()).toEqual([...ids].sort());
  });
  it('sahnede adı geçen herkes oyuncu listesindedir, olaylar sahne bitmeden ve sırayla olur', () => {
    for (const [id, def] of Object.entries(INTROS)) {
      for (const part of [def.before, def.after]) {
        const names = new Set([ME, ...part.cast.map((c) => c.id)]);
        const total = part.takes.reduce((n, t) => n + t.dur, 0);
        let was = 0;
        for (const a of part.acts) {
          if (a.who) expect(names.has(a.who), `${id}: ${a.who}`).toBe(true);
          expect(a.t, id).toBeGreaterThanOrEqual(was);
          expect(a.t, id).toBeLessThan(total);
          was = a.t;
        }
      }
      expect(def.before.takes.length, id).toBeGreaterThan(0);
      expect(def.after.takes.length, id).toBeGreaterThan(0);
    }
  });
  it('açılışın tamamı yarım dakikayı pek geçmez', () => {
    for (const [id, def] of Object.entries(INTROS)) {
      const scenes = [...def.before.takes, ...def.after.takes].reduce((n, t) => n + t.dur, 0);
      const beats = planBeats(def.run.beats);
      expect(scenes + beats[beats.length - 1].t, id).toBeLessThan(34);
    }
  });
  it('Kız Dev tünelde yalnızca elleriyle yakalamaya çalışır', () => {
    const kiz = INTROS.kiz;
    expect(kiz.where).toBe('tunnel');
    for (const k of Object.values(kiz.run.threats)) expect(k.kind).toBe('hand');
  });
});
