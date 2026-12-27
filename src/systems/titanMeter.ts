import { CFG, type MeterKind } from '../data/config';
import { TITAN_IDS, type FormId, type TitanId } from '../data/titans';

/**
 * Dev barı + iğneler. Saf mantık, sahneye dokunmaz.
 * Her iğne türü ayrı bir dev formuna dönüştürür; oyuncu elindekilerden birini seçer.
 * Bazı karakterlerin iğne istemeyen kendi formu vardır; o forma yalnızca bar tamamen dolunca dönüşülür.
 * Bar en az yarıya kadar doluysa iğneyle dönüşülebilir; dev formunda bar bir güç
 * kaynağıdır: hareket ettikçe azalır ve her güç kendi bedeli kadar bar harcar.
 */
export class TitanMeter {
  value = 0;
  active = false;
  readonly needles: Record<TitanId, number> = { ofke: 0, firtina: 0, kaya: 0, zirve: 0, isin: 0, buz: 0, haykiran: 0 };
  /** T'ye basınca dönüşülecek form. */
  selected: FormId = 'ofke';
  /** Seçili karakterin kendi formu (yoksa null). İğneyle de alınabilen bir form olabilir. */
  innate: FormId | null = null;
  /** Yiyerek kazanılmış formlar: karakterin kendi formu gibi dolu barla, iğnesiz açılır. */
  learned: FormId[] = [];

  constructor(
    readonly max: number = CFG.meter.max,
    readonly minToTransform: number = CFG.meter.max * CFG.meter.minRatio,
  ) {}

  get full() {
    return this.value >= this.max;
  }
  /** Dönüşüm eşiği aşıldı mı (iğneden bağımsız). */
  get charged() {
    return this.value >= this.minToTransform;
  }
  get totalNeedles() {
    return TITAN_IDS.reduce((n, id) => n + this.needles[id], 0);
  }

  /** Bu form oyuncunun kendisinin mi: karakterin formu ya da yiyerek kazanılmış form. */
  owns(id: FormId) {
    return id === this.innate || this.learned.includes(id);
  }

  /** Seçili form oyuncunun kendi formu mu (iğne harcamaz, dolu bar ister). */
  get usesInnate() {
    return this.owns(this.selected);
  }

  /** Bu forma dönüşmenin bir yolu var mı: kendi formu ya da elde iğnesi. */
  has(id: FormId) {
    return this.owns(id) || ((this.needles as Record<string, number>)[id] ?? 0) > 0;
  }

  /** Karakter değişince kendi formunu ayarlar; seçim geçersiz kaldıysa düzeltir. */
  setInnate(id: FormId | null) {
    this.innate = id;
    if (id !== null && this.totalNeedles === 0 && !this.learned.includes(this.selected)) this.selected = id;
    else if (!this.has(this.selected)) this.selected = id ?? TITAN_IDS.find((t) => this.needles[t] > 0) ?? this.learned[0] ?? 'ofke';
  }

  /** İğne ekler; seçili forma dönüşme yolu yoksa yeni gelen tür seçilir. */
  addNeedle(id: TitanId, count = 1) {
    this.needles[id] += count;
    if (!this.has(this.selected)) this.selected = id;
  }

  /** Yiyerek kazanılan formu ekler; zaten varsa false döner. */
  learn(id: FormId) {
    if (this.owns(id)) return false;
    this.learned.push(id);
    if (!this.has(this.selected)) this.selected = id;
    return true;
  }

  /** Formların sırası: iğneli türler, karakterin kendi formu, yiyerek kazanılanlar. */
  private get order(): FormId[] {
    return [...new Set<FormId>([...TITAN_IDS, ...(this.innate ? [this.innate] : []), ...this.learned])];
  }

  /** Dönüşülebilecek formlar: eldeki iğneler, sonra karakterin kendi formu ve yiyerek kazanılanlar. */
  options(): FormId[] {
    return this.order.filter((id) => this.has(id));
  }

  /** Çarktan seçim: dönüşülebilecek bir formu seçili yapar. */
  pick(id: FormId) {
    if (this.has(id)) this.selected = id;
    return this.selected;
  }

  /** Dönüşülebilecek bir sonraki forma (eldeki iğneler, sonra kendi formu) geçer; seçili formu döner. */
  cycle() {
    const order = this.order;
    const start = order.indexOf(this.selected);
    for (let i = 1; i <= order.length; i++) {
      const id = order[(start + i) % order.length];
      if (this.has(id)) {
        this.selected = id;
        break;
      }
    }
    return this.selected;
  }

  clearNeedles() {
    for (const id of TITAN_IDS) this.needles[id] = 0;
    this.selected = this.innate ?? this.learned[0] ?? 'ofke';
  }

  /** Dev öldürünce barı doldurur. Dev formundayken bar dolmaz. */
  addKill(kind: MeterKind, gainMult = 1) {
    if (this.active) return;
    this.value = Math.min(this.max, this.value + CFG.meter[kind] * gainMult);
  }

  /** Bu türden eldeki iğne sayısı (karakterlere özgü formlarda 0). */
  private needleOf(id: FormId) {
    return (this.needles as Record<string, number>)[id] ?? 0;
  }

  canTransform() {
    if (this.active) return false;
    // Kendi formu dolu barla iğnesiz açılır; o formun iğnesi de varsa yarım barla iğneyle açılır.
    if (this.usesInnate) return this.full || (this.charged && this.needleOf(this.selected) > 0);
    return this.charged && this.has(this.selected);
  }

  /** İğneyle dönüşüyorsa seçili türden bir iğne harcar; mevcut bar dev formunun güç havuzu olur. */
  transform() {
    if (!this.canTransform()) return false;
    if (!this.usesInnate || !this.full) this.needles[this.selected as TitanId] -= 1;
    this.active = true;
    return true;
  }

  /**
   * Dev formunda barı azaltır; bar bittiyse true döner.
   * Form yalnızca hareket ederken bar yakar: yerinde duran dev dinlenir, bar azalmaz.
   */
  tick(dt: number, drainPerSec: number, moving = true) {
    if (!this.active) return false;
    if (moving) this.value -= drainPerSec * dt;
    return this.value <= 0;
  }

  /** Dev formunda bara geri kazanım (ısırarak öldürme). */
  refund(amount: number) {
    if (this.active) this.value = Math.min(this.max, this.value + amount);
  }

  canAfford(cost: number) {
    return this.active && this.value >= cost;
  }

  /** Bir güç için bar harcar; yetmiyorsa false döner ve bar değişmez. */
  spend(cost: number) {
    if (!this.canAfford(cost)) return false;
    this.value -= cost;
    return true;
  }

  /** Dev formunda hasar almak barı azaltır. */
  hit(amount: number) {
    if (this.active) this.value -= amount;
  }

  /** Formu bitirir; artan bar insan formuna taşınır. Seçili türden iğne kalmadıysa elde olana geçer. */
  end() {
    this.active = false;
    this.value = Math.max(0, this.value);
    if (!this.has(this.selected)) this.cycle();
  }

  /** HUD için 0..1 doluluk. */
  get ratio() {
    return Math.max(0, Math.min(1, this.value / this.max));
  }
}
