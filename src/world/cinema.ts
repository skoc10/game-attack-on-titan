import * as THREE from 'three';
import type { Game } from '../game';
import type { Giant } from '../enemies/giant';
import { CINEMA, shotAt, type Scene } from '../data/cinema';

const look = new THREE.Vector3();

/** Ara sahne oynatıcısı: dünya durur, kamera çekimden çekime süzülür. Enter çekimi, Esc sahneyi geçer. */
export class Cinema {
  private scene: Scene | null = null;
  private t = 0;
  private actors: Giant[] = [];
  /** Canlı sahnede sıradaki sıçrayış. */
  private act = 0;
  private title: { label: string; title: string } | null = null;
  private readonly seen = new Set<string>();

  constructor(private readonly game: Game) {}

  get active() {
    return this.scene !== null;
  }

  /** Sezonun ara sahnesini başlatır; sahnesi yoksa ya da bu oturumda izlendiyse false döner. */
  play(id: string, label: string, title: string) {
    const s = CINEMA[id];
    if (!s || this.seen.has(id)) return false;
    this.seen.add(id);
    const g = this.game;
    this.scene = s;
    this.t = 0;
    this.title = { label, title };
    this.actors = [];
    this.act = 0;
    const cast = [...(s.giants ?? []).map(([kind, x, z]) => g.spawner.spawn(kind, x, z, g)), ...(s.bosses ?? []).map(([id, x, z]) => g.spawner.spawnBossAt(id, x, z, g))];
    for (const gi of cast) {
      gi.tag = 'cinema';
      gi.sitting = false;
      // Yüzü şehre dönük durur.
      gi.yaw = Math.atan2(-gi.pos.x, -gi.pos.z);
      this.actors.push(gi);
    }
    return true;
  }

  skip() {
    this.end();
  }

  private end() {
    const g = this.game;
    for (const gi of this.actors) {
      const i = g.giants.indexOf(gi);
      if (i >= 0) g.giants.splice(i, 1);
      gi.dispose(g.scene);
    }
    this.actors = [];
    this.scene = null;
    this.title = null;
  }

  update(dt: number) {
    const s = this.scene;
    if (!s) return;
    const g = this.game;
    const inp = g.input;
    if (inp.pressed('Escape')) {
      this.end();
      return;
    }
    // Enter / Space: sıradaki çekime geç.
    if (inp.pressed('Enter') || inp.pressed('Space')) {
      const at = shotAt(s, this.t);
      if (at) {
        let acc = 0;
        for (let i = 0; i <= at.index; i++) acc += s.shots[i].dur;
        this.t = acc;
      }
    } else this.t += dt;
    const at = shotAt(s, this.t);
    if (!at) {
      this.end();
      return;
    }
    if (s.acts) this.live(dt, s.acts);
    const sh = s.shots[at.index];
    // Yumuşak başlayıp yumuşak biten süzülme.
    const u = at.u * at.u * (3 - 2 * at.u);
    const cam = g.camera;
    const x = sh.from[0] + (sh.to[0] - sh.from[0]) * u;
    const z = sh.from[2] + (sh.to[2] - sh.from[2]) * u;
    const y = sh.from[1] + (sh.to[1] - sh.from[1]) * u;
    cam.position.set(x, g.world.heightAt(x, z) + y, z);
    look.set(sh.look[0], g.world.heightAt(sh.look[0], sh.look[2]) + sh.look[1], sh.look[2]);
    cam.lookAt(look);
    cam.updateMatrixWorld();
  }

  /** Canlı sahne: oyuncular vakti gelince sıçrar; yalnızca onlar ve kırılan şeyler kıpırdar. */
  private live(dt: number, acts: NonNullable<Scene['acts']>) {
    const g = this.game;
    g.player.invuln = Math.max(g.player.invuln, 1);
    for (; this.act < acts.length && acts[this.act].t <= this.t; this.act++) {
      const a = acts[this.act];
      this.actors[a.who]?.perform(a.to[0], a.to[1], a.rise ?? 28);
    }
    for (const gi of this.actors) gi.update(dt, g);
    for (const fx of [g.demolition, g.timber, g.rings, g.smoke, g.particles, g.decals, g.blasts]) fx.update(dt);
  }

  /** HUD için: çekimin yazısı, ilk çekimde sezon başlığı, ilerleme. */
  view(): { text: string; label: string; title: string; first: boolean; n: number; of: number } | null {
    const s = this.scene;
    if (!s) return null;
    const at = shotAt(s, this.t);
    if (!at) return null;
    return { text: s.shots[at.index].text, label: this.title?.label ?? '', title: this.title?.title ?? '', first: at.index === 0, n: at.index + 1, of: s.shots.length };
  }
}
