import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { BOSSES } from '../enemies/giantTypes';
import { insideBones, LONG, onDeck, ribPoint, spineY } from '../enemies/longBones';
import { clock, marchOutcome, WALKER_SLOTS } from '../world/march';
import { blastRadius } from './blast';
import { FORMS } from '../data/titans';

describe('Büyük Yürüyüş', () => {
  it('sonuç: oyuncu ölürse yenilgi, Koruyucu Dev ölürse zafer, süre dolarsa sağ kalma', () => {
    expect(marchOutcome(true, 120, false)).toBeNull();
    expect(marchOutcome(false, 120, false)).toBe('won');
    expect(marchOutcome(true, 0, false)).toBe('survived');
    expect(marchOutcome(true, 120, true)).toBe('lost');
    expect(marchOutcome(false, 0, true)).toBe('lost');
  });

  it('süre dk:sn yazılır', () => {
    expect(clock(300)).toBe('5:00');
    expect(clock(65.2)).toBe('1:06');
    expect(clock(-3)).toBe('0:00');
  });

  it('Koruyucu Dev en uzun ve en dayanıklı dev; ardındakiler Muazzam Dev’den çabuk düşer', () => {
    expect(BOSSES.kemik.minH).toBeGreaterThan(BOSSES.dag.minH);
    expect(BOSSES.kemik.hpBase).toBeGreaterThan(BOSSES.dag.hpBase);
    // Koruyucu Dev insansı değildir: uzun kemik gövdesiyle dört kol üstünde yürür.
    expect(BOSSES.kemik.name).toBe('Koruyucu Dev');
    expect(BOSSES.kemik.long).toBe(true);
    expect(BOSSES.kemik.crawl).toBe(true);
    expect(BOSSES.yuruyen.hpBase).toBeLessThan(BOSSES.muazzam.hpBase);
    expect(BOSSES.yuruyen.napeCuts).toBeLessThan(BOSSES.muazzam.napeCuts);
    expect(CFG.march.chance).toBeGreaterThan(0);
    expect(CFG.march.chance).toBeLessThan(1);
    expect(CFG.march.reward.coins).toBeGreaterThan(CFG.march.survive.coins);
  });

  it('kemik gövde çok uzundur; kaburgalar omurgadan göğüs tablasına iner ve içi boştur', () => {
    expect(LONG.front - LONG.back).toBeGreaterThan(LONG.h * 3.5);
    for (const z of [-90, 0, 90]) {
      const top = ribPoint(z, 1, 0);
      const mid = ribPoint(z, 1, 0.5);
      const end = ribPoint(z, 1, 1);
      expect(top.y).toBeGreaterThan(spineY(z) - 8);
      expect(mid.x).toBeGreaterThan(LONG.deck.w * 1.6);
      expect(end.y).toBeLessThan(LONG.deck.y + 2);
      expect(end.x).toBeGreaterThanOrEqual(LONG.deck.w);
      expect(ribPoint(z, -1, 0.5).x).toBeCloseTo(-mid.x);
    }
    expect(onDeck(0, 0)).toBe(true);
    expect(onDeck(LONG.deck.w + 1, 0)).toBe(false);
    // Buz Yürek güvertenin üstünde, omurganın altında asılıdır; yerdeki oyuncu içeride sayılmaz.
    expect(LONG.heart.y).toBeGreaterThan(LONG.deck.y + 20);
    expect(LONG.heart.y).toBeLessThan(spineY(LONG.heart.z) - 20);
    expect(insideBones(0, LONG.deck.y, 0)).toBe(true);
    expect(insideBones(0, 2, 0)).toBe(false);
  });

  it('yürüyen devler kalabalıktır, kemik gövdeye ve birbirine değmeden sıralanır', () => {
    expect(WALKER_SLOTS.length).toBeGreaterThanOrEqual(12);
    WALKER_SLOTS.forEach(([x, z], i) => {
      expect(insideBones(x, 60, z)).toBe(false);
      for (const [a, b] of WALKER_SLOTS.slice(i + 1)) expect(Math.hypot(a - x, b - z)).toBeGreaterThan(60);
    });
    // Buz Yürek tek başına devirmez: yarı cana inmek için birkaç savruş gerekir.
    const cuts = Math.ceil(CFG.march.morphAt / CFG.march.heart);
    expect(cuts).toBeGreaterThan(6);
    expect(cuts).toBeLessThan(20);
  });

  it('dev yıkıcılar avını yalnızca gözünün önünde ve gecikmeyle görür; buharı ayak dibinde yakar', () => {
    const K = CFG.colossus;
    expect(K.eyeCone).toBeGreaterThan(0.2);
    expect(K.eyeCone).toBeLessThan(Math.PI / 2);
    expect(K.notice).toBeGreaterThan(0.5);
    expect(K.footSteam).toBeLessThan(BOSSES.muazzam.colossal!.aura);
    expect(K.steamMult).toBeGreaterThan(1);
  });
});

describe('dönüşüm patlaması', () => {
  it('form irileştikçe büyür; dev yıkıcılarda çok daha geniştir ve dev patlama sur boyunu bulur', () => {
    const small = blastRadius(FORMS.ofke.height, false, false);
    const big = blastRadius(FORMS.kaya.height, false, false);
    const col = blastRadius(FORMS.muazzam.height, true, false);
    const mega = blastRadius(FORMS.dag.height, true, true);
    expect(big).toBeGreaterThanOrEqual(small);
    expect(col).toBeGreaterThan(small * 3);
    // Dev patlama bir kapı kasabasını bütünüyle aşar.
    expect(mega).toBeGreaterThan(CFG.world.walls[2].district * 2);
    expect(CFG.blast.megaChance).toBeGreaterThan(0);
    expect(CFG.blast.megaChance).toBeLessThan(1);
    expect(CFG.devour.buff).toBeGreaterThan(1);
  });
});

describe('yeni dövüş hareketleri', () => {
  it('Koruyucu Dev canı yarıya inince muazzam forma geçer: daha yavaş, daha sert', () => {
    expect(CFG.march.morphAt).toBe(0.5);
    expect(CFG.march.morphSpeed).toBeLessThan(1);
    expect(CFG.march.morphDmg).toBeGreaterThan(1);
  });

  it('yumruk yere serebilir, tüfeğin mermisi ve menzili vardır, Canavar Dev tırmanır', () => {
    expect(CFG.knock.chance).toBeGreaterThan(0);
    expect(CFG.knock.chance).toBeLessThan(1);
    expect(CFG.knock.down).toBeGreaterThan(0);
    expect(CFG.rifle.ammo).toBeGreaterThan(0);
    expect(CFG.rifle.range).toBeGreaterThan(50);
    expect(CFG.climb.speed).toBeGreaterThan(0);
    expect(CFG.rally.dur).toBeGreaterThan(0);
  });

  it('Hücum Devi kendinden küçük devi ağzına alabilir', () => {
    expect(FORMS.haykiran.carry).toBeDefined();
  });
});
