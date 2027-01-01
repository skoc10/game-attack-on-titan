import * as THREE from 'three';
import { LOW_POWER } from './device';
import { later } from './jobs';
import { sculptRaw, type Prim, type RawSurface, type SculptOpts } from './sculpt';

export { fieldDist, primDist, type Prim, type SculptOpts } from './sculpt';

function fill(geo: THREE.BufferGeometry, r: RawSurface) {
  geo.setAttribute('position', new THREE.BufferAttribute(r.pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(r.nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(r.col, 3));
  if (r.skinI && r.skinW) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(r.skinI, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(r.skinW, 4));
  }
  for (const [start, count, mat] of r.groups) geo.addGroup(start, count, mat);
  geo.setIndex(new THREE.BufferAttribute(r.index, 1));
  geo.computeBoundingSphere();
  return geo;
}

/** Biçimlerden tek parça geometri kurar ve bitene dek bekler. */
export const sculpt = (prims: Prim[], o: SculptOpts) => fill(new THREE.BufferGeometry(), sculptRaw(prims, o));

const waiting = new WeakMap<THREE.BufferGeometry, (() => void)[]>();
let pending = 0;

/** Arka planda yontulmayı bekleyen yüzey sayısı. */
export const sculptsPending = () => pending;

/** Boş bir geometri döndürür; yüzey arka planda yontulup içine konur. O zamana dek (~0,1 sn) hiçbir şey çizilmez. */
export function sculptLater(prims: Prim[], opts: SculptOpts): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  waiting.set(geo, []);
  pending++;
  // Dokunmatik cihazda ızgara seyrektir: üçgen sayısı ve yontma süresi yarıya iner.
  later({ prims, opts: LOW_POWER ? { ...opts, cell: opts.cell * 1.3 } : opts }, (raw: RawSurface) => {
    fill(geo, raw);
    pending--;
    const done = waiting.get(geo) ?? [];
    waiting.delete(geo);
    for (const f of done) f();
  });
  return geo;
}

/** Geometri hazırsa hemen, değilse yontma bitince çalışır. */
export function whenSculpted(geo: THREE.BufferGeometry, f: () => void) {
  const l = waiting.get(geo);
  if (l) l.push(f);
  else f();
}
