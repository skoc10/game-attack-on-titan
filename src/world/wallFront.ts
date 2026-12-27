import * as THREE from 'three';
import type { Game } from '../game';
import type { Humanoid } from '../enemies/humanoid';
import { CFG } from '../data/config';
import { breachSpot } from './breaker';
import { HALF_T } from './layout';

const W = CFG.world;
const v = new THREE.Vector3();

/** Devin önündeki halka sur: yüzünü döneceği yön ve sura olan boşluk (m). */
export interface WallFront {
  yaw: number;
  gap: number;
}

/** (x, z)'nin `reach` m yakınındaki halka sur; `breachable` ise yalnızca gedik açılabilecek yerler sayılır. */
export function wallFront(x: number, z: number, reach: number, breachable = true): WallFront | null {
  const r = Math.hypot(x, z);
  const ang = Math.atan2(x, z);
  if (breachable && !breachSpot(x, z, reach)) return null;
  for (const w of W.walls) {
    const off = Math.abs(r - w.r) - HALF_T;
    if (off > reach) continue;
    return { yaw: r < w.r ? ang : ang + Math.PI, gap: off };
  }
  return null;
}

/** Ellerin sura rahatça dayandığı boşluk. */
export const standGap = (h: number) => h * 0.37;

/** Surdan uzun devlerin kolları surun tepesine iner: omuz açısına eklenecek pay. */
export function armDrop(h: number) {
  return Math.asin(Math.max(0, Math.min(0.85, (h * 0.79 - W.wallH + 2) / (h * 0.36))));
}

/** Eller sura bastırırken dökülen kırıntılar, toz ve yer sarsıntısı. */
export function wallCrumbs(g: Game, b: Humanoid, yaw: number, h: number, push: number) {
  const dist = Math.hypot(g.player.pos.x - b.root.position.x, g.player.pos.z - b.root.position.z);
  if (dist > 700) return;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  for (const hand of [b.handL, b.handR]) {
    hand.getWorldPosition(v);
    v.x += fx * h * 0.02;
    v.z += fz * h * 0.02;
    v.y = Math.min(v.y, W.wallH + 1);
    // İrili ufaklı taş kırıntıları surun yüzünden aşağı dökülür.
    for (let i = 0; i < 2 + push * 4; i++) {
      const side = (Math.random() - 0.5) * h * 0.16;
      g.particles.emit(v.x + fz * side - fx * Math.random(), v.y - Math.random() * h * 0.05, v.z - fx * side - fz * Math.random(), -fx * (1 + Math.random() * 5) + (Math.random() - 0.5) * 3, Math.random() * 3 - 1, -fz * (1 + Math.random() * 5) + (Math.random() - 0.5) * 3, 1.6 + Math.random(), Math.random() < 0.5 ? 0xb8b0a0 : 0x8f887a, -26, 0.5 + Math.random() * 1.3 * push, -0.1);
    }
    g.smoke.burst(v, 1, 2 + push * 2, 2, 0xa8a090, h * 0.05, -1.5, 1.5 + h * 0.04, 1.6);
  }
  g.shakeCam(Math.max(0, 0.28 * push * (1 - dist / 420)));
}
