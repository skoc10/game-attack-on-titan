import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fieldDist, sculpt, type Prim } from './sdf';

const ball = (x: number, r: number, o: Partial<Prim> = {}): Prim => ({ type: 0, x, y: 0, z: 0, m: null, a: r, b: r, c: r, flat: 1, k: 0.02, sub: false, joint: 0, mat: 0, ...o });

/** Kapalı yüzeyin hacmi (dışa bakan üçgenlerde artı). */
function volume(g: THREE.BufferGeometry) {
  const p = g.attributes.position;
  const ix = g.index!;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let v = 0;
  for (let i = 0; i < ix.count; i += 3) {
    a.fromBufferAttribute(p, ix.getX(i));
    b.fromBufferAttribute(p, ix.getX(i + 1));
    c.fromBufferAttribute(p, ix.getX(i + 2));
    v += a.dot(b.cross(c)) / 6;
  }
  return v;
}

describe('yontma aracı', () => {
  it('küre: köşeler yüzeyde, yönler dışa, hacim doğru', () => {
    const g = sculpt([ball(0, 0.2)], { cell: 0.02 });
    const p = g.attributes.position;
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getY(i), p.getZ(i));
      expect(Math.abs(r - 0.2)).toBeLessThan(0.002);
      expect((p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i)) / r).toBeGreaterThan(0.99);
    }
    expect(volume(g)).toBeCloseTo((4 / 3) * Math.PI * 0.008, 3);
  });
  it('iki eklem arasında ağırlıklar yumuşak geçer ve toplamı birdir', () => {
    const g = sculpt([ball(-0.08, 0.1), ball(0.08, 0.1, { joint: 1, mat: 1 })], { cell: 0.02, joints: 0.02 });
    const w = g.attributes.skinWeight;
    for (let i = 0; i < w.count; i++) expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 5);
    expect(g.groups.length).toBe(2);
  });
  it('oyma yüzeyi içeri alır', () => {
    const solid = [ball(0, 0.2)];
    const carved = [...solid, ball(0.2, 0.05, { sub: true })];
    expect(fieldDist(solid, 0.19, 0, 0)).toBeLessThan(0);
    expect(fieldDist(carved, 0.19, 0, 0)).toBeGreaterThan(0);
  });
});
