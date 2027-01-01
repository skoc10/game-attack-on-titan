import { describe, expect, it } from 'vitest';
import { CFG } from '../data/config';
import { CHARACTERS, CHAR_IDS } from '../data/characters';
import { FORMS, INNATE, INNATE_IDS, rollTitan, TITAN_IDS } from '../data/titans';
import { BOSSES, GIANT_TYPES, isColossus, lowArms } from '../enemies/giantTypes';
import { buyChar, canBuyChar, coinsFor, newSave, ownsChar, sanitizeSave, selectChar } from './progression';
import { TitanMeter } from './titanMeter';

describe('av puanı ve karakterler', () => {
  it('her dev XP’sinin yarısı kadar av puanı verir', () => {
    expect(coinsFor(GIANT_TYPES.normal.xp)).toBe(10);
    expect(coinsFor(GIANT_TYPES.boss.xp)).toBe(250);
    expect(coinsFor(45)).toBe(23);
    expect(coinsFor(-5)).toBe(0);
  });

  it('karakter av puanıyla alınır, alınan seçilir; puan yetmezse alınmaz', () => {
    const s = newSave();
    expect(s.char).toBe('aras');
    expect(ownsChar(s, 'aras')).toBe(true);
    expect(buyChar(s, 'defne')).toBe(false); // puan yok
    expect(selectChar(s, 'defne')).toBe(false); // sahip değil
    s.coins = CHARACTERS.defne.price + 40;
    expect(buyChar(s, 'defne')).toBe(true);
    expect(s.coins).toBe(40);
    expect(s.char).toBe('defne');
    expect(buyChar(s, 'defne')).toBe(false); // ikinci kez alınmaz
    expect(s.coins).toBe(40);
    expect(selectChar(s, 'aras')).toBe(true);
    expect(s.char).toBe('aras');
    expect(s.chars).toEqual(['aras', 'defne']);
  });

  it('kayıttaki karakter listesi temizlenir', () => {
    const s = sanitizeSave({ coins: 320.7, chars: ['zeren', 'yok', 'zeren', 7], char: 'zeren' });
    expect(s.coins).toBe(320);
    expect(s.chars).toEqual(['aras', 'zeren']);
    expect(s.char).toBe('zeren');
    expect(sanitizeSave({ chars: ['defne'], char: 'aybuke' }).char).toBe('aras'); // sahip olunmayan seçilemez
    const old = sanitizeSave({ level: 4 }); // eski kayıt
    expect(old.coins).toBe(0);
    expect(old.chars).toEqual(['aras']);
  });

  it('kadro tutarlı: ilk karakter bedava, fiyatlar artar, her özgün formun tek sahibi var', () => {
    expect(CHARACTERS.aras.price).toBe(0);
    const prices = CHAR_IDS.map((id) => CHARACTERS[id].price);
    // Poyraz ucuzdur ama listede Aybüke'den sonra durur; geri kalanların fiyatı sırayla artar.
    const ordered = CHAR_IDS.filter((id) => id !== 'poyraz').map((id) => CHARACTERS[id].price);
    expect([...ordered].sort((a, b) => a - b)).toEqual(ordered);
    expect(CHAR_IDS[CHAR_IDS.indexOf('aybuke') + 1]).toBe('poyraz');
    expect(CHARACTERS.poyraz.price).toBeLessThanOrEqual(900);
    expect(new Set(prices).size).toBe(prices.length);
    const forms = CHAR_IDS.flatMap((id) => (CHARACTERS[id].titan ? [CHARACTERS[id].titan] : []));
    // Her özgün formun tek sahibi var; iğneyle de alınan Haykıran Dev'in sahibi Yiğit.
    expect([...forms].sort()).toEqual([...INNATE_IDS, 'haykiran'].sort());
    for (const id of CHAR_IDS) {
      const c = CHARACTERS[id];
      expect(c.id).toBe(id);
      for (const v of [c.hp, c.speed, c.reel, c.reach, c.gas, c.blades, c.meter, c.drain]) {
        expect(v).toBeGreaterThan(0.5);
        expect(v).toBeLessThan(2);
      }
    }
  });

  it('özgün formlar kutulardan çıkmaz ve güçleri tam barla kullanılabilir', () => {
    for (const id of INNATE_IDS) {
      const d = INNATE[id];
      expect(d.id).toBe(id);
      expect(d.weight).toBe(0);
      expect(FORMS[id]).toBe(d);
      for (const cost of [d.punch.cost, d.q.cost, d.e.cost, d.slam.cost]) {
        expect(cost).toBeGreaterThan(0);
        expect(cost).toBeLessThanOrEqual(CFG.meter.max / 2);
      }
    }
    for (let i = 0; i < 200; i++) expect(TITAN_IDS).toContain(rollTitan((i + 0.5) / 200));
  });
});

describe('yeni devlerin formlarına sahip karakterler', () => {
  it('Toslayan, Uzunkol, Kız Dev, Zırhlı Dev ve Canavar Dev formlarının birer sahibi var; hepsi eski kadrodan pahalı', () => {
    const top = Math.max(...(['aras', 'defne', 'bora', 'ilkim', 'kuzey', 'zeren', 'tugrul', 'ece', 'mete', 'aybuke'] as const).map((id) => CHARACTERS[id].price));
    for (const [id, form] of [['nehir', 'toslayan'], ['kaan', 'uzunkol'], ['sena', 'avci'], ['alp', 'koc'], ['oguz', 'coban']] as const) {
      const c = CHARACTERS[id];
      expect(c.titan).toBe(form);
      expect(c.price).toBeGreaterThan(top);
      expect(c.level).toBeGreaterThan(1);
    }
  });

  it('almak için hem av puanı hem seviye gerekir; biri eksikse alınmaz', () => {
    const s = newSave();
    const c = CHARACTERS.sena;
    s.coins = c.price;
    s.level = c.level - 1;
    expect(canBuyChar(s, 'sena')).toBe(false);
    expect(buyChar(s, 'sena')).toBe(false);
    expect(s.coins).toBe(c.price);
    s.level = c.level;
    s.coins = c.price - 1;
    expect(buyChar(s, 'sena')).toBe(false);
    s.coins = c.price;
    expect(buyChar(s, 'sena')).toBe(true);
    expect(s.coins).toBe(0);
    expect(s.char).toBe('sena');
  });
});

describe('karakterin kendi dev formu', () => {
  it('iğne istemez ama bar tamamen dolmalıdır', () => {
    const m = new TitanMeter();
    m.setInnate('golge');
    expect(m.selected).toBe('golge'); // iğne yokken kendi formu seçilir
    expect(m.usesInnate).toBe(true);
    m.value = m.max - 1;
    expect(m.canTransform()).toBe(false); // yarıyı geçmek yetmez
    expect(m.transform()).toBe(false);
    m.value = m.max;
    expect(m.transform()).toBe(true);
    expect(m.totalNeedles).toBe(0); // iğne harcanmadı
    m.spend(30);
    m.end();
    expect(m.selected).toBe('golge'); // form elde kalır
    expect(m.value).toBe(70);
    expect(m.canTransform()).toBe(false); // yeniden dolmalı
  });

  it('Tab iğneler ile kendi formu arasında dolaşır; iğneyle yarım barda dönüşülür', () => {
    const m = new TitanMeter();
    m.setInnate('safak');
    m.addNeedle('kaya');
    expect(m.selected).toBe('safak'); // yeni iğne seçimi çalmaz
    expect(m.cycle()).toBe('kaya');
    m.value = m.max / 2;
    expect(m.canTransform()).toBe(true);
    expect(m.cycle()).toBe('safak');
    expect(m.canTransform()).toBe(false);
    expect(m.cycle()).toBe('kaya');
    expect(m.transform()).toBe(true);
    expect(m.needles.kaya).toBe(0);
    m.end();
    expect(m.selected).toBe('safak'); // iğne bitince kendi formuna dönülür
  });

  it('karakter değişince seçim geçerli bir forma düşer', () => {
    const m = new TitanMeter();
    m.setInnate('ors');
    m.setInnate(null); // dev formu olmayan karaktere geçildi
    expect(m.selected).toBe('ofke');
    expect(m.has('ors')).toBe(false);
    m.addNeedle('firtina');
    m.setInnate('simsek');
    expect(m.selected).toBe('firtina'); // eldeki iğne seçili kalır
    m.clearNeedles();
    expect(m.selected).toBe('simsek');
  });
});

describe('Yiğit ve Hücum Devi', () => {
  it('Yiğit’in kendi formu Hücum Devi’dir; hem av puanı hem seviye ister', () => {
    const c = CHARACTERS.yigit;
    expect(c.titan).toBe('haykiran');
    expect(c.price).toBeGreaterThan(CHARACTERS.alp.price);
    expect(c.level).toBeGreaterThan(1);
    expect(CHAR_IDS).toContain('yigit');
    // Saçı düzgün, taranmış (devininki gibi dağınık değil), kılıcı keskin: dayanımı yüksek.
    expect(c.look.hairStyle).toBe('neat');
    expect(c.blades).toBeGreaterThanOrEqual(1.5);
  });

  it('kendi formu dolu barla iğnesiz, o formun iğnesi varsa yarım barla iğneyle açılır', () => {
    const m = new TitanMeter();
    m.setInnate('haykiran');
    expect(m.selected).toBe('haykiran');
    m.value = m.max * 0.6;
    expect(m.canTransform()).toBe(false); // iğne yok, bar dolu değil
    m.addNeedle('haykiran');
    expect(m.selected).toBe('haykiran');
    expect(m.canTransform()).toBe(true);
    expect(m.transform()).toBe(true);
    expect(m.needles.haykiran).toBe(0); // yarım barla iğne harcandı
    m.end();
    m.value = m.max;
    expect(m.transform()).toBe(true);
    expect(m.needles.haykiran).toBe(0); // dolu barla iğnesiz
    m.end();
    // Döngüde aynı form iki kez yer almaz.
    m.addNeedle('kaya');
    expect(m.cycle()).toBe('kaya');
    expect(m.cycle()).toBe('haykiran');
  });
});

describe('Taşıyıcı Dev', () => {
  it('Poyraz’ın formu: iri, emekler, az vurur, ağaçların üstünden sıçrar; sırtında mermisi sayılı bir tüfek ve odun fıçısı var', () => {
    expect(CHARACTERS.poyraz.titan).toBe('tasiyici');
    const f = FORMS.tasiyici;
    expect(f.crawl).toBe(true);
    // Sıçrayışın tepesi sıradan ağaçlardan yüksek; yumruğu Öfke Devi'ninkinden zayıf.
    expect((f.jump * f.jump) / (2 * f.gravity)).toBeGreaterThan(40);
    expect(f.punch.dmg).toBeLessThan(FORMS.ofke.punch.dmg / 2);
    expect(f.height).toBeGreaterThan(FORMS.ofke.height);
    expect(f.hauler!.ammo).toBeGreaterThan(0);
    expect(f.hauler!.wood).toBeGreaterThan(0);
    expect(f.q.kind).toBe('shot');
    expect(f.e.kind).toBe('load');
    if (f.q.kind === 'shot') expect(f.q.dmg).toBeGreaterThan(f.punch.dmg);
  });
});

describe('beş yeni dev', () => {
  it('her birinin bir sahibi var; hem av puanı hem seviye ister', () => {
    for (const [id, form] of [['cem', 'anormal'], ['arda', 'pence'], ['elif', 'kristal'], ['toprak', 'muazzam'], ['bulut', 'dag']] as const) {
      const c = CHARACTERS[id];
      expect(c.titan).toBe(form);
      expect(c.price).toBeGreaterThan(CHARACTERS.oguz.price);
      expect(c.level).toBeGreaterThan(CHARACTERS.oguz.level);
    }
  });

  it('formların özellikleri: Pençe emekler ve yükseğe sıçrar, Kristal kabloyla bağlı ve çekiç yapar, yıkıcılar çok büyük ve buharlı', () => {
    expect(FORMS.pence.crawl).toBe(true);
    expect(FORMS.pence.jump).toBeGreaterThan(FORMS.ofke.jump);
    expect(FORMS.pence.drain).toBeLessThan(FORMS.ofke.drain);
    expect(FORMS.pence.opts.boneFace).toBeDefined();
    expect(FORMS.pence.palette.hairStyle).toBe('mane'); // yele artık tel tel saç: yüzü örtmez
    expect(FORMS.pence.opts.claws).toBeDefined();
    expect(FORMS.kristal.crystal!.tether).toBeGreaterThan(50);
    expect(FORMS.kristal.hammer).toBeDefined();
    expect(FORMS.kristal.opts.stripes).toBeDefined();
    expect(FORMS.kristal.height).toBe(FORMS.haykiran.height);
    expect(FORMS.anormal.erratic).toBe(true);
    expect(FORMS.dag.height).toBeGreaterThan(FORMS.muazzam.height);
    for (const id of ['dag', 'muazzam'] as const) {
      expect(FORMS[id].colossal).toBeDefined();
      expect(FORMS[id].opts.muscle).toBe(true);
      expect(FORMS[id].height).toBeGreaterThan(CFG.world.gateH);
    }
    expect(FORMS.muazzam.opts.ribs).toBeDefined();
    expect(FORMS.muazzam.opts.skullBone).toBeDefined();
  });

  it('düşmanları: Anormal sıradan devlerin arasında çıkar; Dağ ve Muazzam sur tekmeleyen, buharlı bölüm sonu devleri', () => {
    expect(GIANT_TYPES.abnormal.erratic).toBe(true);
    for (const id of ['dag', 'muazzam'] as const) {
      const b = BOSSES[id];
      expect(b.colossal!.kick).toBeGreaterThan(30);
      expect(b.colossal!.aura).toBeGreaterThan(20);
    }
    expect(BOSSES.dag.hairChance!).toBeLessThan(0.3);
    // Muazzam Dev her yerde (vahşi doğada, baskında, yürüyüşte) oyuncunun dönüştüğü gövdenin aynısıdır.
    for (const id of ['muazzam', 'yikici', 'yuruyen'] as const) expect(BOSSES[id].asForm).toBe('muazzam');
    // Havadaki avcıya hiçbiri el uzatmaz; sıradan ve orta boy devler uzatır.
    for (const id of ['muazzam', 'yikici', 'yuruyen', 'dag', 'ulu'] as const) expect(isColossus(BOSSES[id])).toBe(true);
    expect(isColossus(BOSSES.koc)).toBe(false);
    expect(isColossus(GIANT_TYPES.normal)).toBe(false);
  });

  it('bütün iri devlerin kolları havadaki avcıya kalkmaz, olağan boydakilerinki kalkar', () => {
    for (const id of ['muazzam', 'yikici', 'yuruyen', 'dag', 'ulu', 'kemik', 'bekci', 'kadim', 'coban'] as const) expect(lowArms(BOSSES[id])).toBe(true);
    expect(lowArms(GIANT_TYPES.boss)).toBe(true);
    for (const k of ['normal', 'runner', 'leaper', 'blind', 'flyer'] as const) expect(lowArms(GIANT_TYPES[k])).toBe(false);
  });
});
