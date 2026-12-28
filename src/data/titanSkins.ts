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
  { id: 'korsan', form: 'firtina', name: 'Korsan', price: 500, color: '#8a2a2a', palette: { top: 0x8a2a2a, sleeve: 0xf0ece4, legs: 0x2a2a34, boots: 0x14100c, hair: 0x1a1412, hairStyle: 'long' }, opts: { hat: 0x16161a, moustache: 0x1a1412, beard: { color: 0x1a1412 } } },
  { id: 'yeti', form: 'zirve', name: 'Yeti', price: 700, color: '#eef2f4', palette: { skin: 0x9ab0c0, top: 0xeef2f4, legs: 0xdde4e8, sleeve: 0xeef2f4, eye: 0x7ad0ff, glow: 0x7ad0ff }, opts: { fur: { color: 0xd8e0e6, tip: 0xffffff }, claws: 0x2a3440 } },
  { id: 'gunes', form: 'isin', name: 'Güneş', price: 600, color: '#f0b030', palette: { skin: 0xf0b030, top: 0xe89a20, legs: 0xd88a18, sleeve: 0xe89a20, hair: 0xfff0a0, hairStyle: 'spiky', eye: 0xffffff, glow: 0xfff4c0 }, opts: { mane: { color: 0xe86a10, tip: 0xfff0a0 } } },
  { id: 'ninja', form: 'golge', name: 'Ninja', price: 500, color: '#14141a', palette: { skin: 0x14141a, top: 0x14141a, legs: 0x101016, sleeve: 0x14141a, boots: 0x0a0a0e, hair: undefined, eye: 0xff3a3a, glow: 0xff3a3a } },
  { id: 'kor', form: 'ors', name: 'Kor Zırh', price: 800, color: '#3a2420', opts: { plating: { color: 0x2a2224, trim: 0x8a3a1a, glow: 0xff5a1a } } },
  { id: 'kedi', form: 'simsek', name: 'Kedi', price: 600, color: '#e89a4a', palette: { skin: 0xe8a868, top: 0xe89a4a, legs: 0xd88a3a, sleeve: 0xe89a4a, hair: undefined, eye: 0x7dff9a, glow: 0x7dff9a }, opts: { ears: 0xd88a3a, snout: 0xf4e4d0, claws: 0x2a1a10 } },
  { id: 'oduncu', form: 'mancinik', name: 'Oduncu', price: 500, color: '#a8342a', palette: { top: 0xa8342a, sleeve: 0xa8342a, legs: 0x34486a, boots: 0x3a2a1c, hair: 0x5a3a22, hairStyle: 'short' }, opts: { muscle: false, beard: { color: 0x5a3a22, long: true }, moustache: 0x5a3a22 } },
  { id: 'sabah', form: 'safak', name: 'Sabah Yıldızı', price: 800, color: '#f4f0e0', palette: { skin: 0xf4ead8, top: 0xf4f0e0, legs: 0xe8e0c8, sleeve: 0xf4f0e0, hair: 0xf2e08a, hairStyle: 'long', eye: 0xffe94a, glow: 0xffe94a }, opts: { mane: { color: 0xd0a030, tip: 0xfff4c0 } } },
  { id: 'boga', form: 'toslayan', name: 'Boğa', price: 700, color: '#5a3a26', palette: { skin: 0x6a4630, top: 0x5a3a26, legs: 0x4a2e1e, sleeve: 0x5a3a26, hair: undefined, eye: 0xff5a3a, glow: 0xff5a3a }, opts: { horns: 0xe8dcc4, snout: 0x3a241a, ears: 0x4a2e1e } },
  { id: 'palyaco', form: 'uzunkol', name: 'Palyaço', price: 600, color: '#e83a6a', palette: { skin: 0xf4f0ec, top: 0xe83a6a, sleeve: 0xf0c030, legs: 0x3a6ae8, boots: 0xe83a3a, hair: 0xe83a3a, hairStyle: 'wild', eye: 0x3a6ae8 }, opts: { muscle: false, hat: 0x3a9a4a, suit: { shirt: 0xf0c030, tie: 0x3a6ae8 } } },
  { id: 'zombi', form: 'anormal', name: 'Zombi', price: 500, color: '#7a8a6a', palette: { skin: 0x7a8a6a, top: 0x5a6650, legs: 0x4a4a44, sleeve: 0x7a8a6a, hair: 0x2a2a22, hairStyle: 'wild', eye: 0xd8ff5a, glow: 0xd8ff5a }, opts: { ribs: 0xe8dcc4, skullBone: 0xe8dcc4, claws: 0x2a2a1a } },
  { id: 'celikkapan', form: 'kapan', name: 'Çelik Kapan', price: 800, color: '#8a949e', palette: { skin: 0x6a727a, top: 0x5a626a, legs: 0x4e565e, sleeve: 0x5a626a, eye: 0xff4a3a, glow: 0xff4a3a }, opts: { maw: 0xc8d0d8, claws: 0xc8d0d8 } },
  { id: 'kizilkanat', form: 'kanat', name: 'Kızıl Kanat', price: 900, color: '#b8321e', palette: { skin: 0x9a4a3a, top: 0x8a3e30, legs: 0x7a3428, sleeve: 0x8a3e30, hair: 0x2a100a, eye: 0xffc04a, glow: 0xffc04a }, opts: { wings: { skin: 0xa82a1a, bone: 0x5a2018 } } },
  { id: 'koylu', form: 'saf', name: 'Köylü', price: 350, color: '#8a6a3e', palette: { top: 0xe8dcc4, sleeve: 0xe8dcc4, legs: 0x5a4630, boots: 0x3a2a1c, hair: 0x5a3a22, hairStyle: 'short' }, opts: { hat: 0xc8a45a, belly: 0.4 } },
  { id: 'soytari', form: 'trol', name: 'Soytarı', price: 850, color: '#8a3ac8', palette: { skin: 0x7c9468, top: 0x8a3ac8, sleeve: 0xf0c030, legs: 0x3a8a5a, boots: 0x8a3ac8, hair: 0xf0c030, hairStyle: 'wild' }, opts: { hat: 0x8a3ac8 } },
  { id: 'altinulu', form: 'ulu', name: 'Altın Saçlı', price: 1200, color: '#e8c05a', palette: { hair: 0xe8c05a, eye: 0x9ae8ff, glow: 0x9ae8ff }, opts: { beard: { color: 0xe8c05a, long: true } } },
  { id: 'kaplan', form: 'pence', name: 'Kaplan', price: 700, color: '#e8862a', palette: { skin: 0xe8a04a, top: 0xe8862a, legs: 0xd87a22, sleeve: 0xe8862a, hair: undefined, eye: 0xd8ff5a, glow: 0xd8ff5a }, opts: { fur: { color: 0xe8862a, tip: 0x1a1410 }, ears: 0xe8862a, snout: 0xf4e4d0, claws: 0xf4f0e0 } },
  { id: 'yakut', form: 'kristal', name: 'Yakut', price: 600, color: '#c8243a', palette: { skin: 0xc8243a, top: 0xa81c30, legs: 0x8a1626, sleeve: 0xa81c30, eye: 0xffc0c8, glow: 0xff8a9a } },
  { id: 'postaci', form: 'tasiyici', name: 'Postacı', price: 500, color: '#2a4a8a', palette: { top: 0x2a4a8a, sleeve: 0x2a4a8a, legs: 0x22386a, boots: 0x14100c }, opts: { hat: 0x2a4a8a, suit: { shirt: 0xf0ece4, tie: 0xd0a030 } } },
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
