import { describe, expect, it } from 'vitest';
import { PACKS, TRIALS, TRIAL_POWER } from '../data/trials';
import { newSave, sanitizeSave } from './progression';
import { betterBest, chestCount, gradeOf, rollChest, sanitizeTrials, trialReward, trialScore } from './trialRules';

const def = { base: 1000, par: 100, coins: 500, xp: 400 };

describe('büyük baskınlar', () => {
  it('zorluk sırasıyla dizilir: en kolay sürü, en zor Hücum Devi', () => {
    expect(TRIALS.map((t) => t.diff)).toEqual([1, 2, 3, 4, 5]);
    expect(TRIALS[0].id).toBe('suru');
    expect(TRIALS[TRIALS.length - 1].id).toBe('ofke');
    // Zorlaştıkça tam puan ve ödül artar.
    for (let i = 1; i < TRIALS.length; i++) {
      expect(TRIALS[i].base).toBeGreaterThan(TRIALS[i - 1].base);
      expect(TRIALS[i].coins).toBeGreaterThan(TRIALS[i - 1].coins);
    }
  });

  it('sürü baskını üç sürüdür, her sürüde 2–3 dev vardır', () => {
    expect(PACKS).toHaveLength(3);
    for (const p of PACKS) expect(p.length === 2 || p.length === 3).toBe(true);
  });

  it('baskın devleri olağandan güçlüdür; en güçlüsü Hücum Devi baskınındaki', () => {
    for (const p of Object.values(TRIAL_POWER)) {
      expect(p.hp).toBeGreaterThan(1);
      expect(p.dmg).toBeGreaterThan(1);
    }
    expect(TRIAL_POWER.ofke.hp).toBeGreaterThan(TRIAL_POWER.kiz.hp);
    // Dönüşümcüler olağanın en az iki buçuk katı canlıdır.
    for (const k of ['kiz', 'kizHucum', 'zirhli', 'ofke'] as const) expect(TRIAL_POWER[k].hp).toBeGreaterThanOrEqual(2.5);
  });

  it('hedef sürede, düşmeden ve hasarsız bitiren tam puan alır', () => {
    expect(trialScore(def, { time: 80, deaths: 0, integrity: 1 })).toBe(1000);
    expect(gradeOf(1000, 1000)).toBe('S');
  });

  it('yavaşlık, düşüş ve hasar puanı düşürür', () => {
    const full = trialScore(def, { time: 100, deaths: 0, integrity: 1 });
    expect(trialScore(def, { time: 200, deaths: 0, integrity: 1 })).toBeLessThan(full);
    expect(trialScore(def, { time: 100, deaths: 1, integrity: 1 })).toBe(full - 120);
    expect(trialScore(def, { time: 100, deaths: 0, integrity: 0.5 })).toBe(full - 125);
    // Ne kadar kötü olursa olsun en az %10.
    expect(trialScore(def, { time: 9999, deaths: 9, integrity: 0 })).toBe(100);
  });

  it('derece puan oranına göre verilir; iyi derece daha çok sandık getirir', () => {
    expect(gradeOf(900, 1000)).toBe('S');
    expect(gradeOf(720, 1000)).toBe('A');
    expect(gradeOf(500, 1000)).toBe('B');
    expect(gradeOf(499, 1000)).toBe('C');
    expect(chestCount('S')).toBe(3);
    expect(chestCount('A')).toBe(2);
    expect(chestCount('B')).toBe(1);
    expect(chestCount('C')).toBe(1);
  });

  it('ödül puan oranı kadardır', () => {
    expect(trialReward(def, 1000)).toEqual({ coins: 500, xp: 400 });
    expect(trialReward(def, 500)).toEqual({ coins: 250, xp: 200 });
  });

  it('sandıktan eşya çıkar: tahtadan iki, demirden üç, altından iğneyle birlikte dört çeşit', () => {
    let seed = 1;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let k = 0; k < 30; k++) {
      const wood = rollChest(0, rng);
      expect(wood).toHaveLength(2);
      expect(wood.some((l) => l.kind === 'needle')).toBe(false);
      expect(rollChest(1, rng)).toHaveLength(3);
      const gold = rollChest(2, rng);
      expect(gold).toHaveLength(4);
      expect(gold.filter((l) => l.kind === 'needle')).toHaveLength(1);
      // Aynı eşya iki kez çıkmaz.
      for (const c of [wood, gold]) expect(new Set(c.map((l) => l.kind)).size).toBe(c.length);
    }
    // rng 1'e çok yakın olsa da taşmaz.
    expect(rollChest(2, () => 0.999999)).toHaveLength(4);
  });

  it('altın sandık tahta sandıktan daha çok verir', () => {
    const first = () => 0;
    const w = rollChest(0, first)[0];
    const g = rollChest(2, first)[1];
    expect(w.kind).toBe('spear');
    expect(g.kind).toBe('spear');
    expect(g.n).toBeGreaterThan(w.n);
  });

  it('en iyi sonuç yalnızca daha yüksek puanla değişir', () => {
    const a = { score: 800, grade: 'A' as const, time: 100 };
    const b = { score: 600, grade: 'B' as const, time: 60 };
    expect(betterBest(undefined, b)).toBe(b);
    expect(betterBest(a, b)).toBe(a);
    expect(betterBest(b, a)).toBe(a);
  });

  it('kayıt: yeni kayıtta sandık yok; bozuk veri temizlenir, sağlam veri korunur', () => {
    expect(newSave().trials).toEqual({ best: {}, chests: [0, 0, 0] });
    expect(sanitizeTrials(null)).toEqual({ best: {}, chests: [0, 0, 0] });
    const t = sanitizeTrials({ chests: [2, -4, 'x'], best: { suru: { score: 900, grade: 'S', time: 80 }, yok: { score: 5 }, kiz: { score: 0, grade: 'Z' } } });
    expect(t.chests).toEqual([2, 0, 0]);
    expect(t.best).toEqual({ suru: { score: 900, grade: 'S', time: 80 } });
    const s = sanitizeSave({ trials: { chests: [1, 2, 3], best: {} } });
    expect(s.trials.chests).toEqual([1, 2, 3]);
    expect(sanitizeSave({}).trials.chests).toEqual([0, 0, 0]);
  });
});
