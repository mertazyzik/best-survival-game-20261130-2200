// Game: phases (title / play / demo / win / lose), the day-night clock,
// building, messages, scoring, and the demo AI that plays itself.
import { VIEW, WORLD, DAY_LENGTH, NIGHT_LENGTH, CYCLE, WIN_DAY, PLAYER, COSTS, CAMPFIRE_LIGHT } from './config.js';
import { clamp, dist, mulberry32 } from './random.js';
import { World } from './world.js';
import { Player, Wolf, spawnWolves } from './entities.js';
import { Particles } from './particles.js';
import { SoundBank } from './audio.js';
import { Renderer } from './render.js';

export class Game {
  constructor(canvas, input) {
    this.canvas = canvas;
    this.input = input;
    this.sounds = new SoundBank();
    this.renderer = new Renderer(canvas);
    this.particles = new Particles();
    this.phase = 'title';
    this.time = 0;           // wall-ish game time (title blink, animations)
    this.playTime = 0;       // time inside a play session
    this.day = 1;
    this.timeInCycle = 0;    // 0..CYCLE, day first then night
    this.wolves = [];
    this.wolvesSlain = 0;
    this.shake = 0;
    this.message = '';
    this.messageT = 0;
    this.buildMode = null;   // 'campfire' | 'shelter' | 'fence' | null
    this.deathCause = '';
    this.demoIdle = 0;
    this.mouseWorldX = null; this.mouseWorldY = null;
    this.rng = mulberry32(20261130);
    this.reset();
    input.onKey = (code) => this.onKey(code);
  }
  get isNight() { return this.timeInCycle >= DAY_LENGTH; }
  get nightFactor() {
    if (!this.isNight) return 0;
    const t = (this.timeInCycle - DAY_LENGTH) / NIGHT_LENGTH;
    return clamp(Math.min(t * 4, (1 - t) * 4, 1), 0, 1);
  }
  reset() {
    this.world = new World(20261130);
    this.player = new Player(this.world);
    this.wolves = [];
    this.wolvesSlain = 0;
    this.particles = new Particles();
    this.day = 1; this.timeInCycle = 0; this.playTime = 0;
    this.buildMode = null; this.deathCause = '';
    this.shake = 0; this.message = ''; this.messageT = 0;
    this.demoIdle = 0;
    this.setMessage('Day 1 — gather wood, stone and berries before dark!');
  }
  start() {
    this.reset();
    this.phase = 'play';
    this.sounds.unlock();
    this.sounds.click();
  }
  startDemo() {
    this.reset();
    this.phase = 'demo';
    this.sounds.unlock();
  }
  onKey(code) {
    if (code === 'KeyM') { this.sounds.muted = !this.sounds.muted; return; }
    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'NumpadEnter') this.start();
      else if (code === 'KeyD') this.startDemo();
      return;
    }
    if (this.phase === 'demo') { this.start(); return; }
    if (this.phase === 'win' || this.phase === 'lose') {
      if (code === 'Enter' || code === 'NumpadEnter') this.start();
      return;
    }
    // play phase
    if (code === 'Enter' || code === 'NumpadEnter') { /* ignore */ }
    else if (code === 'KeyD' && this.phase === 'play') { /* D is move-right; demo only from title */ }
    else if (code === 'Escape') { this.buildMode = null; }
    else if (code === 'Digit1') this.toggleBuild('campfire');
    else if (code === 'Digit2') this.toggleBuild('shelter');
    else if (code === 'Digit3') this.toggleBuild('fence');
  }
  setMessage(text) { this.message = text; this.messageT = 5; }
  addFloatText(x, y, text, color) { this.particles.floatText(x, y, text, color); }
  spawnChips(x, y, color) { this.particles.chips(x, y, color); }
  stars() {
    let s = 1;
    if (this.world.hasStructure('campfire')) s += 1;
    if (this.world.hasStructure('shelter')) s += 1;
    return Math.min(3, s);
  }
  toggleBuild(kind) {
    if (this.buildMode === kind) { this.buildMode = null; return; }
    const cost = COSTS[kind];
    const p = this.player.inv;
    if (p.wood < cost.wood || p.stone < cost.stone) {
      this.setMessage(`Need ${cost.wood}🪵${cost.stone ? ` + ${cost.stone}🪨` : ''} for a ${kind} — you have ${p.wood}🪵 ${p.stone}🪨`);
      this.sounds.denied();
      return;
    }
    this.buildMode = kind;
    this.setMessage(`Placing ${kind} — click a spot near you. Esc to cancel.`);
  }
  tryBuildAt(wx, wy) {
    const kind = this.buildMode; if (!kind) return false;
    const p = this.player;
    if (dist(wx, wy, p.x, p.y) > 150) { this.setMessage('Too far — build closer to yourself.'); this.sounds.denied(); return false; }
    if (this.world.inPond(wx, wy)) { this.setMessage('Cannot build in the pond.'); this.sounds.denied(); return false; }
    for (const s of this.world.structures) {
      if (dist(wx, wy, s.x, s.y) < 60) { this.setMessage('Too close to another structure.'); this.sounds.denied(); return false; }
    }
    const cost = COSTS[kind];
    if (p.inv.wood < cost.wood || p.inv.stone < cost.stone) { this.setMessage('Not enough resources.'); this.sounds.denied(); return false; }
    p.inv.wood -= cost.wood; p.inv.stone -= cost.stone;
    this.world.addStructure(kind, wx, wy);
    this.sounds.build();
    this.particles.burst(wx, wy, '#ffd34d', 14);
    this.setMessage(kind === 'campfire' ? '🔥 Campfire lit! Wolves will keep their distance.' : kind === 'shelter' ? '⛺ Shelter built! A roof over your head.' : '🪵 Fence built!');
    this.buildMode = null;
    return true;
  }
  onWolfKilled(w) {
    this.wolvesSlain += 1;
    this.particles.burst(w.x, w.y, '#8a8f98', 16);
    this.sounds.wolfDie();
    this.setMessage(`Wolf slain! (${this.wolvesSlain} total)`);
  }
  onPlayerDeath() {
    if (this.phase !== 'play' && this.phase !== 'demo') return;
    this.deathCause = this.player.hunger <= 0
      ? 'Starved — hunger reached zero. Eat berries (Q) before it runs out.'
      : 'Torn apart by wolves in the dark. A campfire keeps them away.';
    this.phase = 'lose';
    this.sounds.lose();
  }
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 22);
    if (this.messageT > 0) this.messageT -= dt;
    this.particles.update(dt);
    // Campfire embers.
    for (const s of this.world.structures) {
      if (s.kind === 'campfire' && Math.random() < dt * 8) this.particles.embers(s.x, s.y - 6, 1);
    }
    if (this.phase === 'title') {
      this.demoIdle += dt;
      if (this.demoIdle > 14) this.startDemo();
      return;
    }
    if (this.phase === 'win' || this.phase === 'lose') return;
    const playing = this.phase === 'play' || this.phase === 'demo';
    if (!playing) return;
    this.playTime += dt;
    // Day/night clock.
    const prevNight = this.isNight;
    const prevDay = this.day;
    this.timeInCycle += dt;
    if (this.timeInCycle >= CYCLE) {
      this.timeInCycle -= CYCLE;
      this.day += 1;
      if (this.day >= WIN_DAY) { this.phase = 'win'; this.sounds.win(); return; }
      this.setMessage(`☀️ Dawn of Day ${this.day} — you survived the night!`);
      this.sounds.dawn();
    }
    if (!prevNight && this.isNight) {
      spawnWolves(this, this.day, this.rng);
    }
    // Mouse world position (for axe aim + build ghost).
    const cam = this.renderer.cam(this);
    this.mouseWorldX = this.input.mouse.x + cam.x;
    this.mouseWorldY = this.input.mouse.y + cam.y;
    if (this.phase === 'demo') this.demoAI(dt);
    this.player.update(dt, this.input, this);
    // Gather / swing / eat keys.
    if (this.phase === 'play' || this.phase === 'demo') {
      if (this.input.justPressed('KeyE') || this.input.mouse.clicked) {
        if (this.buildMode) this.tryBuildAt(this.mouseWorldX, this.mouseWorldY);
        else if (!this.player.tryGather(this)) this.player.trySwing(this);
      }
      if (this.input.justPressed('Space')) this.player.trySwing(this);
      if (this.input.justPressed('KeyQ')) this.player.eatBerry(this);
    }
    // Resolve a finished gather swing.
    if (this.player.gatherTarget && this.player.gatherT <= 0) this.player.resolveGather(this);
    // Wolves.
    for (const w of this.wolves) if (w.hp > 0) w.update(dt, this);
    this.wolves = this.wolves.filter((w) => w.hp > 0);
    this.world.update(dt);
    this.input.endFrame();
    void prevDay;
  }
  // Simple demo AI: gather nearest resource, build a campfire when it can,
  // eat when hungry, swing when a wolf is close, flee when hurt.
  demoAI(dt) {
    const p = this.player;
    const keys = new Set();
    const wolvesNear = this.wolves.filter((w) => dist(w.x, w.y, p.x, p.y) < 120);
    if (p.hp < 40 && wolvesNear.length) {
      // Flee from the nearest wolf.
      const w = wolvesNear[0];
      if (w.x > p.x) keys.add('KeyA'); else keys.add('KeyD');
      if (w.y > p.y) keys.add('KeyW'); else keys.add('KeyS');
    } else if (wolvesNear.length && p.swingCd <= 0) {
      const w = wolvesNear[0];
      this.mouseWorldX = w.x; this.mouseWorldY = w.y;
      p.trySwing(this);
    } else if (p.hunger < 35 && p.inv.berry > 0) {
      p.eatBerry(this);
    } else if (!this.world.hasStructure('campfire') && p.inv.wood >= COSTS.campfire.wood && p.inv.stone >= COSTS.campfire.stone) {
      this.tryBuildAt(p.x + 60, p.y + 30);
    } else {
      const target = this.world.nearestResource(p.x, p.y, 9999);
      if (target) {
        const o = target.obj;
        const d = dist(p.x, p.y, o.x, o.y);
        if (d > 55) {
          if (o.x > p.x + 8) keys.add('KeyD'); else if (o.x < p.x - 8) keys.add('KeyA');
          if (o.y > p.y + 8) keys.add('KeyS'); else if (o.y < p.y - 8) keys.add('KeyW');
        } else {
          p.tryGather(this);
        }
      }
    }
    this.input.setVirtual(keys, null);
  }
  render() { this.renderer.draw(this); }
}
