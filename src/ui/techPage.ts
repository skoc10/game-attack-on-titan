import type { Game } from '../game';
import { storeSave } from '../core/save';
import { CALM_PRICE, SKIN_IDS, SKINS, TECH_IDS, TECHS, buyCalm, buyTech, nextTech, pickSkin, type SkinId, type TechId } from '../data/techniques';
import { buyTitanPack, pickTitanSkin, TITAN_PACK_PRICE, TITAN_SKINS, TITAN_SKIN_BY_ID } from '../data/titanSkins';
import { FORMS } from '../data/titans';

export interface TechRow {
  /** Tuş kodu (tıklama da bunu yollar) ve satırda görünen tuş adı. */
  code: string;
  key: string;
  name: string;
  sub: string;
  tag: string;
  state: 'have' | 'can' | 'poor' | 'sel';
  color?: string;
}

const costText = (gas: number, blade: number) => `${gas >= 10 ? 'çok gaz' : gas > 0 ? 'az gaz' : 'gaz yakmaz'} (${gas}) · ${blade > 0 ? `kılıç −${blade}` : 'kılıç köreltmez'}`;

/** Özellikler sayfası: U açar/kapatır. 1–8 teknik alır ya da seçer, 9 soğukkanlılık, 0 sıradaki kostüm. Yürürken de açık kalır. */
export class TechPage {
  open = false;

  constructor(private readonly game: Game) {}

  keys() {
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('KeyU')) {
      this.open = !this.open;
      g.audio.pickup();
    }
    if (!this.open) return;
    if (inp.pressed('Escape')) {
      this.open = false;
      return;
    }
    TECH_IDS.forEach((id, i) => {
      if (inp.pressed(`Digit${i + 1}`)) this.tech(id);
    });
    if (inp.pressed('Digit9')) this.calm();
    if (inp.pressed('Digit0')) {
      const s = g.save;
      this.skin(SKIN_IDS[(SKIN_IDS.indexOf(s.skin) + 1) % SKIN_IDS.length]);
    }
    for (const id of SKIN_IDS) if (inp.pressed(`Skin_${id}`)) this.skin(id);
    // P: Dev Kostüm Paketi'ni açar (karta tıklamak da olur).
    if (inp.pressed('TPack') || (inp.pressed('KeyP') && !g.save.titanPack)) this.titanPack();
    for (const d of TITAN_SKINS) if (inp.pressed(`TSkin_${d.id}`)) this.titanSkin(d.id);
  }

  private titanPack() {
    const g = this.game;
    if (!buyTitanPack(g.save)) {
      g.hud.toast(`Dev Kostüm Paketi için ◆ ${TITAN_PACK_PRICE} av puanı gerekli`);
      return;
    }
    storeSave(g.save);
    g.audio.levelUp();
    g.hud.callout('DEV KOSTÜM PAKETİ');
    g.hud.toast('Paket açıldı — dev kostümlerini tek tek alabilirsin');
  }

  private titanSkin(id: string) {
    const g = this.game;
    const d = TITAN_SKIN_BY_ID[id];
    const form = FORMS[d.form].name;
    const r = pickTitanSkin(g.save, id);
    if (r === 'locked') return;
    if (r === 'poor') {
      g.hud.toast(`${form} · ${d.name} için ◆ ${d.price} av puanı gerekli`);
      return;
    }
    storeSave(g.save);
    g.audio.pickup();
    g.hud.toast(r === 'off' ? `${form} kendi görünüşüne döndü` : `${form} artık ${d.name} kostümüyle dönüşür${g.player.mode === 'titan' ? ' (bir sonraki dönüşümde)' : ''}`);
  }

  private tech(id: TechId) {
    const g = this.game;
    const s = g.save;
    const d = TECHS[id];
    if (s.techs.includes(id)) {
      s.tech = id;
      storeSave(s);
      g.hud.toast(`${d.name} seçildi — Y ile kullan`);
      return;
    }
    if (!buyTech(s, id)) {
      g.hud.toast(`${d.name} için ◆ ${d.price} av puanı gerekli — dev öldürerek kazanılır`);
      return;
    }
    storeSave(s);
    g.audio.levelUp();
    g.hud.callout(d.name.toLocaleUpperCase('tr'));
    g.hud.toast(`${d.name} açıldı — Y ile kullan, E ile teknik değiştir`);
  }

  private calm() {
    const g = this.game;
    const s = g.save;
    if (s.calm) {
      g.hud.toast('Soğukkanlılık zaten sende');
      return;
    }
    if (!buyCalm(s)) {
      g.hud.toast(`Soğukkanlılık için ◆ ${CALM_PRICE} av puanı gerekli`);
      return;
    }
    storeSave(s);
    g.audio.levelUp();
    g.hud.toast('Soğukkanlılık: devler yaklaşınca ekran artık titremez');
  }

  private skin(id: SkinId) {
    const g = this.game;
    const s = g.save;
    const d = SKINS[id];
    if (s.skin === id) return;
    const owned = s.skins.includes(id);
    if (!pickSkin(s, id)) {
      g.hud.toast(`${d.name} kostümü için ◆ ${d.price} av puanı gerekli`);
      return;
    }
    storeSave(s);
    g.player.applySkin();
    g.audio.pickup();
    g.hud.toast(owned ? `Kostüm: ${d.name}` : `${d.name} kostümü alındı ve giyildi`);
  }

  /** L: sıradaki tekniği seçer. */
  cycle() {
    const g = this.game;
    const id = nextTech(g.save);
    if (!id) {
      g.hud.toast('Hiç tekniğin yok — U ile Özellikler sayfasından al');
      return;
    }
    storeSave(g.save);
    g.hud.toast(`Teknik: ${TECHS[id].name}`);
  }

  view(): { coins: number; techs: TechRow[]; calm: TechRow; skins: TechRow[]; pack: boolean; titanSkins: TechRow[] } | null {
    if (!this.open) return null;
    const s = this.game.save;
    const techs = TECH_IDS.map((id, i): TechRow => {
      const d = TECHS[id];
      const have = s.techs.includes(id);
      return {
        code: `Digit${i + 1}`,
        key: String(i + 1),
        name: d.name,
        sub: `${d.desc} · ${costText(d.gas, d.blade)} · bekleme ${d.cd} sn`,
        tag: s.tech === id ? 'SEÇİLİ' : have ? 'SEÇ' : `◆ ${d.price}`,
        state: s.tech === id ? 'sel' : have ? 'have' : s.coins >= d.price ? 'can' : 'poor',
      };
    });
    const calm: TechRow = {
      code: 'Digit9',
      key: '9',
      name: 'Soğukkanlılık',
      sub: 'Devler yaklaşınca ekranın titremesini durdurur',
      tag: s.calm ? 'ALINDI' : `◆ ${CALM_PRICE}`,
      state: s.calm ? 'have' : s.coins >= CALM_PRICE ? 'can' : 'poor',
    };
    const skins = SKIN_IDS.map((id): TechRow => {
      const d = SKINS[id];
      const have = s.skins.includes(id);
      return {
        code: `Skin_${id}`,
        key: '',
        name: d.name,
        sub: '',
        tag: s.skin === id ? 'GİYİLİ' : have ? 'GİY' : `◆ ${d.price}`,
        state: s.skin === id ? 'sel' : have ? 'have' : s.coins >= d.price ? 'can' : 'poor',
        color: d.cloak !== undefined ? `#${d.cloak.toString(16).padStart(6, '0')}` : undefined,
      };
    });
    // Dev kostümleri: paket kapalıyken tek kart (paketi aç); açıkken her kostüm formunun adıyla.
    const titanSkins: TechRow[] = s.titanPack
      ? TITAN_SKINS.map((d): TechRow => {
          const have = s.titanSkins.includes(d.id);
          const on = s.titanSkin[d.form] === d.id;
          return { code: `TSkin_${d.id}`, key: '', name: d.name, sub: FORMS[d.form].name, tag: on ? 'GİYİLİ' : have ? 'GİY' : `◆ ${d.price}`, state: on ? 'sel' : have ? 'have' : s.coins >= d.price ? 'can' : 'poor', color: d.color };
        })
      : [{ code: 'TPack', key: 'P', name: 'Dev Kostüm Paketi', sub: `P ya da tıkla · ${TITAN_SKINS.length} dev kostümünün kilidini açar`, tag: `◆ ${TITAN_PACK_PRICE}`, state: s.coins >= TITAN_PACK_PRICE ? 'can' : 'poor', color: 'linear-gradient(135deg,#6e9a4a,#d0a030)' }];
    return { coins: s.coins, techs, calm, skins, pack: s.titanPack, titanSkins };
  }
}
