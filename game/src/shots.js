// Deterministic staging for screenshots: ?shot=title|day|night|build|win
// poses the game with a fixed state so each screenshot is reproducible and
// shows a different face of the game. Real renders of the game's own code.
import { COSTS } from './config.js';
import { Wolf } from './entities.js';

export function applyShot(game, shot) {
  const p = game.player;
  const put = (x, y) => { p.x = x; p.y = y; };
  if (shot === 'title') {
    game.phase = 'title';
    return;
  }
  game.phase = 'play';
  if (shot === 'day') {
    // Mid-day, chopping a tree next to a built campfire + fence.
    game.day = 1; game.timeInCycle = 26;
    p.inv.wood = 6; p.inv.stone = 4; p.inv.berry = 4;
    game.world.addStructure('campfire', 700, 420);
    game.world.addStructure('fence', 640, 470);
    game.world.addStructure('fence', 760, 470);
    const tree = game.world.trees.find((t) => t.x > 500 && t.x < 620 && t.y > 300 && t.y < 420) || game.world.trees[0];
    put(tree.x - 40, tree.y + 30);
    p.face = 1;
    p.gatherTarget = { kind: 'tree', obj: tree };
    p.gatherT = 0.3; p.swingT = 0.28;
    p.swingAngle = Math.atan2(tree.y - p.y, tree.x - p.x);
    game.setMessage('Chop trees for wood — build before nightfall!');
    return;
  }
  if (shot === 'night') {
    // Night 2: two wolves closing in, campfire lit, player mid-swing.
    game.day = 2; game.timeInCycle = 95;
    p.inv.wood = 11; p.inv.stone = 6; p.inv.berry = 3;
    p.hp = 72; p.hunger = 58;
    game.world.addStructure('campfire', 560, 330);
    game.world.addStructure('shelter', 700, 300);
    put(560, 400);
    const w1 = new Wolf(620, 370); w1.walkPhase = 1.2;
    const w2 = new Wolf(500, 370); w2.walkPhase = 3.1;
    game.wolves = [w1, w2];
    p.swingT = 0.2; p.swingAngle = Math.atan2(w1.y - p.y, w1.x - p.x);
    game.setMessage('🌙 NIGHT 2: wolves stalk the dark — stay near the fire!');
    return;
  }
  if (shot === 'build') {
    // Day 2: placing a shelter, inventory full, campfire already lit.
    game.day = 2; game.timeInCycle = 18;
    p.inv.wood = 14; p.inv.stone = 8; p.inv.berry = 5;
    game.world.addStructure('campfire', 480, 380);
    put(560, 420);
    game.buildMode = 'shelter';
    game.setMessage('Placing SHELTER — click a spot near you. Esc to cancel.');
    return;
  }
  if (shot === 'win') {
    game.day = 3; game.timeInCycle = 10; // dawn light behind the win banner
    p.inv.wood = 9; p.inv.stone = 5; p.inv.berry = 2;
    game.world.addStructure('campfire', 560, 330);
    game.world.addStructure('shelter', 700, 300);
    game.wolvesSlain = 4;
    put(560, 400);
    game.message = ''; game.messageT = 0;
    game.phase = 'win';
    return;
  }
  // default: plain play
}
