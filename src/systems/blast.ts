import { CFG } from '../data/config';

/** Dönüşüm patlamasının yarıçapı: boyla büyür; dev yıkıcılarda kat kat, dev patlamada sur boyunu bulur. */
export function blastRadius(height: number, colossal: boolean, mega: boolean) {
  const B = CFG.blast;
  return (B.base + height * B.perM) * (colossal ? B.colossal : 1) * (mega ? B.mega : 1);
}
