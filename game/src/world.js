// World generation + resources + structures: trees to chop, rocks to mine,
// berry bushes to pick, a pond, and what the player builds (campfire,
// shelter, fence). Fixed seed so the map is the same every run.
import { WORLD, RESOURCES } from './config.js';
import { mulberry32, randRange, randInt, dist } from './random.js';

export class World {
  constructor(seed = 20261130) {
    this.seed = seed;
    const rng = mulberry32(seed);
    this.trees = []; this.rocks = []; this.bushes = [];
    this.structures = []; // {kind:'campfire'|'shelter'|'fence', x, y, lit}
    this.decor = [];      // grass tufts, flowers, pebbles {x,y,kind}
    this.pond = { x: 1180, y: 880, rx: 170, ry: 110 };
    // Scatter resources, keeping clear of the pond and the spawn clearing.
    const clearOf = (x, y, r) =>
      dist(x, y, this.pond.x, this.pond.y) > this.pond.rx + r &&
      dist(x, y, WORLD.w / 2, WORLD.h / 2) > 130;
    for (let i = 0; i < 46; i++) {
      const x = randRange(rng, 60, WORLD.w - 60), y = randRange(rng, 60, WORLD.h - 60);
      if (clearOf(x, y, 70)) this.trees.push({ x, y, hits: RESOURCES.tree.hits, maxHits: RESOURCES.tree.hits, sway: randRange(rng, 0, 6.28) });
    }
    for (let i = 0; i < 26; i++) {
      const x = randRange(rng, 60, WORLD.w - 60), y = randRange(rng, 60, WORLD.h - 60);
      if (clearOf(x, y, 60)) this.rocks.push({ x, y, hits: RESOURCES.rock.hits, maxHits: RESOURCES.rock.hits });
    }
    for (let i = 0; i < 18; i++) {
      const x = randRange(rng, 60, WORLD.w - 60), y = randRange(rng, 60, WORLD.h - 60);
      if (clearOf(x, y, 60)) this.bushes.push({ x, y, ready: true, regrow: 0 });
    }
    for (let i = 0; i < 220; i++) {
      this.decor.push({ x: randRange(rng, 20, WORLD.w - 20), y: randRange(rng, 20, WORLD.h - 20), kind: randInt(rng, 0, 2) });
    }
  }
  inPond(x, y) {
    const dx = (x - this.pond.x) / this.pond.rx, dy = (y - this.pond.y) / this.pond.ry;
    return dx * dx + dy * dy < 1;
  }
  // Nearest gatherable resource within range of (x, y), or null.
  nearestResource(x, y, range) {
    let best = null, bestD = range;
    for (const t of this.trees) { const d = dist(x, y, t.x, t.y); if (d < bestD) { bestD = d; best = { kind: 'tree', obj: t }; } }
    for (const r of this.rocks) { const d = dist(x, y, r.x, r.y); if (d < bestD) { bestD = d; best = { kind: 'rock', obj: r }; } }
    for (const b of this.bushes) { if (!b.ready) continue; const d = dist(x, y, b.x, b.y); if (d < bestD) { bestD = d; best = { kind: 'bush', obj: b }; } }
    return best;
  }
  // Nearest structure within range.
  nearestStructure(x, y, range) {
    let best = null, bestD = range;
    for (const s of this.structures) { const d = dist(x, y, s.x, s.y); if (d < bestD) { bestD = d; best = s; } }
    return best;
  }
  addStructure(kind, x, y) {
    const s = { kind, x, y, lit: kind === 'campfire' };
    this.structures.push(s);
    return s;
  }
  hasStructure(kind) { return this.structures.some((s) => s.kind === kind); }
  update(dt) {
    for (const b of this.bushes) {
      if (!b.ready) { b.regrow -= dt; if (b.regrow <= 0) { b.ready = true; b.regrow = 0; } }
    }
  }
}
