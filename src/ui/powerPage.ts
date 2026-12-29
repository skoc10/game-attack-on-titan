import type { Game } from '../game';
import { storeSave } from '../core/save';
import { RARITY, RARE_BY_ID, RARE_SKINS, raresOf, toggleRare } from '../data/rareSkins';
import { FORM_TRAITS } from '../data/formTraits';
import { FORM_IDS, FORMS, hex, type FormId } from '../data/titans';
import { hasPower, masteryLevel, masteryMult, masteryNeed, MAX_MASTERY, POWER_NODES, powerPoints, POWERS, canUnlock, unlockPower, type PowerNode } from '../systems/mastery';

export interface PowerRow {
  code: string;
  key: string;
  name: string;
  sub: string;
  tag: string;
  state: 'have' | 'can' | 'poor';
}

export interface RareCard {
  code: string;
  name: string;
  color: string;
  /** Nadirlik adı, rengi ve bir dönüşümde çıkma olasılığı (%). */
  rarity: string;
  rarityColor: string;
  tag: string;
  state: 'sel' | 'have' | 'poor';
}

export interface FormTab {
  code: string;
  name: string;
  color: string;
  level: number;
  sel: boolean;
  /** Oyuncu bu deve dönüşebiliyor mu. */
  own: boolean;
}

const pct = (n: number) => String(Math.round(n * 1000) / 10).replace('.', ',');

/**
 * Dev Güçleri sayfası: L açar/kapatır. Isırdıkça ve güç kullandıkça dolan ustalık puanlarıyla formun güçleri açılır (1–6);
 * altta formun şansla çıkan özel görünüşleri durur: alınmamış olan yalnızca görülür, alınmış olan giyilir.
 * 9 ve 0 önceki ve sonraki deve geçer.
 */
export class PowerPage {
  open = false;
  private form: FormId = 'ofke';

  constructor(private readonly game: Game) {}

  show(form: FormId) {
    this.form = form;
    this.open = true;
    this.game.audio.pickup();
  }

  keys() {
    const inp = this.game.input;
    if (!this.open) return;
    if (inp.pressed('KeyL') || inp.pressed('Escape')) {
      this.open = false;
      inp.consume('KeyL'); // aynı basış sayfayı yeniden açmasın
      return;
    }
    const at = FORM_IDS.indexOf(this.form);
    if (inp.pressed('Digit9')) this.form = FORM_IDS[(at + FORM_IDS.length - 1) % FORM_IDS.length];
    if (inp.pressed('Digit0')) this.form = FORM_IDS[(at + 1) % FORM_IDS.length];
    for (const id of FORM_IDS) if (inp.pressed(`PForm_${id}`)) this.form = id;
    POWER_NODES.forEach((n, i) => {
      if (inp.pressed(`Digit${i + 1}`)) this.unlock(n);
    });
    for (const s of RARE_SKINS) if (inp.pressed(`Rare_${s.id}`)) this.wear(s.id);
  }

  private unlock(node: PowerNode) {
    const g = this.game;
    const s = g.save;
    const d = POWERS[node];
    const f = this.form;
    if (hasPower(s, f, node)) {
      g.hud.toast(`${this.label(node)} zaten açık`);
      return;
    }
    if (!unlockPower(s, f, node)) {
      g.hud.toast(d.req && !hasPower(s, f, d.req) ? `Önce ${POWERS[d.req].name} gerekli` : `${d.cost} güç puanı gerekli — bu devle ısır, vur ve güç kullan`);
      return;
    }
    storeSave(s);
    g.audio.levelUp();
    g.hud.callout(this.label(node).toLocaleUpperCase('tr'));
    g.hud.toast(`${FORMS[f].name}: ${this.label(node)} açıldı${node === 'ozel' ? ' — dev formunda X' : ''}`);
    if (g.player.mode === 'titan' && (g.player.titan.def.id === f || g.player.titan.setId === f)) g.player.titan.refreshPowers();
  }

  private wear(id: string) {
    const g = this.game;
    const d = RARE_BY_ID[id];
    const r = toggleRare(g.save, id);
    if (r === 'locked') {
      g.hud.toast(`${d.name} parayla alınmaz ve seçilmez — ${FORMS[d.form].name} olarak dönüşünce şansla çıkar, o sırada L’ye bas`);
      return;
    }
    storeSave(g.save);
    g.audio.pickup();
    g.hud.toast(r === 'off' ? `${FORMS[d.form].name} yeniden şansına göre dönüşür` : `${FORMS[d.form].name} artık hep ${d.name} görünüşüyle dönüşür`);
  }

  /** Güç satırının adı: özel güç, Q ve E formun kendi güçlerinin adıyla yazılır. */
  private label(n: PowerNode) {
    const f = FORMS[this.form];
    return n === 'ozel' ? FORM_TRAITS[this.form].special.name : n === 'q' ? `${f.q.name} ustalığı` : n === 'e' ? `${f.e.name} ustalığı` : POWERS[n].name;
  }

  view(): { name: string; tagline: string; color: string; level: number; max: boolean; points: number; from: number; next: number; bonus: number; pts: number; height: string; tabs: FormTab[]; rows: PowerRow[]; rares: RareCard[] } | null {
    if (!this.open) return null;
    const s = this.game.save;
    const m = this.game.meter;
    const f = this.form;
    const d = FORMS[f];
    const points = s.mastery[f] ?? 0;
    const level = masteryLevel(points);
    const size = FORM_TRAITS[f].size;
    return {
      name: d.name,
      tagline: d.tagline,
      color: hex(d.color),
      level,
      max: level >= MAX_MASTERY,
      points,
      from: level === 0 ? 0 : masteryNeed(level),
      next: masteryNeed(Math.min(MAX_MASTERY, level + 1)),
      bonus: Math.round((masteryMult(points) - 1) * 100),
      pts: powerPoints(s, f),
      height: `${Math.round(d.height * size[0])}–${Math.round(d.height * size[1])} m`,
      tabs: FORM_IDS.map((id) => ({ code: `PForm_${id}`, name: FORMS[id].name.replace(' Devi', '').replace(' Dev', ''), color: hex(FORMS[id].color), level: masteryLevel(s.mastery[id] ?? 0), sel: id === f, own: m.has(id) })),
      rows: POWER_NODES.map((n, i): PowerRow => {
        const p = POWERS[n];
        const have = hasPower(s, f, n);
        const locked = p.req !== null && !hasPower(s, f, p.req);
        return {
          code: `Digit${i + 1}`,
          key: String(i + 1),
          name: this.label(n),
          sub: p.desc + (locked ? ` · önce ${POWERS[p.req!].name}` : ''),
          tag: have ? 'AÇIK' : `${p.cost} PUAN`,
          state: have ? 'have' : canUnlock(s, f, n) ? 'can' : 'poor',
        };
      }),
      rares: raresOf(f).map((r): RareCard => {
        const own = s.rareOwned.includes(r.id);
        const on = s.rareOn[f] === r.id;
        const R = RARITY[r.rarity];
        return {
          code: `Rare_${r.id}`,
          name: r.name,
          color: r.color,
          rarity: `${R.name} · %${pct(R.chance)}`,
          rarityColor: R.color,
          tag: on ? 'GİYİLİ' : own ? 'GİY' : s.rareSeen.includes(r.id) ? 'KAÇIRDIN' : 'ŞANSLA ÇIKAR',
          state: on ? 'sel' : own ? 'have' : 'poor',
        };
      }),
    };
  }
}
