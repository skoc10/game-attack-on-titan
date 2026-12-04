import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { rollContent } from '../world/crates';
import { addSargi, gainGear, gainHood, newInv, sanitizeInv, sightMult, takeSargi, toggleHood, toggleGear } from './inventory';
import { newSave, sanitizeSave } from './progression';

describe('çanta', () => {
  it('sargılar üst sınıra kadar birikir, sığmayan geri döner', () => {
    const inv = newInv();
    expect(addSargi(inv, 2)).toBe(2);
    expect(addSargi(inv, 5)).toBe(CFG.inv.sargiMax - 2);
    expect(inv.sargi).toBe(CFG.inv.sargiMax);
    expect(takeSargi(inv)).toBe(true);
    expect(inv.sargi).toBe(CFG.inv.sargiMax - 1);
    inv.sargi = 0;
    expect(takeSargi(inv)).toBe(false);
  });

  it('ilk kapşon çantaya girer ve giyilir; ikincisi yedektir', () => {
    const inv = newInv();
    expect(toggleHood(inv)).toBe(false);
    expect(gainHood(inv)).toBe('new');
    expect(inv.wear).toBe(true);
    expect(gainHood(inv)).toBe('spare');
    expect(toggleHood(inv)).toBe(true);
    expect(inv.wear).toBe(false);
    expect(toggleHood(inv)).toBe(true);
    expect(inv.wear).toBe(true);
  });

  it('kapşon devlerin fark etme mesafesini kısaltır; dev formunda ve saldırıdan sonra işe yaramaz', () => {
    expect(sightMult({ wearing: true, titan: false, revealed: false })).toBe(CFG.hood.sight);
    expect(CFG.hood.sight).toBeLessThan(1);
    expect(CFG.hood.sight).toBeGreaterThan(0);
    expect(sightMult({ wearing: false, titan: false, revealed: false })).toBe(1);
    expect(sightMult({ wearing: true, titan: true, revealed: false })).toBe(1);
    expect(sightMult({ wearing: true, titan: false, revealed: true })).toBe(1);
  });

  it('teçhizat sandığı önce olmayan gözlüğü ya da atkıyı verir ve takar; ikisi de varsa yedektir', () => {
    const inv = newInv();
    expect(gainGear(inv, 0.2)).toBe('glasses');
    expect(inv.glasses && inv.wearGlasses).toBe(true);
    expect(gainGear(inv, 0.2)).toBe('scarf');
    expect(inv.scarf && inv.wearScarf).toBe(true);
    expect(gainGear(inv, 0.2)).toBeNull();
    const other = newInv();
    expect(gainGear(other, 0.8)).toBe('scarf');
    expect(gainGear(other, 0.8)).toBe('glasses');
  });

  it('teçhizat sandığı hem kırda hem köyde, kapşondan sık çıkar', () => {
    for (const village of [false, true]) {
      let n = 0;
      for (let i = 0; i < 1000; i++) if (rollContent((i + 0.5) / 1000, village) === 'gear') n++;
      expect(n).toBeGreaterThan(50);
      expect(n).toBeLessThan(120);
    }
  });

  it('kapşon sandığı nadirdir ama hem kırda hem köyde çıkar', () => {
    for (const village of [false, true]) {
      let n = 0;
      for (let i = 0; i < 1000; i++) if (rollContent((i + 0.5) / 1000, village) === 'hood') n++;
      expect(n).toBeGreaterThan(0);
      expect(n).toBeLessThan(80);
    }
  });

  it('kayda yazılır; bozuk değerler düzeltilir, eski kayıtta boş çanta olur', () => {
    const s = newSave();
    gainHood(s.inv);
    addSargi(s.inv, 2);
    const back = sanitizeSave(JSON.parse(JSON.stringify(s)));
    expect(back.inv).toEqual({ ...newInv(), hood: true, wear: true, sargi: 2 });
    expect(sanitizeSave({ level: 3 }).inv).toEqual(newInv());
    expect(sanitizeInv({ hood: false, wear: true, sargi: 99 })).toEqual({ ...newInv(), hood: false, wear: false, sargi: CFG.inv.sargiMax });
    // Gözlük ve atkı: ancak varsa takılı olabilir.
    expect(sanitizeInv({ glasses: false, wearGlasses: true, scarf: true, wearScarf: true })).toMatchObject({ glasses: false, wearGlasses: false, scarf: true, wearScarf: true });
  });
});

describe('takılan eşyalar', () => {
  it('gözlük ve atkı ancak varsa takılır ya da çıkarılır', () => {
    const inv = newInv();
    expect(toggleGear(inv, 'glasses')).toBe(false);
    inv.glasses = true;
    expect(toggleGear(inv, 'glasses')).toBe(true);
    expect(inv.wearGlasses).toBe(true);
    expect(toggleGear(inv, 'glasses')).toBe(true);
    expect(inv.wearGlasses).toBe(false);
    expect(toggleGear(inv, 'scarf')).toBe(false);
  });
});
