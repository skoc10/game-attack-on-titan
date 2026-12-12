import type { HumanoidOpts, Palette } from '../enemies/humanoid';
import type { FormId } from './titans';

/**
 * Dev kostümleri: dev formlarının görünüşünü değiştirir, gücüne dokunmaz.
 * Önce Dev Kostüm Paketi av puanıyla açılır; sonra her kostüm ayrı ayrı alınır.
 * Bir form için seçili kostüm yoksa form kendi görünüşüyle çıkar.
 */
export interface TitanSkin {
  id: string;
  form: FormId;
  name: string;
  price: number;
  /** Kartta görünen renk. */
  color: string;
  palette?: Partial<Palette>;
  opts?: Partial<HumanoidOpts>;
}

export const TITAN_PACK_PRICE = 600;

export const TITAN_SKINS: TitanSkin[] = [
  { id: 'goblin', form: 'haykiran', name: 'Goblin', price: 500, color: '#6e9a4a', palette: { skin: 0x6e9a4a, top: 0x6e9a4a, legs: 0x5e8a3e, sleeve: 0x6e9a4a, hair: undefined, eye: 0xffe14a, glow: 0xffe14a }, opts: { ears: 0x5e8a3e, claws: 0x2a2a1a, head: 1.08, bulk: 0.95 } },
  { id: 'biyikli', form: 'haykiran', name: 'Bıyıklı', price: 400, color: '#3a2a1c', palette: { hair: 0x2a1a10, hairStyle: 'short' }, opts: { moustache: 0x2a1a10 } },
  { id: 'kurt', form: 'avci', name: 'Kurt', price: 700, color: '#7a7f88', palette: { skin: 0x8a8f98, top: 0x6a6f78, legs: 0x5a5f68, sleeve: 0x6a6f78, hair: undefined, eye: 0xffd24a, glow: 0xffd24a }, opts: { muscle: false, fur: { color: 0x4a4f58, tip: 0xb8bcc4 }, ears: 0x4a4f58, claws: 0x1a1a1a, snout: 0x3a3f48 } },
  { id: 'isadami', form: 'muazzam', name: 'İş Adamı', price: 900, color: '#1e2a3a', palette: { skin: 0xd8b49c, top: 0x1e2a3a, legs: 0x1e2a3a, sleeve: 0x1e2a3a, boots: 0x14100c, hair: 0x2a1a10, hairStyle: 'short' }, opts: { muscle: false, ribs: undefined, skullBone: undefined, suit: { shirt: 0xf0ece4, tie: 0xa8242a } } },
  { id: 'patron', form: 'dag', name: 'Patron', price: 900, color: '#14100c', palette: { skin: 0xcfa88c, top: 0x16161a, legs: 0x16161a, sleeve: 0x16161a, boots: 0x0c0a08, hair: 0x8a8a8a, hairStyle: 'short' }, opts: { muscle: false, belly: 0.8, suit: { shirt: 0xf0ece4, tie: 0xd0a030 }, hat: 0x16161a, moustache: 0x8a8a8a } },
  { id: 'sovalye', form: 'ofke', name: 'Şövalye', price: 600, color: '#b8bcc4', opts: { plating: { color: 0xb8bcc4, trim: 0x6a4a2a, glow: 0xff7a1a } } },
  { id: 'altin', form: 'koc', name: 'Altın Zırh', price: 800, color: '#d0a030', palette: { hair: 0xf0e0b0 }, opts: { plating: { color: 0xd0a030, trim: 0xf4e4a0, glow: 0xfff0c0 } } },
  { id: 'kar', form: 'coban', name: 'Kar Canavarı', price: 700, color: '#e8eef2', palette: { skin: 0xb8c4cc, top: 0xe8eef2, legs: 0xd8e0e6, sleeve: 0xe8eef2, eye: 0x7ad0ff, glow: 0x7ad0ff }, opts: { fur: { color: 0xd0d8de, tip: 0xffffff } } },
  { id: 'iskelet', form: 'kaya', name: 'İskelet', price: 600, color: '#e8dcc4', palette: { eye: 0x7dff9a, glow: 0x7dff9a }, opts: { skeleton: 0xe8dcc4 } },
  { id: 'gece', form: 'buz', name: 'Gece', price: 400, color: '#1a1a2e', palette: { skin: 0x2a2a44, top: 0x1a1a2e, legs: 0x16162a, sleeve: 0x1a1a2e, eye: 0xb48aff, glow: 0xb48aff } },
];

export const TITAN_SKIN_BY_ID: Record<string, TitanSkin> = Object.fromEntries(TITAN_SKINS.map((s) => [s.id, s]));

export interface TitanSkinSave {
  coins: number;
  titanPack: boolean;
  titanSkins: string[];
  titanSkin: Partial<Record<FormId, string>>;
}

/** Dev Kostüm Paketi'ni açar. */
export function buyTitanPack(s: TitanSkinSave) {
  if (s.titanPack || s.coins < TITAN_PACK_PRICE) return false;
  s.coins -= TITAN_PACK_PRICE;
  s.titanPack = true;
  return true;
}

/**
 * Kostümü alır (yoksa) ve formuna giydirir; zaten giyiliyse çıkarır.
 * Dönen değer: 'locked' paket yok, 'poor' puan yetmiyor, 'bought' alındı ve giyildi, 'on' giyildi, 'off' çıkarıldı.
 */
export function pickTitanSkin(s: TitanSkinSave, id: string): 'locked' | 'poor' | 'bought' | 'on' | 'off' {
  const d = TITAN_SKIN_BY_ID[id];
  if (!d || !s.titanPack) return 'locked';
  let bought = false;
  if (!s.titanSkins.includes(id)) {
    if (s.coins < d.price) return 'poor';
    s.coins -= d.price;
    s.titanSkins.push(id);
    bought = true;
  }
  if (!bought && s.titanSkin[d.form] === id) {
    delete s.titanSkin[d.form];
    return 'off';
  }
  s.titanSkin[d.form] = id;
  return bought ? 'bought' : 'on';
}

/** Formun seçili kostümü (yoksa null). */
export function skinFor(s: Pick<TitanSkinSave, 'titanSkin' | 'titanSkins'>, form: FormId): TitanSkin | null {
  const id = s.titanSkin[form];
  const d = id ? TITAN_SKIN_BY_ID[id] : undefined;
  return d && d.form === form && s.titanSkins.includes(d.id) ? d : null;
}
