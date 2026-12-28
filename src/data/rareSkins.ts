import type { HumanoidOpts, Palette } from '../enemies/humanoid';
import type { FormId } from './titans';

/**
 * Özel kostümler: parayla alınmaz, listeden seçilmez. Her dönüşümde zar atılır; şansın tutarsa dev o görünüşle çıkar.
 * O sırada L'ye basarsan görünüş senin olur ve sonra istediğin zaman onunla dönüşürsün.
 * Yalnızca görünüşü ve biraz da boyu değiştirir, gücü değiştirmez.
 */
export type Rarity = 'nadir' | 'destansi' | 'efsane';

/** Bir görünüşün tek dönüşümde çıkma olasılığı. */
export const RARITY: Record<Rarity, { name: string; chance: number; color: string }> = {
  nadir: { name: 'Nadir', chance: 0.12, color: '#6fb4ff' },
  destansi: { name: 'Destansı', chance: 0.06, color: '#c08aff' },
  efsane: { name: 'Efsane', chance: 0.025, color: '#ffc04a' },
};

export interface RareSkin {
  id: string;
  form: FormId;
  name: string;
  rarity: Rarity;
  /** Kartta görünen renk. */
  color: string;
  /** Bu görünüşün boyu, formun boyunun kaç katı (verilmezse 1). */
  size?: number;
  palette?: Partial<Palette>;
  opts?: Partial<HumanoidOpts>;
}

export const RARE_SKINS: RareSkin[] = [
  // Pençe Devi'nin çeşitleri: her birinin yüzü, postu ve boyu başka.
  { id: 'kemikcene', form: 'pence', name: 'Kemik Çene', rarity: 'nadir', color: '#efe6d2', size: 0.92, palette: { skin: 0xc4b49c, top: 0xb8a88e, legs: 0xa89a82, sleeve: 0xb8a88e, hair: undefined, eye: 0xff5a3a, glow: 0xff5a3a }, opts: { maw: 0xfff8e8, ribs: 0xf4ecd8, skullBone: 0xf4ecd8, boneFace: 0xf4ecd8, claws: 0xf4ecd8, bulk: 0.78 } },
  { id: 'bataklik', form: 'pence', name: 'Bataklık', rarity: 'nadir', color: '#5a7a3e', size: 1.12, palette: { skin: 0x5a6e44, top: 0x50643c, legs: 0x445634, sleeve: 0x50643c, hair: 0x2e4424, hairStyle: 'long', eye: 0xd8ff5a, glow: 0xd8ff5a }, opts: { boneFace: undefined, maw: 0xd8d0a8, horns: 0x6a6248, claws: 0x2a2a1c, bulk: 1.02 } },
  { id: 'geceavi', form: 'pence', name: 'Gece Avcısı', rarity: 'destansi', color: '#2a2440', palette: { skin: 0x1e1b2c, top: 0x1a1826, legs: 0x15131f, sleeve: 0x1a1826, hair: 0x5a3a9a, hairStyle: 'wild', eye: 0xb06aff, glow: 0xb06aff }, opts: { boneFace: 0x3a3450, maw: 0xd8ccff, claws: 0x8a5aff } },
  { id: 'alevyele', form: 'pence', name: 'Alev Yele', rarity: 'destansi', color: '#ff6a1a', palette: { skin: 0x4a2418, top: 0x4a2418, legs: 0x3c1c12, sleeve: 0x4a2418, hair: 0xff6a1a, hairStyle: 'wild', eye: 0xffd24a, glow: 0xff7a1a }, opts: { cracks: true, muscle: true, boneFace: 0x2a1612, claws: 0xff9a3a } },
  { id: 'buzdis', form: 'pence', name: 'Buz Diş', rarity: 'destansi', color: '#bfe8ff', size: 0.86, palette: { skin: 0xb4ccd8, top: 0xcfe0ea, legs: 0xb8ccd8, sleeve: 0xcfe0ea, hair: undefined, eye: 0x4ad0ff, glow: 0x4ad0ff }, opts: { fur: { color: 0x9ab8c8, tip: 0xf4fbff }, boneFace: undefined, maw: 0xdff6ff, claws: 0x7ad0ff, ears: 0x9ab8c8 } },
  { id: 'altincene', form: 'pence', name: 'Altın Çene', rarity: 'efsane', color: '#f0c040', size: 1.08, palette: { skin: 0x3a2c1c, top: 0x3a2c1c, legs: 0x302416, sleeve: 0x3a2c1c, hair: 0xe8b84a, eye: 0xfff0a0, glow: 0xffd24a }, opts: { boneFace: 0xe8b83a, maw: 0xffe28a, claws: 0xf0c040, cracks: true } },
  { id: 'atesgoz', form: 'pence', name: 'Yaşlı Pençe', rarity: 'efsane', color: '#8a8478', size: 1.28, palette: { skin: 0x6e6a62, top: 0x66625a, legs: 0x5a564e, sleeve: 0x66625a, hair: 0xd8d4cc, hairStyle: 'mane', eye: 0xff3a2a, glow: 0xff3a2a }, opts: { boneFace: undefined, maw: 0xe8dcc0, beard: { color: 0xd8d4cc, long: true }, claws: 0x2a2622, bulk: 1.05 } },
  // Kapan Devi ve Kanat Devi
  { id: 'pasli', form: 'kapan', name: 'Paslı Kapan', rarity: 'nadir', color: '#8a4a2a', palette: { skin: 0x8a5a42, top: 0x7a4a34, legs: 0x6a3e2a, sleeve: 0x7a4a34, eye: 0xffa04a, glow: 0xffa04a }, opts: { maw: 0x9aa0a6, plateColor: 0x7a4a34, armor: true } },
  { id: 'zehir', form: 'kapan', name: 'Zehir Diş', rarity: 'destansi', color: '#7dff5a', size: 0.88, palette: { skin: 0x3e5a3a, top: 0x3e5a3a, legs: 0x324a2e, sleeve: 0x3e5a3a, eye: 0x9aff5a, glow: 0x9aff5a }, opts: { cracks: true, muscle: true, maw: 0xc8ff9a } },
  { id: 'kuzgun', form: 'kanat', name: 'Kuzgun', rarity: 'nadir', color: '#1c1c24', palette: { skin: 0x2a2a34, top: 0x202028, legs: 0x1a1a22, sleeve: 0x202028, hair: 0x101014, hairStyle: 'wild', eye: 0xffe04a, glow: 0xffe04a }, opts: { wings: { skin: 0x16161e, bone: 0x3a3a48 } } },
  { id: 'gokkusagi', form: 'kanat', name: 'Şafak Kanadı', rarity: 'efsane', color: '#ffb0d0', size: 1.15, palette: { skin: 0xf2dcd0, top: 0xf2dcd0, legs: 0xe8ccc0, sleeve: 0xf2dcd0, hair: 0xfff0d0, hairStyle: 'long', eye: 0xff8ab0, glow: 0xffb0d0 }, opts: { wings: { skin: 0xff9ac0, bone: 0xfff4e0 } } },
  // Trol Dev ve Saf Dev
  { id: 'dereali', form: 'trol', name: 'Dere Trolü', rarity: 'nadir', color: '#5aa0a8', size: 0.92, palette: { skin: 0x5e8a90, top: 0x5e8a90, legs: 0x527c82, sleeve: 0x5e8a90, hair: 0x2a5a5e, hairStyle: 'long', eye: 0xc8f8ff, glow: 0x8ae8f0 }, opts: { ears: 0x5e8a90 } },
  { id: 'magaratrolu', form: 'trol', name: 'Mağara Trolü', rarity: 'destansi', color: '#7a7468', size: 1.18, palette: { skin: 0x7e786c, top: 0x7e786c, legs: 0x706a60, sleeve: 0x7e786c, hair: undefined, eye: 0xffa04a, glow: 0xffa04a }, opts: { ears: 0x7e786c, horns: 0xd8ccb0, muscle: true, claws: 0x3a342a } },
  { id: 'gulec', form: 'saf', name: 'Güleç', rarity: 'nadir', color: '#f0c8a8', size: 1.12, palette: { skin: 0xe4bc9e, top: 0xe4bc9e, legs: 0xdab092, sleeve: 0xe4bc9e, hair: 0xd9b860, hairStyle: 'long' }, opts: { face: 4, head: 1.35 } },
  { id: 'ihtiyar', form: 'saf', name: 'İhtiyar', rarity: 'destansi', color: '#b8b0a4', size: 0.92, palette: { hair: 0xd8d4cc, hairStyle: 'short' }, opts: { face: 8, bulk: 0.86, belly: 0.1, beard: { color: 0xd8d4cc, long: true } } },
  // Dev yıkıcılar
  { id: 'kulbuhari', form: 'ulu', name: 'Kül Ulu', rarity: 'destansi', color: '#4a4648', size: 1.06, palette: { skin: 0x3a3638, top: 0x343032, legs: 0x2c282a, sleeve: 0x343032, hair: 0x0c0a0a, eye: 0xff4a1a, glow: 0xff4a1a }, opts: { cracks: true, beard: { color: 0x0c0a0a, long: true } } },
  { id: 'magma', form: 'muazzam', name: 'Magma', rarity: 'destansi', color: '#ff5a1a', palette: { skin: 0x2e1a16, top: 0x2a1814, legs: 0x241410, sleeve: 0x2a1814, eye: 0xffc04a, glow: 0xff6a1a }, opts: { cracks: true, skullBone: 0x1a1210, ribs: 0x1a1210 } },
  { id: 'buzdag', form: 'dag', name: 'Buzdağı', rarity: 'destansi', color: '#a8d8f0', palette: { skin: 0x9ac4d8, top: 0x8ab8d0, legs: 0x7aa8c0, sleeve: 0x8ab8d0, eye: 0xe8ffff, glow: 0x9ae8ff }, opts: { cracks: true } },
  // Öbür formlar
  { id: 'kizilofke', form: 'ofke', name: 'Kızıl Öfke', rarity: 'nadir', color: '#b8281a', palette: { skin: 0x9a2a1e, top: 0x8a2418, legs: 0x7a1e14, sleeve: 0x8a2418, hair: 0x1a0c08, hairStyle: 'wild', eye: 0xffe04a, glow: 0xffa01a }, opts: { muscle: true, cracks: true, face: 6 } },
  { id: 'sis', form: 'firtina', name: 'Sis Yürüyen', rarity: 'nadir', color: '#c8d4dc', size: 1.1, palette: { skin: 0xc8d4dc, top: 0xb8c4cc, legs: 0xa8b4bc, sleeve: 0xb8c4cc, hair: 0xf4f8fa, hairStyle: 'long', eye: 0xffffff, glow: 0xe8f8ff } },
  { id: 'yosun', form: 'kaya', name: 'Yosunlu Kaya', rarity: 'nadir', color: '#5a7a4a', size: 1.1, palette: { skin: 0x6a7458, top: 0x5e6a4c, legs: 0x525e42, sleeve: 0x5e6a4c }, opts: { fur: { color: 0x3a5a2e, tip: 0x8ab05a } } },
  { id: 'obsidyen', form: 'zirve', name: 'Obsidyen', rarity: 'nadir', color: '#241a30', size: 1.08, palette: { skin: 0x241c2e, top: 0x201828, legs: 0x1a1422, sleeve: 0x201828, eye: 0xd06aff, glow: 0xd06aff }, opts: { cracks: true } },
  { id: 'tutulma', form: 'isin', name: 'Tutulma', rarity: 'destansi', color: '#1a1420', palette: { skin: 0x1c1822, top: 0x18141e, legs: 0x141018, sleeve: 0x18141e, hair: 0xff9a2a, hairStyle: 'spiky', eye: 0xffb04a, glow: 0xffb04a }, opts: { cracks: true } },
  { id: 'kirmizibuz', form: 'buz', name: 'Kan Buzu', rarity: 'nadir', color: '#d85a6a', palette: { skin: 0xd8a0a8, top: 0xc87a86, legs: 0xb86a76, sleeve: 0xc87a86, eye: 0xff3a4a, glow: 0xff3a4a } },
  { id: 'aksacli', form: 'haykiran', name: 'Ak Saçlı', rarity: 'destansi', color: '#e8e4dc', palette: { hair: 0xf0ece4, eye: 0xff4a3a, glow: 0xff4a3a }, opts: { face: 6 } },
  { id: 'golgekral', form: 'golge', name: 'Gölge Bey', rarity: 'destansi', color: '#3a1a4a', size: 1.2, palette: { eye: 0xff2a5a, glow: 0xff2a5a, hair: 0x1a0a20, hairStyle: 'long' }, opts: { horns: 0x2a1a30, claws: 0x6a2a8a } },
  { id: 'korors', form: 'ors', name: 'Beyaz Demir', rarity: 'nadir', color: '#e4e8ec', opts: { plating: { color: 0xd8dee4, trim: 0x8a9aa8, glow: 0x6ad0ff } } },
  { id: 'morsimsek', form: 'simsek', name: 'Mor Şimşek', rarity: 'nadir', color: '#9a5aff', palette: { skin: 0x2e2444, top: 0x2a203e, legs: 0x241a36, sleeve: 0x2a203e, hair: 0xd8b0ff, hairStyle: 'spiky', eye: 0xc88aff, glow: 0xc88aff }, opts: { cracks: true } },
  { id: 'tasocagi', form: 'mancinik', name: 'Taş Ocağı', rarity: 'nadir', color: '#9a9488', size: 1.08, palette: { skin: 0x8e887c, top: 0x847e72, legs: 0x767066, sleeve: 0x847e72 }, opts: { muscle: false, armor: true, plateColor: 0x6e685e } },
  { id: 'geceyarisi', form: 'safak', name: 'Gece Yarısı', rarity: 'nadir', color: '#1e2a5a', palette: { skin: 0x24305e, top: 0x1e2a54, legs: 0x182248, sleeve: 0x1e2a54, hair: 0xd0d8f0, hairStyle: 'mane', eye: 0xffffff, glow: 0xbfd0ff } },
  { id: 'tunctos', form: 'toslayan', name: 'Tunç Boynuz', rarity: 'nadir', color: '#b07a3a', palette: { skin: 0x9a6a36, top: 0x8e602e, legs: 0x7e5426, sleeve: 0x8e602e, eye: 0xfff0a0, glow: 0xffd24a }, opts: { horns: 0xd0a030 } },
  { id: 'orumcek', form: 'uzunkol', name: 'Örümcek', rarity: 'destansi', color: '#1a1a1a', palette: { skin: 0x26221f, top: 0x201c1a, legs: 0x1a1715, sleeve: 0x201c1a, hair: undefined, eye: 0xff2a2a, glow: 0xff2a2a }, opts: { claws: 0x8a1a1a, fur: { color: 0x16130f, tip: 0x5a1a14 } } },
  { id: 'gumus', form: 'avci', name: 'Gümüş Avcı', rarity: 'destansi', color: '#d0d8e0', palette: { skin: 0xd8c8c0, top: 0xa8b0ba, legs: 0x98a0aa, sleeve: 0xa8b0ba, hair: 0xf0f4f8, eye: 0x7ad0ff, glow: 0x7ad0ff } },
  { id: 'karazirh', form: 'koc', name: 'Kara Zırh', rarity: 'destansi', color: '#1c1e22', palette: { eye: 0xff2a2a, glow: 0xff2a2a }, opts: { plating: { color: 0x1c1e22, trim: 0x7a1a1a, glow: 0xff2a1a } } },
  { id: 'karakoc', form: 'coban', name: 'Kara Sürü', rarity: 'nadir', color: '#1e1a18', size: 1.1, palette: { skin: 0x2a2420, top: 0x2a2420, legs: 0x241e1a, eye: 0xff5a2a, glow: 0xff5a2a }, opts: { fur: { color: 0x14110f, tip: 0x4a3a30 }, horns: 0xe8dcc4 } },
  { id: 'ikiz', form: 'anormal', name: 'Kahkaha', rarity: 'nadir', color: '#f0b8a0', size: 1.2, palette: { hair: 0xe0b850, hairStyle: 'wild' }, opts: { face: 4, head: 1.45 } },
  { id: 'zumrut', form: 'kristal', name: 'Zümrüt', rarity: 'nadir', color: '#3ac87a', palette: { skin: 0xc8f0d8, top: 0x9ae0b8, legs: 0x7ad0a0, sleeve: 0x9ae0b8, eye: 0x1aff8a, glow: 0x4affa0 } },
  { id: 'colgezgini', form: 'tasiyici', name: 'Çöl Gezgini', rarity: 'nadir', color: '#d8b47a', palette: { skin: 0xc8a470, top: 0xb89460, legs: 0xa88454, sleeve: 0xb89460, hair: 0x3a2a1a, hairStyle: 'neat' }, opts: { beard: { color: 0x3a2a1a, long: true } } },
];

export const RARE_BY_ID: Record<string, RareSkin> = Object.fromEntries(RARE_SKINS.map((s) => [s.id, s]));

/** Formun özel görünüşleri. */
export const raresOf = (form: FormId) => RARE_SKINS.filter((s) => s.form === form);

export interface RareSave {
  /** En az bir kez çıkmış görünüşler. */
  rareSeen: string[];
  /** L ile alınmış görünüşler: istenince giyilir. */
  rareOwned: string[];
  /** Her formun giyili özel görünüşü (yoksa zar atılır). */
  rareOn: Partial<Record<FormId, string>>;
}

/** 0..1 arası zarla bu dönüşümde çıkan görünüş; çoğu zaman null (olağan görünüş). */
export function rollRare(form: FormId, roll: number): RareSkin | null {
  let acc = 0;
  for (const s of raresOf(form)) {
    acc += RARITY[s.rarity].chance;
    if (roll < acc) return s;
  }
  return null;
}

/** Bu dönüşümün özel görünüşü: giyili olan varsa o, yoksa zarla çıkan. Çıkan görünüş görüldü sayılır. */
export function rareFor(s: RareSave, form: FormId, roll: number): RareSkin | null {
  const on = s.rareOn[form];
  const worn = on ? RARE_BY_ID[on] : undefined;
  if (worn && worn.form === form && s.rareOwned.includes(worn.id)) return worn;
  const out = rollRare(form, roll);
  if (out && !s.rareSeen.includes(out.id)) s.rareSeen.push(out.id);
  return out;
}

/** Üstündeki görünüşü kalıcı olarak alır; zaten alınmışsa false döner. */
export function claimRare(s: RareSave, id: string) {
  if (!RARE_BY_ID[id] || s.rareOwned.includes(id)) return false;
  s.rareOwned.push(id);
  if (!s.rareSeen.includes(id)) s.rareSeen.push(id);
  return true;
}

/** Alınmış görünüşü giydirir ya da çıkarır; alınmamış görünüş seçilemez. */
export function toggleRare(s: RareSave, id: string): 'locked' | 'on' | 'off' {
  const d = RARE_BY_ID[id];
  if (!d || !s.rareOwned.includes(id)) return 'locked';
  if (s.rareOn[d.form] === id) {
    delete s.rareOn[d.form];
    return 'off';
  }
  s.rareOn[d.form] = id;
  return 'on';
}
