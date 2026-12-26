import { describe, expect, it } from 'vitest';
import { BLOOD, KIND, KIND_PHYS, particleKind, stainFade } from './fxRules';

describe('parçacık türleri', () => {
  it('kan: koyu ya da düşen kırmızı; öfke ve fişek kırmızısı ışık saçar', () => {
    expect(particleKind(0xc8201a, -14)).toBe(KIND.blood);
    expect(particleKind(0xff4a3a, -16)).toBe(KIND.blood);
    expect(particleKind(0xff5a4a, 0)).toBe(KIND.blood);
    expect(particleKind(0xff3a2a, 0)).toBe(KIND.spark);
    expect(particleKind(0xff4030, 0)).toBe(KIND.spark);
  });
  it('toz ve buhar duman, düşen soluk parça moloz olur', () => {
    expect(particleKind(0xa39a86, 0)).toBe(KIND.smoke);
    expect(particleKind(0x8c8272, -6)).toBe(KIND.chunk);
    expect(particleKind(0xcfe4ee, 0)).toBe(KIND.smoke);
    expect(particleKind(0xffffff, 6, 2.4)).toBe(KIND.smoke);
  });
  it('yükselen iri turuncu alev, küçük sarı kıvılcımdır', () => {
    expect(particleKind(0xffb04a, 4, 3)).toBe(KIND.flame);
    expect(particleKind(0xffd27a, 0)).toBe(KIND.spark);
    expect(particleKind(0xfff0b0, 0)).toBe(KIND.spark);
  });
  it('kan 2–3 saniyede buharlaşır: önce durur, sonra kesintisiz azalıp biter', () => {
    expect(BLOOD.min).toBeGreaterThanOrEqual(2);
    expect(BLOOD.max).toBeLessThanOrEqual(3);
    for (const life of [BLOOD.min, BLOOD.max]) {
      expect(stainFade(true, life * 0.3, life)).toBe(1);
      expect(stainFade(true, life * 0.6, life)).toBeLessThan(0.7);
      expect(stainFade(true, life, life)).toBe(0);
    }
  });
  it('yanık ve çatlak son 8 saniyeye kadar solmaz', () => {
    expect(stainFade(false, 50, 60)).toBe(1);
    expect(stainFade(false, 56, 60)).toBe(0.5);
  });
  it('her türün fiziği tanımlı', () => {
    for (const k of Object.values(KIND)) expect(KIND_PHYS[k].size).toBeGreaterThan(0);
  });
});
