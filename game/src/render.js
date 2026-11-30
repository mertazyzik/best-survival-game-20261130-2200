// All drawing: the world (grass, pond, trees, rocks, bushes, structures),
// the player and wolves, campfire light, the day/night overlay, the HUD
// (health, hunger, day dial, inventory, build bar) and the title/win/lose
// screens. Everything is drawn procedurally on one canvas — no images.
import { VIEW, WORLD, DAY_LENGTH, NIGHT_LENGTH, CYCLE, WIN_DAY, COSTS, COLORS, CONTROLS_TEXT } from './config.js';
import { clamp, lerp } from './random.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // Offscreen layer for the night darkness: holes are punched in THIS
    // layer only (destination-out on the main canvas would erase the world
    // underneath too, washing the campfire light out to a blank glow).
    this.darkCanvas = document.createElement('canvas');
    this.darkCanvas.width = VIEW.w; this.darkCanvas.height = VIEW.h;
    this.darkCtx = this.darkCanvas.getContext('2d');
  }
  draw(game) {
    const ctx = this.ctx;
    const { player, world } = game;
    ctx.save();
    ctx.clearRect(0, 0, VIEW.w, VIEW.h);
    if (game.phase === 'title') { this.drawTitle(game); ctx.restore(); return; }
    if (game.phase === 'win' || game.phase === 'lose') { this.drawWorld(game); this.drawOverlay(game); this.drawHUD(game); this.drawEndScreen(game); ctx.restore(); return; }
    this.drawWorld(game);
    this.drawOverlay(game);
    this.drawHUD(game);
    if (game.phase === 'demo') this.drawDemoBanner(game);
    ctx.restore();
  }
  cam(game) {
    const p = game.player;
    const x = clamp(p.x - VIEW.w / 2, 0, WORLD.w - VIEW.w);
    const y = clamp(p.y - VIEW.h / 2, 0, WORLD.h - VIEW.h);
    return { x, y };
  }
  drawWorld(game) {
    const ctx = this.ctx;
    const { world, player, time } = game;
    const night = game.nightFactor; // 0 day .. 1 night
    const cam = this.cam(game);
    const shx = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
    const shy = game.shake > 0 ? (Math.random() - 0.5) * game.shake : 0;
    ctx.save();
    ctx.translate(-cam.x + shx, -cam.y + shy);
    // Ground.
    const grass = COLORS.grassDay; // day palette always: the night overlay darkens it, and the campfire light holes then reveal full colour
    ctx.fillStyle = grass;
    ctx.fillRect(cam.x - 20, cam.y - 20, VIEW.w + 40, VIEW.h + 40);
    // Mow stripes for readability.
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    for (let y = 0; y < WORLD.h; y += 80) ctx.fillRect(0, y, WORLD.w, 40);
    // Pond.
    ctx.fillStyle = COLORS.water;
    ctx.beginPath(); ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx - 10, world.pond.ry - 8, 0, 0.3, 2.2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('💧 POND', world.pond.x, world.pond.y - 4);
    // Decor.
    for (const d of world.decor) {
      if (d.x < cam.x - 20 || d.x > cam.x + VIEW.w + 20 || d.y < cam.y - 20 || d.y > cam.y + VIEW.h + 20) continue;
      if (d.kind === 0) { ctx.strokeStyle = '#3c7a33'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 3, d.y - 9); ctx.moveTo(d.x + 3, d.y); ctx.lineTo(d.x + 5, d.y - 8); ctx.stroke(); }
      else if (d.kind === 1) { ctx.fillStyle = '#e08bd8'; ctx.beginPath(); ctx.arc(d.x, d.y, 3, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.fillStyle = '#6b6f66'; ctx.beginPath(); ctx.arc(d.x, d.y, 2.5, 0, Math.PI * 2); ctx.fill(); }
    }
    // Structures (under actors).
    for (const s of world.structures) this.drawStructure(game, s);
    // Resources.
    for (const t of world.trees) this.drawTree(game, t);
    for (const r of world.rocks) this.drawRock(game, r);
    for (const b of world.bushes) this.drawBush(game, b);
    // Wolves (behind player when above, simple y-sort is skipped for clarity).
    for (const w of game.wolves) if (w.hp > 0) this.drawWolf(game, w);
    // Player.
    this.drawPlayer(game, player);
    // Particles.
    for (const p of game.particles.list) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floating texts.
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    for (const t of game.particles.texts) {
      ctx.globalAlpha = clamp(t.life, 0, 1);
      ctx.fillStyle = t.color; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
      ctx.strokeText(t.text, t.x, t.y); ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // Night darkness + campfire glow (screen space, after world). The dark
    // is painted on an offscreen layer and holes are punched in that layer,
    // so the world underneath stays fully visible inside the light.
    if (night > 0.02) {
      const dc = this.darkCtx;
      dc.clearRect(0, 0, VIEW.w, VIEW.h);
      dc.globalCompositeOperation = 'source-over';
      dc.fillStyle = `rgba(6, 10, 26, ${0.5 * night})`;
      dc.fillRect(0, 0, VIEW.w, VIEW.h);
      dc.globalCompositeOperation = 'destination-out';
      for (const s of world.structures) {
        if (s.kind !== 'campfire') continue;
        const sx = s.x - cam.x, sy = s.y - cam.y;
        const g = dc.createRadialGradient(sx, sy, 10, sx, sy, 230);
        g.addColorStop(0, 'rgba(0,0,0,0.98)'); g.addColorStop(0.6, 'rgba(0,0,0,0.7)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        dc.fillStyle = g; dc.beginPath(); dc.arc(sx, sy, 230, 0, Math.PI * 2); dc.fill();
      }
      const px = player.x - cam.x, py = player.y - cam.y;
      const pg = dc.createRadialGradient(px, py, 8, px, py, 150);
      pg.addColorStop(0, 'rgba(0,0,0,0.95)'); pg.addColorStop(1, 'rgba(0,0,0,0)');
      dc.fillStyle = pg; dc.beginPath(); dc.arc(px, py, 150, 0, Math.PI * 2); dc.fill();
      dc.globalCompositeOperation = 'source-over';
      ctx.drawImage(this.darkCanvas, 0, 0);
      // Warm tint around campfires.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of world.structures) {
        if (s.kind !== 'campfire') continue;
        const sx = s.x - cam.x, sy = s.y - cam.y;
        const g = ctx.createRadialGradient(sx, sy, 5, sx, sy, 150);
        g.addColorStop(0, 'rgba(255,150,40,0.20)'); g.addColorStop(1, 'rgba(255,150,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 150, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }
  drawTree(game, t) {
    const ctx = this.ctx;
    const sway = Math.sin(game.time * 1.2 + t.sway) * 2;
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(t.x - 4, t.y - 6, 8, 22);
    ctx.fillStyle = t.hits < t.maxHits ? '#3a7a35' : '#2f6b2f';
    ctx.beginPath(); ctx.moveTo(t.x + sway, t.y - 52);
    ctx.lineTo(t.x - 20 + sway, t.y - 8); ctx.lineTo(t.x + 20 + sway, t.y - 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3f8a3a';
    ctx.beginPath(); ctx.moveTo(t.x + sway, t.y - 66);
    ctx.lineTo(t.x - 14 + sway, t.y - 30); ctx.lineTo(t.x + 14 + sway, t.y - 30); ctx.closePath(); ctx.fill();
    if (t.hits < t.maxHits) {
      ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${t.hits}/${t.maxHits}`, t.x, t.y - 72);
    }
  }
  drawRock(game, r) {
    const ctx = this.ctx;
    ctx.fillStyle = '#7d838d';
    ctx.beginPath(); ctx.moveTo(r.x - 18, r.y + 8); ctx.lineTo(r.x - 12, r.y - 14); ctx.lineTo(r.x + 8, r.y - 18); ctx.lineTo(r.x + 18, r.y + 2); ctx.lineTo(r.x + 10, r.y + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a7adb8';
    ctx.beginPath(); ctx.moveTo(r.x - 12, r.y - 14); ctx.lineTo(r.x + 8, r.y - 18); ctx.lineTo(r.x + 2, r.y - 4); ctx.closePath(); ctx.fill();
    if (r.hits < r.maxHits) {
      ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${r.hits}/${r.maxHits}`, r.x, r.y - 24);
    }
  }
  drawBush(game, b) {
    const ctx = this.ctx;
    if (!b.ready) {
      ctx.fillStyle = '#4a6b3a';
      ctx.beginPath(); ctx.arc(b.x, b.y, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c9d6c9'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('regrowing…', b.x, b.y - 16);
      return;
    }
    ctx.fillStyle = '#3f7a34';
    ctx.beginPath(); ctx.arc(b.x - 8, b.y, 11, 0, Math.PI * 2); ctx.arc(b.x + 8, b.y, 11, 0, Math.PI * 2); ctx.arc(b.x, b.y - 8, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c65ab8';
    for (const [dx, dy] of [[-8, -4], [6, -8], [0, 4], [10, 2]]) { ctx.beginPath(); ctx.arc(b.x + dx, b.y + dy, 3.5, 0, Math.PI * 2); ctx.fill(); }
  }
  drawStructure(game, s) {
    const ctx = this.ctx;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#5a4632';
      ctx.beginPath(); ctx.arc(s.x, s.y, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a5a38';
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ctx.fillRect(s.x + Math.cos(a) * 10 - 2, s.y + Math.sin(a) * 6 - 2, 12, 4); }
      const fl = 12 + Math.sin(game.time * 9) * 3;
      ctx.fillStyle = '#ff7b24';
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 8 - fl); ctx.quadraticCurveTo(s.x + 9, s.y - 2, s.x, s.y + 6); ctx.quadraticCurveTo(s.x - 9, s.y - 2, s.x, s.y - 8 - fl); ctx.fill();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.moveTo(s.x, s.y - 4 - fl * 0.6); ctx.quadraticCurveTo(s.x + 5, s.y, s.x, s.y + 4); ctx.quadraticCurveTo(s.x - 5, s.y, s.x, s.y - 4 - fl * 0.6); ctx.fill();
      // Label, unless the player is standing right on the fire — then the
      // player's own name tag would collide with it.
      if (Math.hypot(game.player.x - s.x, game.player.y - s.y) > 110) {
        ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🔥 CAMPFIRE — wolves keep away', s.x, s.y - 30);
      }
    } else if (s.kind === 'shelter') {
      ctx.fillStyle = '#8a5a2b';
      ctx.fillRect(s.x - 34, s.y - 6, 68, 26);
      ctx.fillStyle = '#a9743c';
      ctx.beginPath(); ctx.moveTo(s.x - 40, s.y - 6); ctx.lineTo(s.x, s.y - 40); ctx.lineTo(s.x + 40, s.y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d3a17';
      ctx.fillRect(s.x - 8, s.y + 4, 16, 16);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('⛺ SHELTER', s.x, s.y - 48);
    } else if (s.kind === 'fence') {
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(s.x - 26, s.y - 14); ctx.lineTo(s.x + 26, s.y - 14); ctx.moveTo(s.x - 26, s.y + 2); ctx.lineTo(s.x + 26, s.y + 2); ctx.stroke();
      ctx.fillStyle = '#6b4423';
      for (const dx of [-26, 0, 26]) ctx.fillRect(s.x + dx - 2, s.y - 20, 4, 30);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('FENCE', s.x, s.y - 26);
    }
  }
  drawPlayer(game, p) {
    const ctx = this.ctx;
    const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
    const blink = p.hurtT > 0 && Math.floor(game.time * 14) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Body: hooded survivor (white rim so it reads at night too).
    ctx.fillStyle = '#c98a3d';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a4a1e';
    ctx.beginPath(); ctx.arc(p.x, p.y - 8 + bob, 11, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(p.x + p.face * 3, p.y - 6 + bob, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20242a';
    ctx.beginPath(); ctx.arc(p.x + p.face * 6, p.y - 7 + bob, 1.8, 0, Math.PI * 2); ctx.fill();
    // Axe in hand.
    const ax = p.x + p.face * 14, ay = p.y + 2 + bob;
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + p.face * 4, ay - 12); ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(ax + p.face * 5, ay - 13, 5, 0, Math.PI * 2); ctx.fill();
    // Swing arc.
    if (p.swingT > 0) {
      ctx.strokeStyle = 'rgba(255, 220, 90, 0.9)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 52, p.swingAngle - 0.9, p.swingAngle + 0.9); ctx.stroke();
    }
    ctx.restore();
    // Name tag.
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('YOU — the survivor', p.x, p.y - 26 + bob);
  }
  drawWolf(game, w) {
    const ctx = this.ctx;
    const bob = Math.sin(w.walkPhase) * 2;
    ctx.save();
    if (w.flash > 0) ctx.globalAlpha = 0.6;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(w.x, w.y + 12, 13, 4, 0, 0, Math.PI * 2); ctx.fill();
    const dir = game.player.x >= w.x ? 1 : -1;
    ctx.fillStyle = '#5d636e';
    ctx.strokeStyle = '#9aa0aa'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(w.x, w.y + bob, 18, 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Head + ears + snout.
    ctx.beginPath(); ctx.arc(w.x + dir * 16, w.y - 4 + bob, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + dir * 12, w.y - 11 + bob); ctx.lineTo(w.x + dir * 10, w.y - 19 + bob); ctx.lineTo(w.x + dir * 16, w.y - 12 + bob); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w.x + dir * 18, w.y - 11 + bob); ctx.lineTo(w.x + dir * 18, w.y - 19 + bob); ctx.lineTo(w.x + dir * 22, w.y - 11 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2f333a';
    ctx.beginPath(); ctx.ellipse(w.x + dir * 24, w.y - 2 + bob, 5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    // Glowing eyes (big enough to read at 1280px wide).
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath(); ctx.arc(w.x + dir * 17, w.y - 6 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(w.x + dir * 12, w.y - 6 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
    // Tail.
    ctx.strokeStyle = '#5d636e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w.x - dir * 17, w.y + bob); ctx.quadraticCurveTo(w.x - dir * 28, w.y - 6 + bob, w.x - dir * 24, w.y - 12 + bob); ctx.stroke();
    ctx.restore();
    // HP bar + label.
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(w.x - 16, w.y - 30, 32, 5);
    ctx.fillStyle = '#e5484d'; ctx.fillRect(w.x - 16, w.y - 30, 32 * (w.hp / 50), 5);
    ctx.fillStyle = '#ffb3b3'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('🐺 WOLF', w.x, w.y - 36);
  }
  drawOverlay(game) {
    const ctx = this.ctx;
    if (game.buildMode) {
      const cam = this.cam(game);
      const mx = game.input.mouse.x + cam.x, my = game.input.mouse.y + cam.y;
      const kind = game.buildMode;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.arc(mx, my, kind === 'shelter' ? 40 : 22, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`Placing ${kind.toUpperCase()} — click to build, right-click / Esc to cancel`, VIEW.w / 2, VIEW.h - 52);
    }
    if (game.messageT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, game.messageT);
      ctx.fillStyle = 'rgba(8,16,10,0.85)';
      roundRect(ctx, VIEW.w / 2 - 260, 56, 520, 30, 8); ctx.fill();
      ctx.strokeStyle = COLORS.hudBorder; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffe9a8'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(game.message, VIEW.w / 2, 76);
      ctx.restore();
    }
  }
  drawHUD(game) {
    const ctx = this.ctx;
    const p = game.player;
    ctx.save();
    // Top bar.
    ctx.fillStyle = COLORS.hudBg;
    roundRect(ctx, 0, 0, VIEW.w, 54, 0); ctx.fill();
    ctx.strokeStyle = COLORS.hudBorder; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 54.5); ctx.lineTo(VIEW.w, 54.5); ctx.stroke();
    // Title + day dial.
    ctx.fillStyle = '#f2c14e'; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText('🔥 EMBERFALL', 12, 24);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText(`DAY ${game.day} / 3`, 12, 44);
    // Sun/moon dial.
    const cx = 210, cy = 27, frac = game.timeInCycle / CYCLE;
    ctx.strokeStyle = '#8a94a6'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 15, 0, Math.PI * 2); ctx.stroke();
    const ang = -Math.PI / 2 + frac * Math.PI * 2;
    const isNight = game.isNight;
    ctx.fillStyle = isNight ? '#cdd7ff' : '#ffd34d';
    ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * 15, cy + Math.sin(ang) * 15, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = isNight ? '#8fa3ff' : '#ffb347'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(isNight ? '🌙 NIGHT — wolves hunt!' : '☀️ DAY — gather & build', cx + 24, 31);
    // Health bar.
    this.bar(ctx, 430, 12, 150, 14, p.hp / 100, '#e5484d', '❤️ HEALTH');
    // Hunger bar.
    this.bar(ctx, 430, 32, 150, 14, p.hunger / 100, '#e08b2d', '🍖 HUNGER');
    // Inventory (one line; a second line here collided with the build bar).
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`🪵 ${p.inv.wood}   🪨 ${p.inv.stone}   🫐 ${p.inv.berry}`, 600, 24);
    ctx.fillStyle = '#c9d6c9'; ctx.font = '12px sans-serif';
    ctx.fillText('press Q: eat a berry', 600, 43);
    // Build bar.
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'right';
    const cf = COSTS.campfire, sh = COSTS.shelter, fe = COSTS.fence;
    ctx.fillText(`[1] 🔥 Campfire ${cf.wood}🪵+${cf.stone}🪨`, VIEW.w - 12, 20);
    ctx.fillText(`[2] ⛺ Shelter ${sh.wood}🪵    [3] 🪵 Fence ${fe.wood}🪵`, VIEW.w - 12, 40);
    // Bottom hint.
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('WASD move · E / Click gather · SPACE axe · Q eat berry · 1/2/3 build · ENTER restart · M mute', VIEW.w / 2, VIEW.h - 10);
    // Low-health vignette.
    if (p.hp < 30 && p.alive) {
      const a = 0.25 + 0.12 * Math.sin(game.time * 6);
      ctx.fillStyle = `rgba(180, 20, 20, ${a})`;
      ctx.fillRect(0, 0, VIEW.w, 10); ctx.fillRect(0, VIEW.h - 10, VIEW.w, 10);
      ctx.fillRect(0, 0, 10, VIEW.h); ctx.fillRect(VIEW.w - 10, 0, 10, VIEW.h);
    }
    ctx.restore();
  }
  bar(ctx, x, y, w, h, frac, color, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; roundRect(ctx, x, y, w, h, 4); ctx.fill();
    ctx.fillStyle = color; roundRect(ctx, x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 3 + 0); // label sits above bar via caller offset; keep simple
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'right';
    ctx.fillText(`${Math.ceil(frac * 100)}`, x + w + 2, y + h - 3);
  }
  drawDemoBanner(game) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = 'rgba(8,16,10,0.8)';
    roundRect(ctx, VIEW.w / 2 - 150, VIEW.h - 46, 300, 26, 8); ctx.fill();
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▶ DEMO — the survivor plays itself (press any key)', VIEW.w / 2, VIEW.h - 28);
    ctx.restore();
  }
  drawTitle(game) {
    const ctx = this.ctx;
    // Sky gradient: dawn over the wilds.
    const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
    g.addColorStop(0, '#1c2f4a'); g.addColorStop(0.45, '#7a4a3a'); g.addColorStop(0.7, '#c97b3d'); g.addColorStop(1, '#2f5a2e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Sun + hills + trees silhouette.
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(845, 100, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#24401f';
    ctx.beginPath(); ctx.moveTo(0, 420); ctx.quadraticCurveTo(240, 300, 480, 400); ctx.quadraticCurveTo(720, 480, 960, 380); ctx.lineTo(960, 540); ctx.lineTo(0, 540); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a3018';
    for (let i = 0; i < 14; i++) {
      const x = 40 + i * 68, h = 60 + ((i * 37) % 50);
      ctx.beginPath(); ctx.moveTo(x, 470); ctx.lineTo(x + 22, 470 - h); ctx.lineTo(x + 44, 470); ctx.closePath(); ctx.fill();
    }
    // Campfire glow on the title.
    const fg = ctx.createRadialGradient(480, 470, 5, 480, 470, 130);
    fg.addColorStop(0, 'rgba(255,150,40,0.85)'); fg.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(480, 470, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7b24';
    ctx.beginPath(); ctx.moveTo(480, 430); ctx.quadraticCurveTo(494, 452, 480, 468); ctx.quadraticCurveTo(466, 452, 480, 430); ctx.fill();
    // Title.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 64px Georgia, serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 6;
    ctx.strokeText('EMBERFALL', VIEW.w / 2, 130);
    ctx.fillText('EMBERFALL', VIEW.w / 2, 130);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif';
    ctx.fillText('— Survive the Wilds —', VIEW.w / 2, 168);
    ctx.fillStyle = '#ffe9a8'; ctx.font = '15px sans-serif';
    ctx.fillText('Gather by day. Build a campfire and shelter. Survive 3 nights of wolves.', VIEW.w / 2, 200);
    ctx.fillText('If your health or hunger reaches zero, the wilds win.', VIEW.w / 2, 222);
    // Controls card.
    ctx.fillStyle = 'rgba(8,16,10,0.82)';
    roundRect(ctx, VIEW.w / 2 - 250, 248, 500, 132, 10); ctx.fill();
    ctx.strokeStyle = COLORS.hudBorder; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '13px sans-serif';
    CONTROLS_TEXT.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 272 + i * 20));
    if (Math.floor(game.time * 1.6) % 2 === 0) {
      ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 20px sans-serif';
      ctx.fillText('▶ PRESS ENTER TO SURVIVE ◀', VIEW.w / 2, 428);
    }
    ctx.fillStyle = '#c9d6c9'; ctx.font = '12px sans-serif';
    ctx.fillText('D — watch a demo   ·   M — mute   ·   A complete survival game: day & night, health & hunger, gather & build, wolves', VIEW.w / 2, 470);
    ctx.fillText('Survive until dawn of Day 4 to win. Best with a campfire + shelter built before nightfall.', VIEW.w / 2, 492);
  }
  drawEndScreen(game) {
    const ctx = this.ctx;
    const win = game.phase === 'win';
    ctx.fillStyle = 'rgba(4, 8, 5, 0.72)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    ctx.textAlign = 'center';
    ctx.fillStyle = win ? '#ffd34d' : '#ff6b6b';
    ctx.font = 'bold 56px Georgia, serif';
    ctx.fillText(win ? '🏆 YOU SURVIVED!' : '💀 THE WILDS WIN', VIEW.w / 2, 150);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 20px sans-serif';
    if (win) {
      const stars = game.stars();
      ctx.fillText(`You lived through 3 nights. The fire stayed lit. ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`, VIEW.w / 2, 196);
      ctx.font = '16px sans-serif'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`Days survived: 3  ·  Wolves slain: ${game.wolvesSlain}  ·  Campfire: ${game.world.hasStructure('campfire') ? 'yes' : 'no'}  ·  Shelter: ${game.world.hasStructure('shelter') ? 'yes' : 'no'}`, VIEW.w / 2, 228);
    } else {
      ctx.fillText(game.deathCause || 'Your journey ends here.', VIEW.w / 2, 196);
      ctx.font = '16px sans-serif'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText(`You reached Day ${game.day} · Wolves slain: ${game.wolvesSlain} · Wood ${game.player.inv.wood} · Stone ${game.player.inv.stone}`, VIEW.w / 2, 228);
    }
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 18px sans-serif';
    if (Math.floor(game.time * 1.6) % 2 === 0) ctx.fillText('PRESS ENTER TO PLAY AGAIN', VIEW.w / 2, 300);
    ctx.fillStyle = '#c9d6c9'; ctx.font = '13px sans-serif';
    ctx.fillText('EMBERFALL — Survive the Wilds · a make.fun bounty entry', VIEW.w / 2, 340);
  }
}
