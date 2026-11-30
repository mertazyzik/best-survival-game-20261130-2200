// Player + wolves: movement, gathering, axe combat, hunger/health, and the
// wolf AI (chase the player, shy away from campfire light).
import { PLAYER, WOLF, WORLD, RESOURCES, BERRY_FOOD, CAMPFIRE_LIGHT, CAMPFIRE_HEAL } from './config.js';
import { clamp, dist, mulberry32, randRange } from './random.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.x = WORLD.w / 2; this.y = WORLD.h / 2;
    this.vx = 0; this.vy = 0; this.face = 1; // facing: 1 right, -1 left
    this.hp = PLAYER.maxHp; this.hunger = PLAYER.maxHunger;
    this.inv = { wood: 0, stone: 0, berry: 2 };
    this.swingT = 0; this.swingCd = 0; this.swingAngle = 0;
    this.gatherT = 0; this.gatherTarget = null;
    this.walkPhase = 0; this.moving = false; this.hurtT = 0;
    this.dead = false;
  }
  get alive() { return this.hp > 0; }
  update(dt, input, game) {
    if (!this.alive) return;
    const mv = input.moveVector();
    this.moving = mv.x !== 0 || mv.y !== 0;
    if (mv.x !== 0) this.face = mv.x > 0 ? 1 : -1;
    const sp = PLAYER.speed;
    let nx = this.x + mv.x * sp * dt, ny = this.y + mv.y * sp * dt;
    nx = clamp(nx, 24, WORLD.w - 24); ny = clamp(ny, 24, WORLD.h - 24);
    // Blocked by pond and structures (simple circle push-out).
    if (!this.world.inPond(nx, this.y)) this.x = nx;
    if (!this.world.inPond(this.x, ny)) this.y = ny;
    for (const s of this.world.structures) {
      const d = dist(this.x, this.y, s.x, s.y);
      const min = s.kind === 'shelter' ? 52 : 26;
      if (d < min && d > 0.01) { this.x = s.x + ((this.x - s.x) / d) * min; this.y = s.y + ((this.y - s.y) / d) * min; }
    }
    if (this.moving) this.walkPhase += dt * 10;
    // Hunger / health. Starvation drains health — and no campfire warmth
    // can save you from it, so the fire only heals while you are fed.
    // (Otherwise starve damage and fire heal cancel out at ~0 HP and the
    // player can never die while standing by a fire.)
    this.hunger = Math.max(0, this.hunger - PLAYER.hungerDrain * dt);
    if (this.hunger <= 0) {
      this.hp = Math.max(0, this.hp - PLAYER.starveDamage * dt);
      if (this.hp <= 0) { this.dead = true; game.onPlayerDeath(); return; }
    } else if (this.hunger > 50 && this.hp < PLAYER.maxHp) { this.hp = Math.min(PLAYER.maxHp, this.hp + PLAYER.regenRate * dt); }
    // Warmth: near a lit campfire heals slowly.
    if (this.hunger > 0) {
      for (const s of this.world.structures) {
        if (s.kind === 'campfire' && dist(this.x, this.y, s.x, s.y) < CAMPFIRE_LIGHT * 0.7) {
          this.hp = Math.min(PLAYER.maxHp, this.hp + CAMPFIRE_HEAL * dt);
        }
      }
    }
    if (this.hurtT > 0) this.hurtT -= dt;
    if (this.swingCd > 0) this.swingCd -= dt;
    if (this.swingT > 0) this.swingT -= dt;
    if (this.gatherT > 0) this.gatherT -= dt;
    if (this.hp <= 0) { this.dead = true; game.onPlayerDeath(); }
  }
  // Start a gather action on the nearest resource (E or click).
  tryGather(game) {
    if (this.gatherT > 0 || this.swingT > 0) return false;
    const target = this.world.nearestResource(this.x, this.y, PLAYER.gatherRange);
    if (!target) return false;
    this.gatherTarget = target;
    this.gatherT = 0.34;
    this.swingT = 0.3;
    this.swingAngle = Math.atan2(target.obj.y - this.y, target.obj.x - this.x);
    game.sounds.chop();
    return true;
  }
  // Resolve the gather when the swing lands.
  resolveGather(game) {
    const t = this.gatherTarget; if (!t) return;
    this.gatherTarget = null;
    const o = t.obj;
    if (t.kind === 'tree') {
      o.hits -= 1;
      game.spawnChips(o.x, o.y, '#8a5a2b');
      if (o.hits <= 0) {
        this.inv.wood += RESOURCES.tree.yieldWood;
        game.addFloatText(o.x, o.y - 30, `+${RESOURCES.tree.yieldWood} WOOD`, '#f2c14e');
        game.sounds.pickup();
        this.world.trees = this.world.trees.filter((x) => x !== o);
      }
    } else if (t.kind === 'rock') {
      o.hits -= 1;
      game.spawnChips(o.x, o.y, '#9aa0aa');
      if (o.hits <= 0) {
        this.inv.stone += RESOURCES.rock.yieldStone;
        game.addFloatText(o.x, o.y - 26, `+${RESOURCES.rock.yieldStone} STONE`, '#cfd6de');
        game.sounds.pickup();
        this.world.rocks = this.world.rocks.filter((x) => x !== o);
      }
    } else if (t.kind === 'bush') {
      o.ready = false; o.regrow = RESOURCES.bush.regrow;
      this.inv.berry += RESOURCES.bush.yieldBerry;
      game.addFloatText(o.x, o.y - 26, `+${RESOURCES.bush.yieldBerry} BERRIES`, '#e08bd8');
      game.sounds.pickup();
    }
  }
  // Axe swing (Space): hits wolves in front.
  trySwing(game) {
    if (this.swingCd > 0 || this.gatherT > 0) return false;
    this.swingCd = PLAYER.swingCooldown;
    this.swingT = 0.28;
    // Aim at mouse if the pointer moved recently, else facing direction.
    const mx = game.mouseWorldX, my = game.mouseWorldY;
    this.swingAngle = (mx !== null && dist(this.x, this.y, mx, my) > 30)
      ? Math.atan2(my - this.y, mx - this.x)
      : (this.face > 0 ? 0 : Math.PI);
    game.sounds.swing();
    let hitAny = false;
    for (const w of game.wolves) {
      if (w.hp <= 0) continue;
      const d = dist(this.x, this.y, w.x, w.y);
      if (d > PLAYER.swingRange + WOLF.radius) continue;
      let da = Math.atan2(w.y - this.y, w.x - this.x) - this.swingAngle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) > PLAYER.swingArc) continue;
      w.hp -= PLAYER.swingDamage;
      w.kx = Math.cos(this.swingAngle) * 260; w.ky = Math.sin(this.swingAngle) * 260;
      w.flash = 0.15;
      game.addFloatText(w.x, w.y - 24, `-${PLAYER.swingDamage}`, '#ffd34d');
      game.spawnChips(w.x, w.y, '#e5484d');
      hitAny = true;
      if (w.hp <= 0) { game.onWolfKilled(w); }
    }
    if (hitAny) game.sounds.hit();
    return true;
  }
  eatBerry(game) {
    if (this.inv.berry <= 0) { game.setMessage('No berries — pick a bush!'); game.sounds.denied(); return false; }
    if (this.hunger >= PLAYER.maxHunger) { game.setMessage('Already full.'); return false; }
    this.inv.berry -= 1;
    this.hunger = Math.min(PLAYER.maxHunger, this.hunger + BERRY_FOOD);
    game.addFloatText(this.x, this.y - 34, `+${BERRY_FOOD} HUNGER`, '#8be28b');
    game.sounds.eat();
    return true;
  }
  hurt(amount, game) {
    if (!this.alive || this.hurtT > 0) return;
    this.hp = Math.max(0, this.hp - amount);
    this.hurtT = 0.5;
    game.sounds.hurt();
    game.shake = 6;
    if (this.hp <= 0) { this.dead = true; game.onPlayerDeath(); }
  }
}

export class Wolf {
  constructor(x, y) {
    this.x = x; this.y = y; this.hp = WOLF.hp; this.kx = 0; this.ky = 0;
    this.attackCd = 0; this.flash = 0; this.walkPhase = Math.random() * 6;
    this.howlT = 0;
  }
  update(dt, game) {
    const p = game.player;
    if (this.flash > 0) this.flash -= dt;
    if (this.attackCd > 0) this.attackCd -= dt;
    // Knockback decay.
    this.x += this.kx * dt; this.y += this.ky * dt;
    this.kx *= Math.pow(0.001, dt); this.ky *= Math.pow(0.001, dt);
    if (!p.alive) return;
    const d = dist(this.x, this.y, p.x, p.y);
    // Campfire light repels: wolves circle outside the glow.
    let repel = null;
    for (const s of game.world.structures) {
      if (s.kind !== 'campfire') continue;
      const fd = dist(this.x, this.y, s.x, s.y);
      if (fd < WOLF.fireRepel) { repel = s; break; }
    }
    let tx, ty;
    if (repel) { tx = this.x + (this.x - repel.x); ty = this.y + (this.y - repel.y); }
    else { tx = p.x; ty = p.y; }
    const dd = dist(this.x, this.y, tx, ty) || 1;
    const sp = WOLF.speed * (game.isNight ? 1 : 0.85);
    if (d > WOLF.attackRange || repel) {
      this.x += ((tx - this.x) / dd) * sp * dt;
      this.y += ((ty - this.y) / dd) * sp * dt;
      this.walkPhase += dt * 11;
    }
    this.x = clamp(this.x, 20, WORLD.w - 20);
    this.y = clamp(this.y, 20, WORLD.h - 20);
    if (!repel && d <= WOLF.attackRange + 6 && this.attackCd <= 0) {
      this.attackCd = WOLF.attackCooldown;
      p.hurt(WOLF.damage, game);
      game.addFloatText(p.x, p.y - 30, `-${WOLF.damage} HP`, '#ff6b6b');
    }
  }
}

// Spawn wolves at night around the world edges.
export function spawnWolves(game, night, rng) {
  const count = WOLF.nightSpawn[Math.min(night - 1, 2)];
  const r = rng || mulberry32(1000 + night * 77);
  for (let i = 0; i < count; i++) {
    const side = Math.floor(r() * 4);
    let x, y;
    if (side === 0) { x = randRange(r, 60, WORLD.w - 60); y = 60; }
    else if (side === 1) { x = randRange(r, 60, WORLD.w - 60); y = WORLD.h - 60; }
    else if (side === 2) { x = 60; y = randRange(r, 60, WORLD.h - 60); }
    else { x = WORLD.w - 60; y = randRange(r, 60, WORLD.h - 60); }
    game.wolves.push(new Wolf(x, y));
  }
  game.setMessage(`Night ${night}: ${count} ${count === 1 ? 'wolf' : 'wolves'} stalk the dark!`);
  game.sounds.wolfHowl();
}
