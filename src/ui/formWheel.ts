import type { Game } from '../game';
import { FORMS, type FormId } from '../data/titans';

export interface WheelItem {
  id: FormId;
  letter: string;
  name: string;
  sel: boolean;
  /** Çark üzerindeki açı (radyan, 0 = yukarı, saat yönünde). */
  ang: number;
}

/** Çarkın çapı (px): dönüşülebilecek dev sayısı arttıkça büyür. */
export function wheelSize(n: number) {
  return 190 + Math.max(0, n - 1) * 34;
}

/** Çarkta görünen kısaltma: adın baş harfi; aynı harfle başlayan başka dev varsa ilk iki harf. */
export function wheelLetters(names: string[]) {
  const first = names.map((n) => n.charAt(0).toLocaleUpperCase('tr'));
  return names.map((n, i) => (first.filter((f) => f === first[i]).length > 1 ? first[i] + n.charAt(1) : first[i]));
}

/**
 * Dev çarkı: Tab ile açılır, o sırada oyun durur. Dönüşülebilecek her dev çarkta baş harfiyle durur;
 * harfe tıklayınca (ya da sıra numarasına basınca) o dev seçilir. T her zaman seçili deve dönüştürür.
 */
export class FormWheel {
  open = false;

  constructor(private readonly game: Game) {}

  show() {
    const g = this.game;
    if (g.meter.options().length === 0) {
      g.hud.toast('Dönüşebileceğin dev yok — iğne bul');
      return;
    }
    this.open = true;
    g.audio.pickup();
  }

  keys() {
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('Tab') || inp.pressed('Escape')) {
      this.open = false;
      return;
    }
    g.meter.options().forEach((id, i) => {
      if (!inp.pressed(`Form_${id}`) && !inp.pressed(`Digit${i + 1}`)) return;
      g.meter.pick(id);
      this.open = false;
      g.audio.pickup();
      g.hud.toast(`Seçili dev: ${FORMS[id].name} — T ile dönüş`);
    });
  }

  view(): { items: WheelItem[]; size: number } | null {
    if (!this.open) return null;
    const m = this.game.meter;
    const ids = m.options();
    const letters = wheelLetters(ids.map((id) => FORMS[id].name));
    return {
      size: wheelSize(ids.length),
      items: ids.map((id, i) => ({ id, letter: letters[i], name: FORMS[id].name, sel: id === m.selected, ang: (i / ids.length) * Math.PI * 2 })),
    };
  }
}
