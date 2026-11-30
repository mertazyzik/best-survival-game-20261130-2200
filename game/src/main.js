// EMBERFALL — Survive the Wilds: bootstrap, 60fps loop, and test hooks.
// The loop never dies on one bad frame: rAF is scheduled first and the
// update is wrapped in try/catch, so a single error can never freeze play.
import { Game } from './game.js';
import { Input } from './input.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const input = new Input(canvas);
const game = new Game(canvas, input);

// Staging: ?shot=title|day|night|build|win (and ?seed= ignored, map is fixed).
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  game.phase = 'play';
  game.reset();
  applyShot(game, shot);
  // Freeze the staged pose: stop the clock so screenshots are stable.
  game.frozen = true;
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  try {
    if (!game.frozen) game.update(dt);
    else { game.time += dt; game.particles.update(dt); }
    game.render();
  } catch (err) {
    console.error('EMBERFALL frame error:', err);
  }
}
requestAnimationFrame(frame);

// Test hooks for the headless playtest (window.__surv).
window.__surv = {
  game,
  start: () => game.start(),
  phase: () => game.phase,
  state: () => ({
    phase: game.phase, day: game.day, timeInCycle: game.timeInCycle,
    isNight: game.isNight, hp: game.player.hp, hunger: game.player.hunger,
    inv: { ...game.player.inv }, wolves: game.wolves.length,
    wolvesSlain: game.wolvesSlain, structures: game.world.structures.map((s) => s.kind),
    x: game.player.x, y: game.player.y,
  }),
  set: (patch) => {
    const p = game.player;
    if (patch.hp !== undefined) p.hp = patch.hp;
    if (patch.hunger !== undefined) p.hunger = patch.hunger;
    if (patch.wood !== undefined) p.inv.wood = patch.wood;
    if (patch.stone !== undefined) p.inv.stone = patch.stone;
    if (patch.berry !== undefined) p.inv.berry = patch.berry;
    if (patch.timeInCycle !== undefined) game.timeInCycle = patch.timeInCycle;
    if (patch.day !== undefined) game.day = patch.day;
    if (patch.x !== undefined) p.x = patch.x;
    if (patch.y !== undefined) p.y = patch.y;
  },
  buildAt: (kind) => {
    const p = game.player;
    return game.tryBuildAt(p.x + 60, p.y + 30);
  },
  gatherNearest: () => game.player.tryGather(game),
  swing: () => game.player.trySwing(game),
};
