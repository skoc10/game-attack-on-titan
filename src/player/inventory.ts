import type { Game } from '../game';
import { CFG } from '../data/config';
import { hex, TITAN_IDS, TITANS } from '../data/titans';
import { storeSave } from '../core/save';
import { addItem, addSargi, gainGear, gainHood, takeSargi, toggleHood, toggleGear } from '../systems/inventory';
import { swordBars } from '../systems/swords';

/** Envanterdeki eşyalar; alttaki şeritte bu sırayla durur ve 1–8 tuşlarına denk gelir. */
export type ItemId = 'sword' | 'knife' | 'medic' | 'map' | 'flare' | 'hood' | 'glasses' | 'scarf';
export const ITEMS: ItemId[] = ['sword', 'knife', 'medic', 'map', 'flare', 'hood', 'glasses', 'scarf'];

export interface InvSlot {
  id: ItemId;
  key: string;
  name: string;
  /** Köşedeki sayı ya da durum (×3, GİYİLİ …). */
  tag: string;
  /** Eşya yok. */
  off: boolean;
  sel: boolean;
  /** Takılı ya da kullanımda. */
  on: boolean;
  /** Kılıçların doluluğu (yalnızca kılıç gözünde). */
  bars?: number[];
}

export interface InvView {
  slots: InvSlot[];
  /** Seçili eşyanın adı, açıklaması ve tıklayınca ne olacağı. */
  title: string;
  text: string;
  act: string;
  /** Yalnızca gösterilen eşyalar. */
  gear: { name: string; value: string; color: string }[];
}

/**
 * Envanter modu: `I` ile açılır, eşyalar ekranın altında bir şerit olarak dizilir. Açıkken oyun sürer:
 * rakamlar ya da fare tekerleği eşya seçer, sol tık seçileni kullanır (kılıç seçiliyse savurur, bıçak seçiliyse fırlatır).
 * Sargı her zaman `H` ile de kullanılabilir.
 */
export class Inventory {
  open = false;
  sel: ItemId = 'sword';
  private wheel = 0;

  constructor(private readonly game: Game) {
    // Fare kilitli değilken şeritteki eşyaya tıklamak o eşyanın tuşuna basmak gibidir.
    document.addEventListener('pointerdown', (e) => {
      if (!this.open || this.game.input.touch) return;
      const t = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-id="inv"] [data-key]');
      if (!t) return;
      e.preventDefault();
      this.game.input.simulatePress(t.dataset.key!);
    });
  }

  setOpen(on: boolean) {
    if (this.open === on) return;
    this.open = on;
    this.wheel = 0;
    // Her açılışta kılıç seçilidir: oyunun olağan akışı bozulmaz.
    this.select('sword', false);
  }

  private get inv() {
    return this.game.save.inv;
  }

  private select(id: ItemId, sound = true) {
    if (this.sel !== id && sound) this.game.audio.hook();
    this.sel = id;
    this.game.player.holdKnife(this.open && id === 'knife');
  }

  /** Fare tekerleği: envanter açıkken kamerayı değil seçimi çevirir. Tüketildiyse true döner. */
  scroll(d: number) {
    if (!this.open) return false;
    this.wheel += d;
    const step = 60;
    while (Math.abs(this.wheel) >= step) {
      const dir = Math.sign(this.wheel);
      this.wheel -= dir * step;
      this.select(ITEMS[(ITEMS.indexOf(this.sel) + dir + ITEMS.length) % ITEMS.length]);
    }
    return true;
  }

  /** Her kare: I açar/kapatır; açıkken rakamlar eşya seçer ya da kullanır. */
  keys() {
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('KeyH')) this.useSargi();
    if (inp.pressed('KeyI')) {
      this.setOpen(!this.open);
      g.audio.pickup();
    }
    if (!this.open) return;
    if (inp.pressed('Escape')) {
      this.setOpen(false);
      return;
    }
    ITEMS.forEach((id, i) => {
      if (!inp.pressed(`Digit${i + 1}`)) return;
      // Kılıç ve bıçak ele alınır; öbür eşyalar hemen kullanılır. Dokunmatikte seçili bıçağa yeniden dokunmak fırlatır.
      if (id === 'sword') this.select(id);
      else if (id === 'knife') {
        const again = this.sel === 'knife';
        this.select(id);
        if (again) g.player.throwKnife();
      } else {
        this.select(id);
        this.use(id);
      }
    });
  }

  /** Sol tık: seçili eşyayı kullanır. Kılıç seçiliyse false döner (tık savuruşa gider). */
  useSelected() {
    if (this.sel === 'sword') return false;
    this.use(this.sel);
    return true;
  }

  private use(id: ItemId) {
    const g = this.game;
    if (id === 'knife') g.player.throwKnife();
    else if (id === 'medic') this.useSargi();
    else if (id === 'map') g.treasure.use();
    else if (id === 'flare') g.flares.fire();
    else if (id === 'hood') this.toggleHood();
    else if (id === 'glasses' || id === 'scarf') this.toggle(id);
  }

  /** Bıçak kazanıldı; sığmayanlar alınmaz. */
  giveKnives(n: number) {
    const got = addItem(this.inv, 'knives', n);
    this.game.hud.toast(got > 0 ? `Fırlatma bıçağı +${got} — I ile envanterden seç, tıkla` : 'Bıçak kılıfın dolu');
    storeSave(this.game.save);
  }

  /** Hazine haritası bulundu. */
  giveMap() {
    const g = this.game;
    if (addItem(this.inv, 'maps') > 0) g.hud.banner('HAZİNE HARİTASI', 'I ile envanteri aç, haritayı kullan: gömülü hazinenin yeri işaretlenir');
    else {
      g.grantCoins(CFG.crate.coins);
      g.hud.toast(`Çantanda yeterince harita var — bunu sattın: +${CFG.crate.coins} av puanı`);
    }
    storeSave(g.save);
  }

  toggleHood() {
    const g = this.game;
    if (!toggleHood(this.inv)) {
      g.hud.toast('Kapşonun yok — koyu yeşil ışıklı sandığı bul');
      return;
    }
    g.audio.hook();
    g.hud.toast(this.inv.wear ? 'Kapşonu giydin — devler seni ancak yakından fark eder' : 'Kapşonu çıkardın');
    storeSave(g.save);
  }

  /** Gözlüğü ya da atkıyı takar/çıkarır. */
  toggle(item: 'glasses' | 'scarf') {
    const g = this.game;
    const name = item === 'glasses' ? 'Gözcü Gözlüğü' : 'Kızıl Atkı';
    if (!toggleGear(this.inv, item)) {
      g.hud.toast(`${name} sende yok — fıstık yeşili ışıklı teçhizat sandıklarından çıkar ya da Nuran’dan alınır`);
      return;
    }
    const on = item === 'glasses' ? this.inv.wearGlasses : this.inv.wearScarf;
    g.audio.hook();
    g.hud.toast(`${name} ${on ? 'takıldı' : 'çıkarıldı'}`);
    storeSave(g.save);
  }

  useSargi() {
    const g = this.game;
    const p = g.player;
    if (p.dead) return;
    if (p.mode === 'titan') {
      g.hud.toast('Dev formunda sargı işe yaramaz');
      return;
    }
    if (p.grabbedBy) return;
    if (p.hp >= p.maxHp) {
      g.hud.toast('Canın dolu');
      return;
    }
    if (!takeSargi(this.inv)) {
      g.hud.toast('Sargın yok — pembe ışıklı sandıklardan ya da Nuran’dan bul');
      return;
    }
    p.hp = Math.min(p.maxHp, p.hp + p.maxHp * CFG.crate.medicHeal);
    g.audio.pickup();
    g.particles.burst(p.pos.clone().setY(p.pos.y + 1), 20, 4, 0.9, 0xff9ab4, 0.8, 3);
    g.hud.toast(`Yaralarını sardın — kalan sargı ${this.inv.sargi}`);
    storeSave(g.save);
  }

  /** Sandık ya da tezgâhtan gelen sargı. Çanta doluysa hemen kullanılır. */
  giveSargi(n = 1) {
    const g = this.game;
    const p = g.player;
    const got = addSargi(this.inv, n);
    if (got > 0) g.hud.toast(`Sargı çantaya kondu (${this.inv.sargi}/${CFG.inv.sargiMax}) — H ile kullan`);
    if (got < n) {
      p.hp = Math.min(p.maxHp, p.hp + p.maxHp * CFG.crate.medicHeal);
      g.hud.toast('Çanta dolu — sargıyı hemen sardın');
    }
    storeSave(g.save);
  }

  /** Kapşon sandığı açıldı. */
  giveHood() {
    const g = this.game;
    if (gainHood(this.inv) === 'new') {
      g.hud.banner('ORMAN KAPŞONU', 'Devler seni ancak yakından fark eder · I ile envanter');
      g.audio.levelUp();
    } else {
      g.grantCoins(CFG.crate.coins);
      g.hud.toast(`Yedek kapşon — Nuran’a sattın: +${CFG.crate.coins} av puanı`);
    }
    storeSave(g.save);
  }

  /** Teçhizat sandığı açıldı: sende olmayan gözlük ya da atkı çıkar; ikisi de varsa av puanına çevrilir. */
  giveGear() {
    const g = this.game;
    const got = gainGear(this.inv, Math.random());
    if (got === 'glasses') {
      g.hud.banner('GÖZCÜ GÖZLÜĞÜ', 'Gizli dönüşümcülerin gözleri parlar · I ile envanterden tak/çıkar');
      g.audio.levelUp();
    } else if (got === 'scarf') {
      g.hud.banner('KIZIL ATKI', 'Devin elinden daha çabuk kurtulursun · I ile envanterden tak/çıkar');
      g.audio.levelUp();
    } else {
      g.grantCoins(CFG.crate.coins);
      g.hud.toast(`Yedek teçhizat — Nuran’a sattın: +${CFG.crate.coins} av puanı`);
    }
    storeSave(g.save);
  }

  view(): InvView | null {
    if (!this.open) return null;
    const g = this.game;
    const p = g.player;
    const inv = this.inv;
    const hunt = g.treasure.line();
    const I: Record<ItemId, Omit<InvSlot, 'id' | 'key' | 'sel'> & { text: string; act: string }> = {
      sword: {
        name: 'Kılıçlar',
        tag: `${p.swords}/${CFG.blade.count}`,
        off: p.swords === 0,
        on: false,
        bars: swordBars({ edge: p.blades, spare: p.spares }, p.maxBlades, CFG.blade.count),
        text: p.swords > 0 ? `Eldeki kılıçta ${p.blades} kesik kaldı, belinde ${p.spares} yedek var. Kırılınca sıradaki çekilir.` : 'Hepsi kırıldı — demirciden, şatodan ya da açık kılıç kutusundan al.',
        act: 'savur',
      },
      knife: { name: 'Fırlatma bıçağı', tag: `×${inv.knives}`, off: inv.knives <= 0, on: false, text: 'Gözüne nişan alırsan dev kör olur, gövdesine gelirse sendeler.', act: 'fırlat' },
      medic: { name: 'Sargı', tag: `×${inv.sargi}`, off: inv.sargi <= 0, on: false, text: `Canın %${Math.round(CFG.crate.medicHeal * 100)}’ını doldurur. H ile de kullanılır.`, act: 'sar' },
      map: {
        name: 'Hazine haritası',
        tag: `×${inv.maps}`,
        off: inv.maps <= 0 && !hunt,
        on: hunt !== null,
        text: hunt ? `Süren av: ${hunt}` : 'Haritada bir yer işaretler: oraya git, görevleri yap, gömülü sandığı bul. Sandıktan 3 ganimet çıkar.',
        act: hunt ? 'yeri göster' : 'aç',
      },
      flare: { name: 'İşaret fişeği', tag: `×${g.flares.count}`, off: g.flares.count <= 0, on: false, text: 'Yandığı yere devleri çeker. J ile de atılır.', act: 'at' },
      hood: {
        name: 'Orman Kapşonu',
        tag: !inv.hood ? 'YOK' : inv.wear ? 'GİYİLİ' : 'ÇANTADA',
        off: !inv.hood,
        on: inv.wear,
        text: inv.hood ? `Devler seni %${Math.round((1 - CFG.hood.sight) * 100)} daha yakından fark eder; saldırınca ${CFG.hood.reveal} sn görünürsün.` : 'Koyu yeşil ışıklı sandıklardan çıkar.',
        act: inv.wear ? 'çıkar' : 'giy',
      },
      glasses: {
        name: 'Gözcü Gözlüğü',
        tag: !inv.glasses ? 'YOK' : inv.wearGlasses ? 'TAKILI' : 'ÇANTADA',
        off: !inv.glasses,
        on: inv.wearGlasses,
        text: inv.glasses ? 'Gizli dönüşümcülerin gözleri parlar, mini haritada görünürler.' : 'Fıstık yeşili ışıklı sandıklardan çıkar ya da Nuran’dan alınır.',
        act: inv.wearGlasses ? 'çıkar' : 'tak',
      },
      scarf: {
        name: 'Kızıl Atkı',
        tag: !inv.scarf ? 'YOK' : inv.wearScarf ? 'TAKILI' : 'ÇANTADA',
        off: !inv.scarf,
        on: inv.wearScarf,
        text: inv.scarf ? 'Devin elinden %30 daha çabuk kurtulursun.' : 'Fıstık yeşili ışıklı sandıklardan çıkar ya da Nuran’dan alınır.',
        act: inv.wearScarf ? 'çıkar' : 'tak',
      },
    };
    const slots = ITEMS.map((id, i) => {
      const { name, tag, off, on, bars } = I[id];
      return { id, key: String(i + 1), name, tag, off, on, bars, sel: this.sel === id };
    });
    const cur = I[this.sel];
    const needles = TITAN_IDS.filter((id) => g.meter.needles[id] > 0);
    const gear = [
      { name: 'Patlar mızrak', value: `${p.spears}/${p.maxSpears}`, color: '#ffee33' },
      { name: 'Mermi', value: `${p.ammo}`, color: '#c9a24a' },
      ...needles.map((id) => ({ name: TITANS[id].needle, value: `×${g.meter.needles[id]}`, color: hex(TITANS[id].color) })),
      { name: 'Hazine', value: `${g.save.treasure.found}`, color: '#ffcf5a' },
      { name: 'Av puanı', value: `◆ ${g.save.coins}`, color: '#2ee6a6' },
    ];
    return { slots, title: cur.name, text: cur.text, act: cur.off ? '' : cur.act, gear };
  }
}
