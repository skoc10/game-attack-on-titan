import * as THREE from 'three';
import { woodMaterial } from '../core/masonry';
import type { Game } from '../game';
import { CFG } from '../data/config';
import { DOORS, HALF_T, type Door } from './layout';

const W = CFG.world;
const REACH = 6;

/**
 * Taç Suru'nun kapı kanatları: demir parmaklıklı ahşap kapılar. Kapalıyken geçit vermez;
 * kapının iki yanındaki kırmızı düğmeye E ile basılınca yukarı kalkar, yeniden basılınca iner.
 * Açık bırakılan kapı, avcı uzaklaşınca kendiliğinden kapanır.
 */
export class Gates {
  private readonly leaves: THREE.Group[] = [];
  private readonly buttons: { door: Door; x: number; z: number; knob: THREE.Mesh }[] = [];
  /** Her kapının açık kalma süresi (sn); 0'da kapanır. */
  private readonly hold: number[] = [];

  constructor(private readonly game: Game) {
    const wood = woodMaterial(0x4a3626);
    const iron = new THREE.MeshLambertMaterial({ color: 0x2c2f33 });
    const post = new THREE.MeshLambertMaterial({ color: 0x5a5d62 });
    const red = new THREE.MeshBasicMaterial({ color: 0xd8402e });
    const w = W.gateHalfW * 2;
    const h = W.gateH;
    for (const d of DOORS) {
      d.open = 0;
      d.want = false;
      const y = game.world.heightAt(d.x, d.z) - 1;
      const leaf = new THREE.Group();
      leaf.add(new THREE.Mesh(new THREE.BoxGeometry(w, h + 1, 1.2), wood));
      // Demir kuşaklar ve dikmeler.
      for (let i = 0; i < 5; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.6, 1.5), iron);
        bar.position.y = -h / 2 + 1.5 + i * ((h - 2) / 4);
        leaf.add(bar);
      }
      for (let i = 0; i < 6; i++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, h + 1, 1.5), iron);
        bar.position.x = -w / 2 + 0.6 + i * ((w - 1.2) / 5);
        leaf.add(bar);
      }
      leaf.position.set(d.x, y + (h + 1) / 2, d.z);
      leaf.rotation.y = d.g;
      leaf.userData.baseY = y + (h + 1) / 2;
      game.scene.add(leaf);
      this.leaves.push(leaf);
      this.hold.push(0);
      // Düğmeler: kapının iç ve dış yüzünde, geçidin kenarında birer direk.
      const tx = Math.cos(d.g);
      const tz = -Math.sin(d.g);
      for (const side of [-1, 1]) {
        const bx = d.x + Math.sin(d.g) * side * (HALF_T + 3.5) + tx * (W.gateHalfW - 1.5);
        const bz = d.z + Math.cos(d.g) * side * (HALF_T + 3.5) + tz * (W.gateHalfW - 1.5);
        const by = game.world.heightAt(bx, bz);
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.5, 0.5), post);
        p.position.set(bx, by + 0.75, bz);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), red);
        knob.position.set(bx, by + 1.65, bz);
        game.scene.add(p, knob);
        this.buttons.push({ door: d, x: bx, z: bz, knob });
      }
    }
  }

  /** Oyuncunun elinin yetiştiği düğme (yoksa null). */
  near(pos: THREE.Vector3) {
    let best: (typeof this.buttons)[number] | null = null;
    let bd = REACH;
    for (const b of this.buttons) {
      const d = Math.hypot(b.x - pos.x, b.z - pos.z);
      if (d < bd && Math.abs(pos.y - b.knob.position.y) < 6) {
        bd = d;
        best = b;
      }
    }
    return best;
  }

  /** E: yakındaki düğmeye basar. Basıldıysa true döner. */
  press(pos: THREE.Vector3) {
    const b = this.near(pos);
    if (!b) return false;
    const g = this.game;
    const d = b.door;
    d.want = !d.want;
    this.hold[DOORS.indexOf(d)] = d.want ? CFG.gate.hold : 0;
    g.audio.clang();
    g.hud.toast(d.want ? 'Kapı açılıyor' : 'Kapı kapanıyor');
    return true;
  }

  hint(pos: THREE.Vector3) {
    const b = this.near(pos);
    return b ? (b.door.want ? 'E — Kapıyı kapat' : 'E — Kapıyı aç') : '';
  }

  update(dt: number) {
    const p = this.game.player.pos;
    // Sefer kafilesi ve baskın sırasında kapılar açık tutulur.
    const forced = this.game.march.active || this.game.raid.active;
    DOORS.forEach((d, i) => {
      if (forced) {
        d.want = true;
        this.hold[i] = CFG.gate.hold;
      }
      // Açık kapı: avcı yakınındayken beklemez, uzaklaşınca süre işler ve kapanır.
      if (d.want) {
        const far = Math.hypot(d.x - p.x, d.z - p.z) > CFG.gate.stay;
        if (far) {
          this.hold[i] -= dt;
          if (this.hold[i] <= 0) d.want = false;
        } else this.hold[i] = CFG.gate.hold;
      }
      const to = d.want ? 1 : 0;
      if (d.open !== to) d.open = Math.max(0, Math.min(1, d.open + Math.sign(to - d.open) * dt * CFG.gate.speed));
      const leaf = this.leaves[i];
      leaf.position.y = (leaf.userData.baseY as number) + d.open * (W.gateH + 1);
    });
  }
}
