import type { Ability, FormId, TitanDef } from './titans';

/**
 * Her formun kendine özgü ayarları: boyunun oynadığı aralık (aynı dev her dönüşümde biraz başka boyda çıkar)
 * ve Dev Güçleri sayfasında açılan özel gücü (X).
 */
export interface FormTrait {
  /** Boy çarpanının alt ve üst sınırı. */
  size: [number, number];
  /** Dev Güçleri sayfasında açılan üçüncü güç. */
  special: Ability;
}

export const FORM_TRAITS: Record<FormId, FormTrait> = {
  ofke: { size: [0.92, 1.18], special: { kind: 'rush', name: 'Öfke Koşusu', cost: 14, cd: 7, speed: 66, time: 0.8, dmg: 270, hitRadius: 6.5, armorBreak: false } },
  firtina: { size: [0.88, 1.12], special: { kind: 'burst', name: 'Kasırga Gözü', cost: 18, cd: 9, radius: 30, dmg: 190, stun: 2.5, armorBreak: false } },
  kaya: { size: [0.95, 1.22], special: { kind: 'throw', name: 'Gövde Taşı', cost: 13, cd: 4, dmg: 290, radius: 14, speed: 85 } },
  zirve: { size: [0.94, 1.16], special: { kind: 'beam', name: 'Doruk Soluğu', cost: 26, cd: 12, dmg: 340, length: 120, width: 12, armorBreak: true } },
  isin: { size: [0.92, 1.12], special: { kind: 'burst', name: 'Işık Patlaması', cost: 24, cd: 12, radius: 36, dmg: 260, stun: 3, armorBreak: true } },
  buz: { size: [0.9, 1.15], special: { kind: 'beam', name: 'Ayaz Soluğu', cost: 18, cd: 8, dmg: 230, length: 90, width: 14, armorBreak: false } },
  haykiran: { size: [0.95, 1.12], special: { kind: 'rush', name: 'Yarma', cost: 14, cd: 7, speed: 76, time: 0.7, dmg: 300, hitRadius: 7, armorBreak: true } },
  saf: { size: [0.85, 1.25], special: { kind: 'burst', name: 'Savruk Kollar', cost: 12, cd: 8, radius: 14, dmg: 150, stun: 1.5, armorBreak: false } },
  golge: { size: [0.86, 1.14], special: { kind: 'burst', name: 'Bin Bıçak', cost: 16, cd: 8, radius: 18, dmg: 240, stun: 1.5, armorBreak: false } },
  ors: { size: [0.95, 1.14], special: { kind: 'throw', name: 'Kor Külçe', cost: 14, cd: 5, dmg: 320, radius: 15, speed: 80 } },
  simsek: { size: [0.9, 1.12], special: { kind: 'beam', name: 'Şimşek Hattı', cost: 18, cd: 7, dmg: 300, length: 140, width: 7, armorBreak: true } },
  mancinik: { size: [0.95, 1.15], special: { kind: 'rush', name: 'Yuvarlanan Kaya', cost: 16, cd: 8, speed: 58, time: 1, dmg: 260, hitRadius: 7.5, armorBreak: true } },
  safak: { size: [0.95, 1.12], special: { kind: 'beam', name: 'Tan Işığı', cost: 24, cd: 11, dmg: 330, length: 130, width: 10, armorBreak: true } },
  toslayan: { size: [0.92, 1.2], special: { kind: 'stun', name: 'Boğa Böğürtüsü', cost: 14, cd: 11, radius: 70, stun: 4.5 } },
  uzunkol: { size: [0.92, 1.2], special: { kind: 'burst', name: 'Kol Değirmeni', cost: 18, cd: 8, radius: 26, dmg: 230, stun: 2, armorBreak: false } },
  avci: { size: [0.94, 1.1], special: { kind: 'stun', name: 'Orman Çığlığı', cost: 16, cd: 12, radius: 90, stun: 5 } },
  koc: { size: [0.96, 1.12], special: { kind: 'burst', name: 'Plaka Patlaması', cost: 24, cd: 12, radius: 30, dmg: 300, stun: 3, armorBreak: true } },
  coban: { size: [0.95, 1.15], special: { kind: 'rush', name: 'Boynuz Hücumu', cost: 16, cd: 8, speed: 62, time: 0.9, dmg: 300, hitRadius: 8, armorBreak: true } },
  anormal: { size: [0.7, 1.45], special: { kind: 'stun', name: 'Çılgın Çığlık', cost: 12, cd: 9, radius: 55, stun: 4 } },
  pence: { size: [0.86, 1.16], special: { kind: 'rush', name: 'Parçalayan Çene', cost: 16, cd: 7, speed: 95, time: 0.4, dmg: 420, hitRadius: 6, armorBreak: true } },
  kristal: { size: [0.95, 1.1], special: { kind: 'throw', name: 'Kristal Mızrak', cost: 14, cd: 4, dmg: 330, radius: 11, speed: 120 } },
  muazzam: { size: [0.95, 1.14], special: { kind: 'beam', name: 'Kızgın Soluk', cost: 28, cd: 13, dmg: 420, length: 180, width: 26, armorBreak: true } },
  dag: { size: [0.95, 1.12], special: { kind: 'throw', name: 'Dağ Parçası', cost: 24, cd: 8, dmg: 460, radius: 30, speed: 110 } },
  tasiyici: { size: [0.92, 1.14], special: { kind: 'burst', name: 'Yük Savurma', cost: 14, cd: 8, radius: 20, dmg: 150, stun: 2.5, armorBreak: false } },
  kapan: { size: [0.8, 1.35], special: { kind: 'burst', name: 'Diş Fırtınası', cost: 16, cd: 7, radius: 17, dmg: 280, stun: 1.5, armorBreak: true } },
  kanat: { size: [0.88, 1.18], special: { kind: 'burst', name: 'Kanat Kasırgası', cost: 18, cd: 8, radius: 34, dmg: 170, stun: 3.5, armorBreak: false } },
  trol: { size: [0.85, 1.2], special: { kind: 'throw', name: 'Kütük Mızrağı', cost: 14, cd: 4.5, dmg: 310, radius: 13, speed: 115, log: true } },
  ulu: { size: [0.96, 1.1], special: { kind: 'beam', name: 'Kor Nefes', cost: 30, cd: 14, dmg: 520, length: 220, width: 32, armorBreak: true } },
};

/** 0..1 zarından boy çarpanı: orta boylar uçlardan sık çıkar. */
export function rollSize(range: [number, number], a: number, b = a) {
  return range[0] + (range[1] - range[0]) * ((a + b) / 2);
}

/**
 * Formu `k` kat büyütür ya da küçültür: boyla birlikte erişim, ezme alanı ve kamera uzaklığı da değişir.
 * İri olan biraz daha sert vurur ama ağırdır; ufak olan daha çeviktir.
 */
export function scaleDef(d: TitanDef, k: number): TitanDef {
  if (k === 1) return d;
  const agile = Math.pow(1 / k, 0.35);
  return {
    ...d,
    height: d.height * k,
    radius: d.radius * k,
    speed: d.speed * agile,
    sprint: d.sprint * agile,
    camDist: d.camDist * (1 + (k - 1) * 0.8),
    punch: { ...d.punch, dmg: Math.round(d.punch.dmg * Math.pow(k, 0.6)), range: d.punch.range * k, reach: d.punch.reach * k },
    slam: { ...d.slam, radius: d.slam.radius * k },
  };
}
