import { describe, expect, it } from 'vitest';
import { FORM_TRAITS } from '../data/formTraits';
import { FORM_IDS, FORMS } from '../data/titans';
import { wheelHit, wheelRing, wheelSize } from '../ui/formWheel';
import { FUSE, carriedOf, fuse, fuseArmor, fuseHit, lentPowers, lentTraits, nextSet, powerSets, sanitizeFuse, unfuse, type FuseSave } from './fusion';
import { newSave, sanitizeSave } from './progression';

describe('güç aktarımı', () => {
  it('bırakılan devin güçleri alttakine geçer, veren dev bir şey yitirmez', () => {
    const s: FuseSave = {};
    expect(fuse(s, 'koc', 'ofke')).toEqual({ ok: true, had: false, dropped: null });
    expect(carriedOf(s, 'ofke')).toEqual(['koc']);
    expect(carriedOf(s, 'koc')).toEqual([]);
    expect(powerSets(s, 'ofke')).toEqual(['ofke', 'koc']);
  });

  it('kendine aktarılmaz, aynı güç iki kez geçmez, dördüncü güç en eskiyi bırakır', () => {
    const s: FuseSave = {};
    expect(fuse(s, 'ofke', 'ofke').ok).toBe(false);
    fuse(s, 'koc', 'ofke');
    expect(fuse(s, 'koc', 'ofke')).toEqual({ ok: false, had: true, dropped: null });
    fuse(s, 'avci', 'ofke');
    fuse(s, 'pence', 'ofke');
    expect(fuse(s, 'muazzam', 'ofke').dropped).toBe('koc');
    expect(carriedOf(s, 'ofke')).toEqual(['avci', 'pence', 'muazzam']);
    expect(carriedOf(s, 'ofke').length).toBe(FUSE.max);
  });

  it('Tab takımlar arasında döner ve kendi gücüne geri gelir; geri verince yalnızca kendi gücü kalır', () => {
    const s: FuseSave = {};
    fuse(s, 'koc', 'ofke');
    fuse(s, 'kanat', 'ofke');
    expect(nextSet(s, 'ofke', 'ofke')).toBe('koc');
    expect(nextSet(s, 'ofke', 'koc')).toBe('kanat');
    expect(nextSet(s, 'ofke', 'kanat')).toBe('ofke');
    expect(unfuse(s, 'ofke')).toBe(2);
    expect(powerSets(s, 'ofke')).toEqual(['ofke']);
    expect(unfuse(s, 'ofke')).toBe(0);
  });

  it('taşınan her güç darbeyi sertleştirir; zırhlı devin gücü deriyi kalınlaştırır, zayıfınki inceltmez', () => {
    const s: FuseSave = {};
    expect(fuseHit(s, 'ofke')).toBe(1);
    expect(fuseArmor(s, 'ofke')).toBe(FORMS.ofke.armor);
    fuse(s, 'koc', 'ofke');
    expect(fuseHit(s, 'ofke')).toBeCloseTo(1 + FUSE.dmg);
    expect(fuseArmor(s, 'ofke')).toBeLessThan(FORMS.ofke.armor);
    expect(fuseArmor(s, 'ofke')).toBeGreaterThan(FORMS.koc.armor);
    fuse(s, 'ofke', 'koc');
    expect(fuseArmor(s, 'koc')).toBe(FORMS.koc.armor);
  });

  it('her devin gücü başka bir gövdede çalışır: tüfek ve fıçı gibi yüke bağlı güçler geçmez', () => {
    for (const id of FORM_IDS) {
      const p = lentPowers(id);
      for (const a of [p.q, p.e, FORM_TRAITS[id].special]) expect(['shot', 'load']).not.toContain(a.kind);
    }
  });

  it('hücum ruhu, uçuş ve ense atlayışı da geçer; ağır gövdeler uçamaz', () => {
    expect(lentTraits(FORMS.ofke, 'haykiran').onslaught).toBe(FORMS.haykiran.onslaught);
    expect(lentTraits(FORMS.ofke, 'kanat').flight).toBe(FORMS.kanat.flight);
    expect(lentTraits(FORMS.ofke, 'pence').napeLeap).toBe(true);
    expect(lentTraits(FORMS.muazzam, 'kanat').flight).toBeUndefined();
    expect(lentTraits(FORMS.kanat, 'ofke').flight).toBe(FORMS.kanat.flight);
  });

  it('kayıt aktarımları saklar, bozuk olanları atar', () => {
    const s = newSave();
    fuse(s.fused, 'pence', 'ofke');
    fuse(s.fused, 'avci', 'ofke');
    expect(sanitizeSave(JSON.parse(JSON.stringify(s))).fused).toEqual({ ofke: ['pence', 'avci'] });
    expect(sanitizeFuse({ ofke: ['ofke', 'yok', 'koc', 'koc'], hayal: ['koc'], koc: 5 })).toEqual({ ofke: ['koc'] });
    expect(sanitizeFuse(null)).toEqual({});
    expect(sanitizeSave({}).fused).toEqual({});
  });
});

describe('çarkta sürükleme', () => {
  it('her harfin yeri kendisine, orta boşluk ortaya denk gelir; dışarısı hiçbiridir', () => {
    for (const n of [1, 2, 5, 9, 16]) {
      const size = wheelSize(n);
      const r = wheelRing(size);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        expect(wheelHit(n, size, Math.sin(a) * r, -Math.cos(a) * r)).toBe(i);
      }
      expect(wheelHit(n, size, 0, 0)).toBe('mid');
      expect(wheelHit(n, size, size, size)).toBeNull();
    }
  });

  it('harfler üst üste binmez', () => {
    for (let n = 2; n <= FORM_IDS.length; n++) expect(2 * wheelRing(wheelSize(n)) * Math.sin(Math.PI / n)).toBeGreaterThan(56);
  });
});
