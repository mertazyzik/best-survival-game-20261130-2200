// Particles + floating text: chips, embers, sparks, smoke, and damage numbers.
// Local helper (Math.random is fine: particles are cosmetic only).
const rr = (a, b) => a + Math.random() * (b - a);

export class Particles {
  constructor() { this.list = []; this.texts = []; }
  chips(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      this.list.push({
        kind: 'chip', x, y, vx: rr( -70, 70), vy: rr( -110, -20),
        life: 0.5, max: 0.5, size: rr( 2, 5), color,
      });
    }
  }
  embers(x, y, n = 1) {
    for (let i = 0; i < n; i++) {
      this.list.push({
        kind: 'ember', x: x + rr( -14, 14), y, vx: rr( -8, 8),
        vy: rr( -46, -18), life: rr( 0.5, 1.1), max: 1.1,
        size: rr( 1.5, 3.5), color: '#ffb347',
      });
    }
  }
  burst(x, y, color, n = 18) {
    for (let i = 0; i < n; i++) {
      const a = rr( 0, Math.PI * 2), sp = rr( 40, 170);
      this.list.push({
        kind: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rr( 0.3, 0.7), max: 0.7, size: rr( 2, 4), color,
      });
    }
  }
  floatText(x, y, text, color) { this.texts.push({ x, y, text, color, life: 1.1 }); }
  update(dt) {
    for (const p of this.list) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'chip') p.vy += 260 * dt;
      if (p.kind === 'ember') p.vx += Math.sin(p.life * 9) * 6 * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
    for (const t of this.texts) { t.life -= dt; t.y -= 26 * dt; }
    this.texts = this.texts.filter((t) => t.life > 0);
  }
}
