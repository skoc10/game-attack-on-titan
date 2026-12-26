import { describe, expect, it } from 'vitest';
import { KIND, KIND_PHYS, particleKind } from './fxRules';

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
  it('her türün fiziği tanımlı', () => {
    for (const k of Object.values(KIND)) expect(KIND_PHYS[k].size).toBeGreaterThan(0);
  });
});
