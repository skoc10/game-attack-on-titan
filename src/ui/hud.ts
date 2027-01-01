import type { Game } from '../game';
import type { SkillRow } from './skillTree';
import { CFG } from '../data/config';
import { FORMS, hex, TITAN_IDS, TITANS } from '../data/titans';
import { freeUnlocked, streakMult, xpToNext } from '../systems/progression';
import { FREE_HUNT } from '../systems/quests';
import { SPEAKERS, withHero } from '../data/story';
import { touchText } from '../systems/touchLayout';
import { TECH_IDS, TECHS, techBlock } from '../data/techniques';
import { RARITY } from '../data/rareSkins';
import { powerPoints } from '../systems/mastery';
import { swordBars } from '../systems/swords';
import { ITEM_ICON, LOOT_ICON } from './itemIcons';
import { wheelRing } from './formWheel';
import { isColossus } from '../enemies/giantTypes';

const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

const $ = <T extends HTMLElement>(root: HTMLElement, sel: string) => root.querySelector(sel) as T;

export class Hud {
  private readonly root: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly el: Record<string, HTMLElement> = {};
  private flashTimer = 0;
  private bannerTimer = 0;
  private cardTimer = 0;
  private calloutTimer = 0;
  private last: Record<string, string> = {};

  constructor(private readonly game: Game) {
    this.root = document.getElementById('hud')!;
    this.flashEl = document.getElementById('flash')!;
    this.root.innerHTML = `
      <div class="tl">
        <div class="quest"><span class="label">GÖREV</span><div data-id="quest"></div></div>
        <div class="lvl"><span data-id="lvl"></span><div class="bar xp"><i data-id="xp"></i></div></div>
        <div class="zone" data-id="zone"></div>
        <div class="contracts" data-id="contracts"></div>
      </div>
      <div class="tc" data-id="bossWrap">
        <div class="bossName" data-id="bossName"></div>
        <div class="bar boss"><i data-id="boss"></i></div>
        <div class="bossHint" data-id="bossHint"></div>
      </div>
      <div class="raidBox" data-id="raid">
        <div class="raidHead"><b data-id="raidName"></b><span data-id="raidLine"></span></div>
        <div class="raidRow"><span class="label" data-id="raidPlace"></span><div class="bar raid"><i data-id="raidBar"></i></div><em data-id="raidPct"></em></div>
      </div>
      <canvas class="minimap" width="180" height="180" data-key="KeyM"></canvas>
      <div class="markDir" data-id="markDir"><i data-id="markArrow">▲</i><span data-id="markDist"></span></div>
      <div class="crosshair" data-id="cross"></div>
      <div class="hint" data-id="hint"></div>
      <div class="toasts" data-id="toasts"></div>
      <div class="grab" data-id="grab">
        <div class="grabTitle">YAKALANDIN!</div>
        <div class="grabRow"><span class="label">KURTULMA</span><div class="bar esc"><i data-id="escape"></i></div></div>
        <div class="grabRow"><span class="label">AĞZA</span><div class="bar eat"><i data-id="eat"></i></div></div>
        <div class="grabKeys" data-id="grabKeys"></div>
      </div>
      <div class="callout" data-id="callout"></div>
      <div class="cocoon" data-id="cocoon"><span class="label">BİLLUR KOZA</span><b data-id="cocoonT"></b><div class="bar"><i data-id="cocoonBar"></i></div><small><kbd>C</kbd> erken kır</small></div>
      <div class="npc" data-id="npc"></div>
      <div class="itemBar" data-id="inv"></div>
      <div class="loot" data-id="loot"></div>
      <div class="inv skills" data-id="skills"></div>
      <div class="inv skills trials" data-id="trials"></div>
      <div class="inv skills tech" data-id="tech"></div>
      <div class="inv skills tech power" data-id="power"></div>
      <div class="techBar" data-id="techBar"></div>
      <button class="trialBtn" data-id="trialBtn" data-key="KeyO">⚔ BASKINLAR <kbd>O</kbd></button>
      <div class="streak" data-id="streak"><b data-id="streakN"></b><small data-id="streakM"></small><div class="bar"><i data-id="streakT"></i></div></div>
      <div class="banner" data-id="banner"><div data-id="bannerTitle"></div><small data-id="bannerSub"></small></div>
      <div class="chapter" data-id="chapter"><small data-id="chapterLabel"></small><div data-id="chapterTitle"></div><p data-id="chapterSub"></p></div>
      <div class="blind" data-id="blind"></div>
      <div class="wheel" data-id="wheel"></div>
      <div class="awakeVig" data-id="awakeVig"></div><div class="awakeBar" data-id="awakeBar"><i data-id="awakeFill"></i></div>
      <div class="cine" data-id="cine" data-key="Enter"><i></i><div class="cineTitle"><small data-id="cineLabel"></small><b data-id="cineTitle"></b></div><div class="cineFoot"><p data-id="cineText"></p><span data-id="cineKeys"></span></div><div class="dodge" data-id="dodge"><button data-id="dodgeA" data-key="KeyA"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><b>A</b><small>sola</small></button><button data-id="dodgeS" data-key="KeyS"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><b>S</b><small>eğil</small></button><button data-id="dodgeD" data-key="KeyD"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1"/></svg><b>D</b><small>sağa</small></button></div><div class="dodgeMark" data-id="dodgeMark"></div><div class="dodgeInfo" data-id="dodgeInfo"></div><button class="cineSkip" data-key="Escape">GEÇ ›</button></div>
      <div class="dialog" data-id="dialog" data-key="Enter"><b data-id="dialogWho"></b><span data-id="dialogText"></span><kbd>Enter</kbd><em class="tapNext">dokun ›</em></div>
      <div class="bl">
        <div class="row"><span class="label">CAN</span><div class="bar hp"><i data-id="hp"></i></div></div>
        <div class="row"><span class="label">GAZ</span><div class="bar gas"><i data-id="gas"></i></div></div>
        <div class="row"><span class="label">KILIÇ</span><div class="swords" data-id="swords"></div></div>
        <div class="row"><span class="label">MIZRAK</span><div class="spears" data-id="spears"></div></div>
      </div>
      <div class="ability" data-id="ability"></div>
      <div class="bc">
        <div class="titanHead"><span class="label" data-id="titanLabel">DEV BARI</span><span class="needles" data-id="needles"></span></div>
        <div class="bar titan"><i data-id="titan"></i><span class="mark"></span></div>
        <div class="titanInfo" data-id="titanInfo"></div>
      </div>`;
    this.root.querySelectorAll<HTMLElement>('[data-id]').forEach((e) => (this.el[e.dataset.id!] = e));
  }

  get minimapCanvas() {
    return $<HTMLCanvasElement>(this.root, '.minimap');
  }

  setVisible(v: boolean) {
    this.root.style.display = v ? 'block' : 'none';
  }

  /** Dokunmatikte metindeki klavye tuşları ekran tuşlarının adlarına çevrilir. */
  private words(s: string) {
    return this.game.input.touch ? touchText(s) : s;
  }
  private text(id: string, value: string) {
    if (this.last[id] === value) return;
    this.last[id] = value;
    this.el[id].textContent = this.words(value);
  }
  private html(id: string, value: string) {
    if (this.last[id] === value) return;
    this.last[id] = value;
    this.el[id].innerHTML = this.words(value);
  }
  private width(id: string, ratio: number) {
    const v = `${Math.round(Math.max(0, Math.min(1, ratio)) * 1000) / 10}%`;
    if (this.last[`w:${id}`] === v) return;
    this.last[`w:${id}`] = v;
    this.el[id].style.width = v;
  }

  toast(msg: string) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = this.words(msg);
    const box = this.el.toasts;
    box.appendChild(t);
    while (box.children.length > 3) box.firstElementChild!.remove();
    setTimeout(() => t.classList.add('out'), 2200);
    setTimeout(() => t.remove(), 2800);
  }

  banner(title: string, sub = '') {
    this.el.bannerTitle.textContent = title;
    this.el.bannerSub.textContent = this.words(sub);
    this.el.banner.classList.add('show');
    this.bannerTimer = 2.6;
  }

  /** Vuruş biçimini bildiren kısa yazı (nişangâhın altında parlayıp söner). */
  callout(text: string) {
    const el = this.el.callout;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth; // animasyonu baştan başlat
    el.classList.add('show');
    this.calloutTimer = 1.2;
  }

  /** Sezon açılış kartı: ekranı kısa süre karartıp büyük başlık gösterir. */
  chapterCard(label: string, title: string, sub: string) {
    this.el.chapterLabel.textContent = label;
    this.el.chapterTitle.textContent = title;
    this.el.chapterSub.textContent = sub;
    this.el.chapter.classList.add('show');
    this.cardTimer = 4.6;
  }

  flash(color: string, strength = 0.6, time = 0.35) {
    this.flashEl.style.transition = 'none';
    this.flashEl.style.background = color;
    this.flashEl.style.opacity = String(strength);
    this.flashTimer = time;
    requestAnimationFrame(() => {
      this.flashEl.style.transition = `opacity ${time}s ease-out`;
      this.flashEl.style.opacity = '0';
    });
  }

  /** Ekran `time` saniyede kararır; açmak için ardından `flash` çağrılır. */
  fade(time: number) {
    this.flashEl.style.transition = 'none';
    this.flashEl.style.background = '#000000';
    this.flashEl.style.opacity = time > 0 ? '0' : '1';
    if (time <= 0) return;
    requestAnimationFrame(() => {
      this.flashEl.style.transition = `opacity ${time}s ease-in`;
      this.flashEl.style.opacity = '1';
    });
  }

  update(dt: number) {
    const g = this.game;
    const p = g.player;
    const m = g.meter;
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.el.banner.classList.remove('show');
    }
    if (this.cardTimer > 0) {
      this.cardTimer -= dt;
      if (this.cardTimer <= 0) this.el.chapter.classList.remove('show');
    }
    if (this.calloutTimer > 0) {
      this.calloutTimer -= dt;
      if (this.calloutTimer <= 0) this.el.callout.classList.remove('show');
    }
    // Koza: içindeyken kalan süre, dışındayken bekleme süresi yetenek satırında görünür.
    const co = g.cocoon;
    this.el.cocoon.classList.toggle('show', co.active);
    if (co.active) {
      this.text('cocoonT', `${co.t.toFixed(1)} sn`);
      this.width('cocoonBar', co.t / CFG.cocoon.dur);
    }
    // Sur içindeki kişilerle konuşma penceresi.
    const nv = g.march.view() ?? g.npcs.view();
    this.el.npc.classList.toggle('show', nv !== null);
    if (nv) {
      const opts = nv.options
        .map((o) => `<li class="${o.off ? 'off' : ''}" data-key="Digit${o.key}"><kbd>${o.key}</kbd><div><b>${esc(o.text)}</b><small>${esc(o.sub)}</small></div></li>`)
        .join('');
      this.html('npc', `<div class="npcHead"><b>${esc(nv.name)}</b><span>${esc(nv.role)}</span></div><p>“${esc(nv.greet)}”</p><ul>${opts}</ul><div class="npcNote">${esc(nv.note)}</div><div class="npcKeys" data-key="Escape"><kbd>E</kbd> / <kbd>Esc</kbd> kapat<b class="tapClose">KAPAT ✕</b></div>`);
    }
    // Envanter modu: eşyalar altta bir şerit olarak dizilir; seçili olanın açıklaması üstünde yazar.
    const iv = g.inventory.view();
    this.el.inv.classList.toggle('show', iv !== null);
    this.root.classList.toggle('invOn', iv !== null);
    if (iv) {
      const slots = iv.slots
        .map((x) => {
          const bars = x.bars ? `<span class="slotBars">${x.bars.map((f) => `<u><b style="height:${Math.round(f * 100)}%"></b></u>`).join('')}</span>` : '';
          return `<button class="slot ${x.sel ? 'sel' : ''} ${x.off ? 'off' : ''} ${x.on ? 'on' : ''}" data-key="Digit${x.key}" title="${esc(x.name)}"><kbd>${x.key}</kbd>${ITEM_ICON[x.id]}${bars}<em>${esc(x.tag)}</em></button>`;
        })
        .join('');
      const gear = iv.gear.map((x) => `<span style="--c:${x.color}">${esc(x.name)} <b>${esc(x.value)}</b></span>`).join('');
      this.html('inv', `<div class="itemInfo"><b>${esc(iv.title)}</b><span>${esc(iv.text)}</span>${iv.act ? `<em>SOL TIK: ${esc(iv.act)}</em>` : ''}</div><div class="slots">${slots}</div><div class="invGear">${gear}</div><div class="itemKeys"><kbd>1</kbd>–<kbd>8</kbd> seç / kullan &nbsp; <kbd>tekerlek</kbd> gez &nbsp; <kbd>sol tık</kbd> kullan &nbsp; <span data-key="Escape"><kbd>I</kbd> kapat</span></div>`);
    }
    // Hazine sandığından çıkan üç ganimet
    const loot = g.treasure.view();
    this.el.loot.classList.toggle('show', loot !== null);
    if (loot) this.html('loot', `<div class="lootHead">GANİMET</div><div class="lootRow">${loot.map((c, i) => `<div class="lootCard" style="--d:${0.25 + i * 0.28}s">${LOOT_ICON[c.icon]}<b>${esc(c.name)}</b><small>${esc(c.sub)}</small></div>`).join('')}</div>`);
    else if (this.last.loot) this.html('loot', '');
    // Beceri ağacı
    const sv = g.skillTree.view();
    this.el.skills.classList.toggle('show', sv !== null);
    if (sv) {
      let branch = '';
      const rows = sv.rows
        .map((r: SkillRow) => {
          const head = r.branch !== branch ? `<li class="branch">${esc(r.branch.toLocaleUpperCase('tr'))}</li>` : '';
          branch = r.branch;
          return `${head}<li class="${r.state}" data-key="Digit${r.key}"><kbd>${r.key}</kbd><div><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div><em>${esc(r.tag)}</em></li>`;
        })
        .join('');
      this.html('skills', `<div class="npcHead"><b>BECERİ AĞACI</b><span>${sv.pts} beceri puanı · dev öldürdükçe kazanılır</span></div><ul>${rows}</ul><div class="npcKeys" data-key="Escape"><kbd>K</kbd> / <kbd>Esc</kbd> kapat<b class="tapClose">KAPAT ✕</b></div>`);
    }
    // Büyük Baskınlar sayfası
    const tv = g.trials.view();
    this.el.trials.classList.toggle('show', tv !== null);
    if (tv) {
      const rows = tv.rows
        .map((r) => `<li class="${r.state}" data-key="Digit${r.key}"><kbd>${r.key}</kbd><div><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div><em>${esc(r.tag)}</em></li>`)
        .join('');
      this.html('trials', `<div class="npcHead"><b>BÜYÜK BASKINLAR</b><span>${esc(tv.head)}</span></div><ul>${rows}</ul><div class="npcNote">${esc(tv.note)}</div><div class="npcKeys" data-key="Escape"><kbd>O</kbd> / <kbd>Esc</kbd> kapat<b class="tapClose">KAPAT ✕</b></div>`);
    }
    // Dev formu: yetenek satırı ekranın altında ortalanır; vurulan gözler ekranın bölümlerini karartır.
    this.root.classList.toggle('titanOn', p.mode === 'titan');
    this.el.blind.classList.toggle('show', p.blindT > 0);
    // Dev çarkı: her dev baş harfiyle çemberde durur; dev sayısı arttıkça çark büyür.
    const wv = g.wheel.view();
    this.el.wheel.classList.toggle('show', wv !== null);
    if (wv) {
      const r = wheelRing(wv.size);
      this.el.wheel.style.width = this.el.wheel.style.height = `${wv.size}px`;
      // Çok dev varsa çark ekrana sığacak kadar küçülür.
      this.el.wheel.style.transform = `translate(-50%, -50%) scale(${Math.min(1, (window.innerHeight * 0.94) / wv.size, (window.innerWidth * 0.94) / wv.size)})`;
      this.html(
        'wheel',
        wv.items.map((x, i) => `<button class="${x.sel ? 'sel' : ''} ${x.state}" style="--c:${x.color};left:${wv.size / 2 + Math.sin(x.ang) * r}px;top:${wv.size / 2 - Math.cos(x.ang) * r}px"><b>${esc(x.letter)}</b><small>${i + 1}</small>${x.dots.length > 0 ? `<i>${x.dots.map((c) => `<u style="background:${c}"></u>`).join('')}</i>` : ''}</button>`).join('') +
          `<div class="wheelMid"><b>${esc(wv.title)}</b>${wv.lines.map((l) => `<span>${esc(l)}</span>`).join('')}</div>`,
      );
    }
    // Uyanış: ekranın kenarları kararır, altta kalan süreyi gösteren bar belirir.
    this.el.awakeVig.classList.toggle('show', g.blood.awake);
    this.el.awakeBar.classList.toggle('show', g.blood.awake);
    if (g.blood.awake) this.el.awakeFill.style.width = `${(100 * g.blood.awakeT) / CFG.blood.celik.dur}%`;
    this.el.trialBtn.style.display = freeUnlocked(g.save) ? '' : 'none';
    // Ara sahne: üstte ve altta siyah şerit, altta anlatıcının yazısı; ilk çekimde sezon başlığı.
    this.root.classList.toggle('shot', g.flight.active);
    const intro = g.intro.view();
    const run = intro?.run ?? null;
    const cv = g.cinema.view() ?? (intro ? { ...intro, n: 0, of: 0 } : null);
    this.el.cine.classList.toggle('run', run !== null);
    if (run) {
      // Kaçış: gereken tuş büyür, çevresindeki halka darbeye kalan süreyi gösterir.
      for (const k of ['A', 'S', 'D'] as const) {
        const el = this.el[`dodge${k}`];
        const on = run.key === k;
        el.classList.toggle('on', on && run.answer === null);
        el.classList.toggle('ok', on && run.answer === true);
        el.classList.toggle('bad', on && run.answer === false);
        el.style.setProperty('--left', on ? run.left.toFixed(3) : '0');
      }
      this.text('dodgeMark', run.mark === 'ok' ? 'SIYRILDIN' : run.mark === 'bad' ? 'DARBE ALDIN' : '');
      this.el.dodgeMark.className = `dodgeMark ${run.mark}`;
      this.html('dodgeInfo', `<span>${Math.min(run.n + 1, run.of)}/${run.of}</span>${[0, 1, 2].map((i) => `<i class="${i < run.misses ? 'x' : ''}"></i>`).join('')}`);
    }
    this.el.cine.classList.toggle('show', cv !== null);
    this.root.classList.toggle('cinema', cv !== null);
    if (cv) {
      this.text('cineText', cv.text);
      this.text('cineLabel', cv.label);
      this.text('cineTitle', cv.title);
      this.el.cine.classList.toggle('first', cv.first);
      this.html('cineKeys', run ? '<kbd>A</kbd> sola kaç · <kbd>S</kbd> altından kay · <kbd>D</kbd> sağa kaç · <kbd>Esc</kbd> geç' : `${cv.of ? `${cv.n}/${cv.of} · ` : ''}<kbd>Enter</kbd> sıradaki · <kbd>Esc</kbd> geç`);
    }
    // Özellikler sayfası: teknikler, soğukkanlılık ve kostümler.
    const kv = g.techPage.view();
    this.el.tech.classList.toggle('show', kv !== null);
    if (kv) {
      const li = (r: (typeof kv.techs)[number]) => `<li class="${r.state}" data-key="${r.code}"><kbd>${r.key}</kbd><div><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div><em>${esc(r.tag)}</em></li>`;
      const skins = kv.skins.map((r) => `<button class="skin ${r.state}" data-key="${r.code}"><i style="background:${r.color ?? 'linear-gradient(135deg,#7a2230,#34506e)'}"></i><b>${esc(r.name)}</b><em>${esc(r.tag)}</em></button>`).join('');
      this.html('tech', `<div class="npcHead"><b>ÖZELLİKLER</b><span>◆ ${kv.coins} av puanı · dev öldürdükçe kazanılır</span></div><div class="techCols"><ul><li class="branch">TEKNİKLER — <kbd>Y</kbd> kullan · <kbd>E</kbd> değiştir</li>${kv.techs.slice(0, 4).map(li).join('')}</ul><ul><li class="branch">&nbsp;</li>${kv.techs.slice(4).map(li).join('')}</ul></div><ul><li class="branch">SOĞUKKANLILIK</li>${li(kv.calm)}</ul><div class="branchLabel">KOSTÜMLER — tıkla ya da <kbd>0</kbd> ile sıradakine geç</div><div class="skinRow">${skins}</div><div class="branchLabel">DEV KOSTÜMLERİ — ${kv.pack ? 'tıkla: al / giy / çıkar' : 'önce paketi aç: <kbd>P</kbd> ya da karta tıkla'}</div><div class="skinRow">${kv.titanSkins.map((r) => `<button class="skin ${r.state}" data-key="${r.code}"><i style="background:${r.color}"></i><b>${esc(r.name)}</b><small>${esc(r.sub)}</small><em>${esc(r.tag)}</em></button>`).join('')}</div><div class="npcKeys" data-key="Escape"><kbd>U</kbd> / <kbd>Esc</kbd> kapat<b class="tapClose">KAPAT ✕</b></div>`);
    }
    // Dev Güçleri sayfası: form sekmeleri, ustalık, açılan güçler ve şansla çıkan görünüşler.
    const pv = g.powerPage.view();
    this.el.power.classList.toggle('show', pv !== null);
    if (pv) {
      const li = (r: (typeof pv.rows)[number]) => `<li class="${r.state}" data-key="${r.code}"><kbd>${r.key}</kbd><div><b>${esc(r.name)}</b><small>${esc(r.sub)}</small></div><em>${esc(r.tag)}</em></li>`;
      const tabs = pv.tabs.map((x) => `<button class="ptab ${x.sel ? 'sel' : ''} ${x.own ? 'own' : ''}" style="--c:${x.color}" data-key="${x.code}">${esc(x.name)}${x.level > 0 ? ` <i>${x.level}</i>` : ''}</button>`).join('');
      const fill = pv.max ? 100 : Math.round(((pv.points - pv.from) / (pv.next - pv.from)) * 100);
      const cards = pv.rares.map((r) => `<button class="skin ${r.state}" data-key="${r.code}"><i style="background:${r.color}"></i><b>${esc(r.name)}</b><small style="color:${r.rarityColor}">${esc(r.rarity)}</small><em>${esc(r.tag)}</em></button>`).join('');
      this.html('power', `<div class="npcHead"><b>DEV GÜÇLERİ</b><span>ısırdıkça ve güç kullandıkça ustalaşırsın</span></div><div class="ptabs">${tabs}</div><div class="pform" style="--c:${pv.color}"><div><b>${esc(pv.name)}</b><small>${esc(pv.tagline)} · ${pv.height}</small></div><div class="plevel"><span>USTALIK ${pv.level}${pv.max ? ' · EN YÜKSEK' : ` · ${pv.points}/${pv.next}`}</span><div class="bar"><i style="width:${fill}%"></i></div><small>darbeler +%${pv.bonus} · <b>${pv.pts}</b> güç puanı</small></div></div><div class="techCols"><ul>${pv.rows.slice(0, 3).map(li).join('')}</ul><ul>${pv.rows.slice(3).map(li).join('')}</ul></div><div class="branchLabel">ÖZEL GÖRÜNÜŞLER — parayla alınmaz: dönüşünce şansla çıkar, çıkınca <kbd>L</kbd> ile al</div><div class="skinRow">${cards}</div><div class="npcKeys" data-key="Escape"><kbd>9</kbd> / <kbd>0</kbd> önceki · sonraki dev &nbsp; <kbd>L</kbd> / <kbd>Esc</kbd> kapat<b class="tapClose">KAPAT ✕</b></div>`);
    }
    // Alttaki teknik barı: alınan teknikler, seçili olan çerçeveli; bekleme ve eksik kaynak soluk gösterilir.
    const owned2 = TECH_IDS.filter((id) => g.save.techs.includes(id));
    const barOn = owned2.length > 0 && p.mode !== 'titan';
    this.el.techBar.classList.toggle('show', barOn);
    if (barOn) {
      this.html(
        'techBar',
        owned2
          .map((id) => {
            const d = TECHS[id];
            const cdv = p.techCd[id] ?? 0;
            const off = techBlock(id, { gas: p.gas, blades: p.edges, cd: cdv }) !== null;
            return `<span class="${id === g.save.tech ? 'sel' : ''} ${off ? 'off' : ''}">${id === g.save.tech ? '<kbd>Y</kbd> ' : ''}${esc(d.name)}${cdv > 0 ? ` <b>${Math.ceil(cdv)}</b>` : ''}<i>gaz ${d.gas} · kılıç ${d.blade}</i></span>`;
          })
          .join('') + '<span class="hint"><kbd>E</kbd> değiştir · <kbd>U</kbd> sayfa</span>',
      );
    }
    this.html(
      'contracts',
      g.npcs
        .active()
        .map((c) => `<div>◇ ${esc(c.giver)} · ${esc(c.title)} <i>${c.progress}/${c.goal}</i></div>`)
        .concat(g.treasure.line() ? [`<div class="hunt">✕ Hazine · ${esc(g.treasure.line()!)}</div>`] : [])
        .join(''),
    );
    const story = g.save.mode === 'story';
    this.width('hp', p.hp / p.maxHp);
    this.width('gas', p.gas / p.maxGas);
    this.html('swords', swordBars({ edge: p.blades, spare: p.spares }, p.maxBlades, CFG.blade.count).map((f, i) => `<i class="${f <= 0 ? 'out' : i === 0 ? 'cur' : ''}"><u style="width:${Math.round(f * 100)}%"></u></i>`).join(''));
    this.html('spears', Array.from({ length: p.maxSpears }, (_, i) => `<i class="${i < p.spears ? 'on' : ''}"></i>`).join('') + '<kbd>Q</kbd>');
    // Öldürme serisi: sayı, av puanı çarpanı ve kalan süre.
    const streakOn = g.streak >= 2 && g.streakT > 0;
    this.el.streak.classList.toggle('show', streakOn);
    if (streakOn) {
      this.text('streakN', `SERİ ×${g.streak}`);
      this.text('streakM', `av puanı ×${streakMult(g.streak, CFG.streak.step, CFG.streak.maxMult).toFixed(2).replace(/0$/, '')}`);
      this.width('streakT', g.streakT / CFG.streak.window);
    }
    this.width('xp', g.save.xp / xpToNext(g.save.level));
    this.text('lvl', `Sv ${g.save.level} · ${p.char.name} · ${p.cls.name} · ◆ ${g.save.coins}`);
    if (story) {
      const st = g.story;
      const steps = st.objectives
        .map((o) => {
          const n = o.goal > 1 ? ` <i>${o.count}/${o.goal}</i>` : '';
          return `<li class="${o.state}">${esc(o.text)}${n}</li>`;
        })
        .join('');
      this.html('quest', `<div class="qHead">${esc(st.heading)}</div><ul class="steps">${steps}</ul>${st.hint ? `<div class="qHint">${esc(st.hint)}</div>` : ''}`);
    } else {
      this.html('quest', esc(g.quests.current?.text ?? FREE_HUNT));
    }
    // Telsiz konuşması
    const line = story ? g.story.line : null;
    this.el.dialog.classList.toggle('show', line !== null);
    if (line) {
      const who = SPEAKERS[line[0]];
      this.text('dialogWho', withHero(who.name, p.char.name));
      this.el.dialogWho.style.color = who.color;
      this.el.dialog.classList.toggle('narr', who.name === '');
      this.text('dialogText', withHero(line[1], p.char.name));
    }
    this.text('zone', g.zone);
    this.text('hint', g.stations.filling ? 'Gaz doluyor…' : p.interactHint());
    this.el.gas.parentElement!.classList.toggle('low', p.gas / p.maxGas < CFG.gas.lowRatio);

    const titan = p.mode === 'titan';
    this.width('titan', m.ratio);
    // İğne envanteri: eldeki türler renkli çiplerle, seçili olan çerçeveli.
    const owned = TITAN_IDS.filter((id) => m.needles[id] > 0);
    const chips = owned.map(
      (id) => `<span class="nd ${id === m.selected ? 'sel' : ''}" style="--c:${hex(TITANS[id].color)}">${TITANS[id].name.replace(' Devi', '')} ×${m.needles[id]}</span>`,
    );
    // Karakterin kendi formu: iğne sayısı yerine yıldızla gösterilir.
    for (const id of m.learned) if (id !== m.innate) chips.push(`<span class="nd ${id === m.selected ? 'sel' : ''}" style="--c:${hex(FORMS[id].color)}">${FORMS[id].name.replace(' Devi', '')} ✦</span>`);
    if (m.innate) chips.push(`<span class="nd ${m.usesInnate ? 'sel' : ''}" style="--c:${hex(FORMS[m.innate].color)}">${FORMS[m.innate].name.replace(' Devi', '')} ★</span>`);
    this.html('needles', chips.length === 0 ? 'İĞNE YOK' : chips.join('') + (m.options().length > 1 && !titan ? '<kbd>Tab</kbd>' : ''));
    const sel = FORMS[m.selected];
    const formName = (titan ? p.titan.def.name : sel.name).toLocaleUpperCase('tr');
    this.text('titanLabel', titan ? `${formName} · kalan bar ${Math.max(0, Math.ceil(m.value))}${p.titanResting ? ' · DİNLENİYOR' : ''}` : `DEV BARI · ${Math.floor(m.value)}/${m.max}`);
    const bc = this.el.titan.parentElement!.parentElement!;
    bc.classList.toggle('ready', m.canTransform());
    bc.classList.toggle('active', titan);
    bc.classList.toggle('resting', titan && p.titanResting);
    const cd = (v: number) => (v > 0 ? ` <b>${Math.ceil(v)}</b>` : '');
    if (titan) {
      const t = p.titan;
      const d = t.def;
      // Her gücün yanında harcadığı bar; yetmiyorsa soluk görünür.
      const pw = (key: string, name: string, cost: number, extra = '') =>
        `<span class="${m.value >= cost ? '' : 'off'}"><kbd>${key}</kbd> ${name} <i>−${String(cost).replace('.', ',')}</i>${extra}</span>`;
      // Çarkta aktarılmış güçler: seçili takım parlar, Tab ile (dokunmatikte üstüne basarak) değişir.
      const sets = t.sets;
      const fused =
        sets.length > 1
          ? `<span class="sets"><kbd>Tab</kbd>${sets.map((id) => `<em class="${id === t.setId ? 'sel' : ''}" style="--c:${hex(FORMS[id].color)}" data-key="Set_${id}">${esc(FORMS[id].name.replace(/ Dev[i]?$/, ''))}</em>`).join('')}</span>`
          : '';
      if (d.hauler && t.setId === d.id) {
        // Taşıyıcı Dev: yalnızca kol, ısırık, tüfek ve fıçı.
        this.html(
          'titanInfo',
          fused +
            pw('Sol tık', d.punch.name, d.punch.cost) +
            pw('Q', d.q.name, d.q.cost, ` <b>×${t.ammo}</b>${cd(t.qCd)}`) +
            pw('E', t.barrelOn ? 'Ağaç sök' : 'Fıçıyı tak', d.e.cost, t.barrelOn ? ` <b>${t.wood}/${d.hauler.wood} kütük</b>` : '') +
            pw('F', 'Isırık', CFG.titan.bite.cost, cd(t.biteCd)) +
            '<span><kbd>Space</kbd> Sıçra</span>' +
            '<span><kbd>T</kbd> Çık</span>',
        );
      } else
      this.html(
        'titanInfo',
        fused +
          pw('Sol tık', d.punch.name, d.punch.cost) +
          pw('Q', d.q.name, d.q.cost, d.q.kind === 'buff' && t.stone ? ' <b>AKTİF</b>' : cd(t.qCd)) +
          pw('E', d.e.name, d.e.cost, d.e.kind === 'buff' && t.stone ? ' <b>AKTİF</b>' : cd(t.eCd)) +
          (d.x ? pw('X', d.x.name, d.x.cost, cd(t.xCd)) : '') +
          (d.napeLeap ? `<span class="${t.aimed && t.leapCd <= 0 ? '' : 'off'}"><kbd>Space</kbd> Enseye atla <i>%50</i>${cd(t.leapCd)}</span>` : '') +
          (d.flight ? '<span><kbd>Space</kbd> havada basılı: uç</span>' : '') +
          (t.carried ? `<span><kbd>F</kbd> <b>AĞZINDA: ${t.carried.type.name}</b> — bırak: fırlat</span>` : pw('F', d.carry ? 'Isırık (basılı tut: ağza al)' : 'Isırık', CFG.titan.bite.cost, cd(t.biteCd))) +
          pw('R', CFG.titan.steam.name, CFG.titan.steam.cost, t.steamT > 0 ? ' <b>AKTİF</b>' : cd(t.steamCd)) +
          pw('V', 'Tekme', CFG.kick.cost, cd(t.kickCd)) +
          `<span><kbd>G</kbd> Gard${t.guarding ? (t.combo > 1 ? ` <b>SERİ ×${t.combo}</b>` : ' <b>AÇIK</b>') : ''}</span>` +
          pw('Space', d.slam.name, d.slam.cost) +
          (t.berserk ? '<span><b style="color:#ff5a3a">ÇILDIRMA</b></span>' : d.berserk ? `<span>Çıldırma: bar %${Math.round(d.berserk.at * 100)}</span>` : '') +
          (d.onslaught ? `<span>Hücum Ruhu${t.heat > 0 ? ` <b>×${t.heat} · +%${Math.round(t.heat * d.onslaught.chain * 100)}</b>` : ''}</span>` : '') +
          (p.footOffT > 0 ? `<span><b style="color:#ff5a3a">AYAK KOPUK ${Math.ceil(p.footOffT)}</b></span>` : '') +
          (p.blindT > 0 ? `<span><b style="color:#ff5a3a">KÖR ${Math.ceil(p.blindT)}</b></span>` : '') +
          (t.claimable ? `<span><b style="color:${RARITY[t.rare!.rarity].color}"><kbd>L</kbd> ${esc(t.rare!.name)} görünüşünü al</b></span>` : `<span><kbd>L</kbd> Güçler${powerPoints(g.save, d.id) > 0 ? ` <b>${powerPoints(g.save, d.id)}</b>` : ''}</span>`) +
          '<span><kbd>T</kbd> Çık</span>',
      );
    } else if (m.canTransform()) {
      this.html('titanInfo', `<kbd>T</kbd> ${formName}’NE DÖNÜŞ — bar ne kadar doluysa o kadar güç`);
    } else if (m.usesInnate) {
      this.html('titanInfo', `Bar tamamen dolunca <kbd>T</kbd> ile iğnesiz ${formName}’NE dönüşürsün`);
    } else if (m.charged) {
      this.html('titanInfo', 'Bar yeterli — dönüşmek için renkli ışıklı bir kutudan iğne bul');
    } else {
      this.html('titanInfo', 'Dev öldürdükçe dolar · yarıya gelince dönüşebilirsin');
    }

    this.el.ability.style.display = titan ? 'none' : 'block';
    this.html(
      'ability',
      `<kbd>R</kbd> ${p.cls.ability}${p.abilityCd > 0 ? ` <b>${Math.ceil(p.abilityCd)}</b>` : p.heavyT > 0 ? ' <b>HAZIR</b>' : ''}` +
        ` &nbsp; <kbd>C</kbd> Koza${co.active ? ' <b>AÇIK</b>' : co.cd > 0 ? ` <b>${Math.ceil(co.cd)}</b>` : ''}` +
        ` &nbsp; <kbd>G</kbd> Çift kanca` +
        ` &nbsp; <kbd>J</kbd> Fişek <b class="n">${g.flares.count}</b>` +
        (p.has('girdap') ? ` &nbsp; <kbd>Z</kbd> Girdap${p.girdapCd > 0 ? ` <b>${Math.ceil(p.girdapCd)}</b>` : ''}` : '') +
        (p.has('kacis') ? ` &nbsp; <kbd>X</kbd> Kaçış${p.dashCd > 0 ? ` <b>${Math.ceil(p.dashCd)}</b>` : ''}` : '') +
        (p.hookOff > 0 ? ` &nbsp; <span class="hoodTag seen">KANCA KIRIK ${Math.ceil(p.hookOff)}</span>` : '') +
        ` &nbsp; <kbd>L</kbd> Dev güçleri` +
        ` &nbsp; <kbd>K</kbd> Beceriler${g.save.skillPts > 0 ? ` <b class="n">${g.save.skillPts}</b>` : ''}` +
        (g.blood.blood === 'celik' ? ` &nbsp; <kbd>B</kbd> Uyanış${g.blood.awake ? ` <b style="color:#ff5a3a">${Math.ceil(g.blood.awakeT)}</b>` : g.blood.awakeCd > 0 ? ` <b>${Math.ceil(g.blood.awakeCd)}</b>` : ''}` : '') +
        ` &nbsp; <kbd>H</kbd> Sargı <b class="n">${g.save.inv.sargi}</b> &nbsp; <kbd>I</kbd> Envanter` +
        (g.save.inv.wear ? (p.revealT > 0 ? ` &nbsp; <span class="hoodTag seen">KAPŞON · GÖRÜNÜRSÜN ${Math.ceil(p.revealT)}</span>` : ' &nbsp; <span class="hoodTag">KAPŞON · GİZLİ</span>') : ''),
    );

    // Nişangâh imleci izler.
    const cross = this.el.cross;
    const cx = g.input.centerAim ? window.innerWidth / 2 : g.input.locked ? (1 + g.aimOff.x) * (window.innerWidth / 2) : g.input.mouseX;
    const cy = g.input.centerAim ? window.innerHeight / 2 : g.input.locked ? (1 - g.aimOff.y) * (window.innerHeight / 2) : g.input.mouseY;
    cross.style.transform = `translate(${cx - 9}px, ${cy - 9}px)`;
    cross.classList.toggle('titan', titan);
    cross.classList.toggle('ok', g.aim !== null);
    cross.classList.toggle('giant', g.aim?.giant != null);

    // Yakalanma göstergesi: kurtulma barı ve devin ağzına kalan mesafe.
    const by = p.grabbedBy;
    this.el.grab.style.display = by ? 'block' : 'none';
    if (by) {
      this.width('escape', p.escape / 100);
      this.width('eat', by.grabProgress);
      const canBurst = p.gas >= CFG.grab.burstGas;
      this.html(
        'grabKeys',
        `<span><kbd>Sol tık</kbd> seri bas: parmakları kes</span>` +
          `<span class="${canBurst ? '' : 'off'}"><kbd>Space</kbd> gaz patlaması <i>−${CFG.grab.burstGas} gaz</i></span>` +
          (m.canTransform() ? `<span><kbd>T</kbd> elinde deve dönüş</span>` : ''),
      );
    }

    const boss = g.bossInView();
    // Baskın paneli: adı, aşaması ve savunulan yerin sağlamlığı.
    const rv = g.trials.raidView() ?? g.raid.view() ?? g.march.raidView();
    this.el.raid.classList.toggle('show', rv !== null);
    this.root.classList.toggle('raiding', rv !== null);
    if (rv) {
      this.text('raidName', rv.name.toLocaleUpperCase('tr'));
      this.text('raidLine', rv.line);
      this.text('raidPlace', rv.place);
      this.text('raidPct', `%${Math.round(rv.integrity * 100)}`);
      this.width('raidBar', rv.integrity);
      this.el.raid.classList.toggle('low', rv.integrity < 0.3);
      this.el.raid.classList.toggle('won', rv.won);
    }
    // Haritadaki işaretin yönü ve uzaklığı (kameraya göre).
    const mk = g.mark;
    this.el.markDir.classList.toggle('show', mk !== null);
    if (mk) {
      const dx = mk.x - p.pos.x;
      const dz = mk.z - p.pos.z;
      const sn = Math.sin(g.camYaw);
      const cs = Math.cos(g.camYaw);
      const ang = Math.atan2(-dx * cs + dz * sn, dx * sn + dz * cs);
      const deg = `rotate(${Math.round((ang * 180) / Math.PI)}deg)`;
      if (this.last.markRot !== deg) {
        this.last.markRot = deg;
        this.el.markArrow.style.transform = deg;
      }
      const d = Math.hypot(dx, dz);
      this.text('markDist', `İŞARET ${d >= 1000 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d)} m`}`);
    }
    this.el.bossWrap.style.display = boss ? 'block' : 'none';
    if (boss) {
      this.text('bossName', boss.type.name.toLocaleUpperCase('tr'));
      this.width('boss', boss.hp / boss.maxHp);
      this.text('bossHint', boss.state === 'downed' ? 'YERDE — ENSESİNE VUR!' : boss.tag === 'huntress' ? 'Atla kaç, ağaçlara kanca at; bacaklarını kes ya da ensesine üç temiz kesik vur' : boss.tag === 'coban' ? 'Uzaktan kaya atar: düşeceği halkadan kaç, parça yağmuruna karşı yana koş; bacaklarına dört kesik, sonra enseye üç' : boss.tag === 'koc' ? 'Metal zırhlı: bacaklarına dört kesik, patlar mızrak ya da top — yere düşünce ensesine üç kesik' : boss.form ? 'Dönüşümcü: ensesine iki temiz kesik ya da dev gücüyle vur — düşerse iğnesi senin' : boss.long ? 'Kaburgalarının arasından içine gir: ortada asılı Buz Yürek’e vur' : boss.type.colossal ? 'Ayaklarının dibi yakar: kancayla sırtına çık, ensesine vur' : isColossus(boss.type) ? 'Suru döver: kancayla sırtına çık, ensesine vur' : 'Zırhlı: bacaklarını kes ya da Taş Yumruk kullan');
    }
  }
}
