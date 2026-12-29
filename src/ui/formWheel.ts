import type { Game } from '../game';
import { storeSave } from '../core/save';
import { FORMS, hex, type FormId } from '../data/titans';
import { carriedOf, fuse, lentPowers, unfuse } from '../systems/fusion';

export interface WheelItem {
  id: FormId;
  letter: string;
  name: string;
  color: string;
  sel: boolean;
  /** Çark üzerindeki açı (radyan, 0 = yukarı, saat yönünde). */
  ang: number;
  /** Taşıdığı yabancı güçlerin renkleri. */
  dots: string[];
  /** Sürüklenen dev, üstüne bırakılacak dev ya da az önce güç alan dev. */
  state: '' | 'held' | 'over' | 'got';
}

/** Çarkın çapı (px): dönüşülebilecek dev sayısı arttıkça büyür. */
export function wheelSize(n: number) {
  return 268 + Math.max(0, n - 1) * 24;
}

/** Çarkta görünen kısaltma: adın baş harfi; aynı harfle başlayan başka dev varsa ilk iki harf. */
export function wheelLetters(names: string[]) {
  const first = names.map((n) => n.charAt(0).toLocaleUpperCase('tr'));
  return names.map((n, i) => (first.filter((f) => f === first[i]).length > 1 ? first[i] + n.charAt(1) : first[i]));
}

/** Harflerin çark merkezine uzaklığı (px). */
export const wheelRing = (size: number) => size / 2 - 38;

/**
 * Çarkın ortasına göre (x, y) noktasının neyin üstünde olduğu: bir devin sırası, ortadaki boşluk ya da hiçbiri.
 * Sürüklenen dev hedefe tam denk gelmese de sayılsın diye harflerin çevresi geniş tutulur.
 */
export function wheelHit(n: number, size: number, x: number, y: number): number | 'mid' | null {
  const r = wheelRing(size);
  let best: number | null = null;
  let bd = 46;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const d = Math.hypot(x - Math.sin(a) * r, y + Math.cos(a) * r);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  if (best !== null) return best;
  return Math.hypot(x, y) < r - 34 ? 'mid' : null;
}

/**
 * Dev çarkı: Tab ile açılır, o sırada oyun durur. Dönüşülebilecek her dev çarkta baş harfiyle durur;
 * harfe tıklayınca (ya da sıra numarasına basınca) o dev seçilir. T her zaman seçili deve dönüştürür.
 * Farenin sol ya da sağ tuşuyla bir dev tutulup öbürünün üstüne bırakılırsa güçleri ona aktarılır; ortaya bırakılırsa
 * o devin aldığı bütün güçler geri verilir.
 */
export class FormWheel {
  open = false;
  private drag: { id: FormId; x: number; y: number; moved: boolean } | null = null;
  private over: FormId | 'mid' | null = null;
  private got: { id: FormId; until: number } | null = null;
  private el: HTMLElement | null = null;
  private ghost: HTMLElement | null = null;

  constructor(private readonly game: Game) {}

  show() {
    const g = this.game;
    if (g.meter.options().length === 0) {
      g.hud.toast('Dönüşebileceğin dev yok — iğne bul');
      return;
    }
    if (!this.el) this.bind();
    this.open = true;
    this.drag = null;
    this.over = null;
    this.got = null;
    g.audio.pickup();
  }

  private close() {
    this.open = false;
    this.drop();
  }

  private drop() {
    this.drag = null;
    if (this.ghost) this.ghost.style.display = 'none';
  }

  /** Fare ve parmak: tut, sürükle, bırak. */
  private bind() {
    const el = document.querySelector<HTMLElement>('#hud .wheel');
    if (!el) return;
    this.el = el;
    const ghost = document.createElement('div');
    ghost.className = 'wheelGhost';
    el.parentElement!.appendChild(ghost);
    this.ghost = ghost;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!this.open || (e.button !== 0 && e.button !== 2)) return;
      e.preventDefault();
      const at = this.at(e);
      if (at === null || at === 'mid') return;
      this.drag = { id: at, x: e.clientX, y: e.clientY, moved: false };
      this.over = at;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!this.open) return;
      this.over = this.at(e);
      const d = this.drag;
      if (!d) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 9) {
        d.moved = true;
        const f = FORMS[d.id];
        ghost.textContent = f.name.replace(/ Dev[i]?$/, '');
        ghost.style.setProperty('--c', hex(f.color));
        ghost.style.display = 'block';
        this.game.audio.swing();
      }
      if (d.moved) ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    });
    el.addEventListener('pointerup', (e) => {
      const d = this.drag;
      if (!d) return;
      const at = this.at(e);
      this.drop();
      if (!d.moved) this.pick(d.id);
      else if (at === 'mid') this.giveBack(d.id);
      else if (at !== null && at !== d.id) this.transfer(d.id, at);
    });
    el.addEventListener('pointercancel', () => this.drop());
    el.addEventListener('pointerleave', () => {
      if (!this.drag) this.over = null;
    });
  }

  private at(e: PointerEvent): FormId | 'mid' | null {
    const b = this.el!.getBoundingClientRect();
    const ids = this.game.meter.options();
    // Çark ekranda ölçeklenmişse de doğru yere denk gelsin.
    const size = wheelSize(ids.length);
    const k = size / (b.width || size);
    const h = wheelHit(ids.length, size, (e.clientX - b.left - b.width / 2) * k, (e.clientY - b.top - b.height / 2) * k);
    return typeof h === 'number' ? ids[h] : h;
  }

  private pick(id: FormId) {
    const g = this.game;
    g.meter.pick(id);
    this.close();
    g.audio.pickup();
    g.hud.toast(`Seçili dev: ${FORMS[id].name} — T ile dönüş`);
  }

  /** `from` devinin güçlerini `to` devine geçirir. */
  transfer(from: FormId, to: FormId) {
    const g = this.game;
    const a = FORMS[from];
    const b = FORMS[to];
    const r = fuse(g.save.fused, from, to);
    if (!r.ok) {
      if (r.had) g.hud.toast(`${b.name} bu gücü zaten taşıyor`);
      return;
    }
    storeSave(g.save);
    this.got = { id: to, until: performance.now() + 1100 };
    g.audio.levelUp();
    g.hud.flash(hex(a.color), 0.28, 0.5);
    g.hud.toast(`GÜÇ AKTARILDI: ${a.name} → ${b.name}. Bu deve dönüşünce ${g.input.touch ? 'güç adına dokunarak' : 'Tab ile'} güçler arasında geç`);
    if (r.dropped) g.hud.toast(`${b.name} en çok üç güç taşır — ${FORMS[r.dropped].name} gücü bırakıldı`);
  }

  private giveBack(id: FormId) {
    const g = this.game;
    const n = unfuse(g.save.fused, id);
    if (n > 0) {
      storeSave(g.save);
      g.audio.shatter();
    }
    g.hud.toast(n > 0 ? `${FORMS[id].name} aldığı güçleri geri verdi` : `${FORMS[id].name} aktarılmış güç taşımıyor`);
  }

  keys() {
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('Tab') || inp.pressed('Escape')) {
      this.close();
      return;
    }
    for (const [i, id] of g.meter.options().entries()) {
      if (!inp.pressed(`Form_${id}`) && !inp.pressed(`Digit${i + 1}`)) continue;
      this.pick(id);
      return;
    }
  }

  view(): { items: WheelItem[]; size: number; title: string; lines: string[] } | null {
    if (!this.open) return null;
    const m = this.game.meter;
    const s = this.game.save.fused;
    const ids = m.options();
    const letters = wheelLetters(ids.map((id) => FORMS[id].name));
    const drag = this.drag?.moved ? this.drag.id : null;
    const over = this.over;
    if (this.got && performance.now() > this.got.until) this.got = null;
    const got = this.got?.id ?? null;
    const qe = (id: FormId) => {
      const p = lentPowers(id);
      return `${p.q.name} · ${p.e.name}`;
    };
    // Ortadaki yazı: sürüklerken ne olacağını, yoksa üstünde durulan (ya da seçili) devi anlatır.
    let title: string;
    let lines: string[];
    if (drag) {
      title = FORMS[drag].name;
      lines =
        over === 'mid'
          ? ['Bırak: aldığı güçleri geri versin']
          : over !== null && over !== drag
            ? [`→ ${FORMS[over].name}`, qe(drag), 'Bırak: güçleri aktar']
            : [qe(drag), 'Bir devin üstüne bırak'];
    } else {
      const id = over !== null && over !== 'mid' ? over : ids.includes(m.selected) ? m.selected : ids[0];
      const has = carriedOf(s, id);
      title = FORMS[id].name;
      lines = [`${FORMS[id].q.name} · ${FORMS[id].e.name}`, ...(has.length > 0 ? [`+ ${has.map((f) => FORMS[f].name.replace(/ Dev[i]?$/, '')).join(', ')}`] : []), ids.length > 1 ? 'Tıkla: seç · sürükle: gücünü aktar' : 'Tıkla: seç'];
    }
    return {
      size: wheelSize(ids.length),
      title,
      lines,
      items: ids.map((id, i) => ({
        id,
        letter: letters[i],
        name: FORMS[id].name,
        color: hex(FORMS[id].color),
        sel: id === m.selected,
        ang: (i / ids.length) * Math.PI * 2,
        dots: carriedOf(s, id).map((f) => hex(FORMS[f].color)),
        state: id === got ? 'got' : id === drag ? 'held' : drag && id === over ? 'over' : '',
      })),
    };
  }
}
