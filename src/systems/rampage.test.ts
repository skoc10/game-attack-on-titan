import { describe, expect, it } from 'vitest';
import { CHARACTERS, type CharId } from '../data/characters';
import { FORM_TRAITS } from '../data/formTraits';
import { FORMS } from '../data/titans';
import { BOSSES, GIANT_TYPES } from '../enemies/giantTypes';
import { RAMPAGE, fallStep, pickMove, poundArc, poundHit, poundRadius, type Scene } from './rampage';

const scene = (o: Partial<Scene> = {}): Scene => ({ h: 12, dist: 50, dy: 0, pound: 0, poundReady: false, throwReady: false, tree: false, house: false, ...o });

describe('sıçrayıp çakılma', () => {
  it('yay hedefe iner ve istenen tepeden geçer', () => {
    const g = 30;
    for (const [dx, dz, dy, rise] of [[60, 0, 0, 30], [-20, 45, 6, 20], [10, 10, -8, 12]]) {
      const a = poundArc(dx, dz, dy, rise, g);
      expect(a.vx * a.T).toBeCloseTo(dx, 5);
      expect(a.vz * a.T).toBeCloseTo(dz, 5);
      const top = (a.vy * a.vy) / (2 * g);
      expect(top).toBeGreaterThanOrEqual(rise - 1e-6);
      const down = a.T - a.up;
      expect(top - 0.5 * g * RAMPAGE.plunge * down * down).toBeCloseTo(dy, 4);
    }
  });

  it('hedef tepeden yüksekse yay onun üstünden aşar', () => {
    const a = poundArc(20, 0, 40, 10, 30);
    expect((a.vy * a.vy) / 60).toBeGreaterThan(40);
    expect(Number.isFinite(a.T)).toBe(true);
  });

  it('ortada tam vurur, kenara doğru azalır, dışında ve havada vurmaz', () => {
    const h = 10;
    const r = poundRadius(h);
    expect(poundHit(0, 0, h)).toBe(1);
    expect(poundHit(r * 0.9, 0, h)).toBeLessThan(poundHit(r * 0.3, 0, h));
    expect(poundHit(r * 3, 0, h)).toBe(0);
    expect(poundHit(0, 200, h)).toBe(0);
  });

  it('büyük dev daha geniş alanı kırar', () => {
    expect(poundRadius(20)).toBeGreaterThan(poundRadius(8));
  });
});

describe('uzaktaki ava karşı hamle', () => {
  it('sıçrayabilen önce sıçrar, dibindeki ava sıçramaz', () => {
    const s = scene({ pound: 70, poundReady: true, throwReady: true, tree: true, house: true });
    expect(pickMove(s)).toBe('pound');
    expect(pickMove({ ...s, dist: RAMPAGE.near - 1 })).not.toBe('pound');
    expect(pickMove({ ...s, dist: 71 })).toBe('hurl');
  });

  it('ağaç yoksa evi yumruklar, ikisi de yoksa bir şey yapmaz', () => {
    expect(pickMove(scene({ throwReady: true, tree: true, house: true }))).toBe('hurl');
    expect(pickMove(scene({ throwReady: true, house: true }))).toBe('bash');
    expect(pickMove(scene({ throwReady: true }))).toBeNull();
    expect(pickMove(scene({ tree: true, house: true }))).toBeNull();
  });

  it('küçük devler ağaç sökemez, ev yıkamaz', () => {
    expect(pickMove(scene({ h: 5, throwReady: true, tree: true, house: true }))).toBeNull();
    expect(pickMove(scene({ h: 8, throwReady: true, tree: true, house: true }))).toBe('bash');
  });
});

it('devrilen ağaç hızlanarak yere yatar', () => {
  let s = { a: 0.08, w: 0.5, down: false };
  let t = 0;
  while (!s.down && t < 20) {
    const n = fallStep(s.a, s.w, 1 / 60, 35);
    if (!n.down) expect(n.w).toBeGreaterThan(s.w);
    s = n;
    t += 1 / 60;
  }
  expect(s.down).toBe(true);
  expect(s.a).toBeLessThan(Math.PI / 2);
  expect(t).toBeLessThan(6);
});

describe('yeni devler ve karakterler', () => {
  const order = Object.keys(CHARACTERS);
  const at = (id: CharId) => order.indexOf(id);

  it('Baran saf deviyle Zeren’den önce gelir ve ondan ucuzdur', () => {
    expect(at('baran')).toBe(at('zeren') - 1);
    expect(CHARACTERS.baran.titan).toBe('saf');
    expect(CHARACTERS.baran.price).toBeLessThan(CHARACTERS.zeren.price);
    expect(CHARACTERS.baran.level).toBeLessThan(CHARACTERS.zeren.level);
  });

  it('Saf Dev, Zeren’in formundan zayıftır', () => {
    const saf = FORMS.saf;
    const z = FORMS[CHARACTERS.zeren.titan!];
    expect(saf.punch.dmg / saf.punch.time).toBeLessThan(z.punch.dmg / z.punch.time);
  });

  it('Efe’nin formu Trol Dev’dir; özel gücü ağaç fırlatır', () => {
    expect(CHARACTERS.efe.titan).toBe('trol');
    const x = FORM_TRAITS.trol.special;
    expect(x.kind === 'throw' && x.log).toBe(true);
  });

  it('kanatlı ve sıradan anormal kendiliğinden de çevreyi kırar; sıradan dev sıçramaz', () => {
    expect(GIANT_TYPES.flyer.pounds?.wild).toBe(true);
    expect(GIANT_TYPES.abnormal.pounds?.wild).toBe(true);
    expect(GIANT_TYPES.normal.pounds).toBeUndefined();
    expect(BOSSES.gokyikan.grants).toBe('kanat');
    expect(BOSSES.gokyikan.pounds!.reach).toBeGreaterThan(GIANT_TYPES.flyer.pounds!.reach);
  });
});
