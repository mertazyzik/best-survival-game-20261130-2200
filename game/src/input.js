// Keyboard + mouse input: held keys, just-pressed edges, mouse position in
// canvas space, and a virtual input source the demo AI and playtest use.
export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.pressed = new Set(); // consumed once per frame by justPressed()
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.virtual = { keys: new Set(), mouse: null };
    this.onKey = null; // callback(code) for phase-level keys (Enter, M, D...)
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.held.add(e.code); this.pressed.add(e.code); if (this.onKey) this.onKey(e.code); }
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.down = true; this.mouse.clicked = true; }
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
    window.addEventListener('blur', () => { this.held.clear(); this.mouse.down = false; });
  }
  down(code) { return this.held.has(code) || this.virtual.keys.has(code); }
  justPressed(code) { return this.pressed.has(code); }
  endFrame() { this.pressed.clear(); this.mouse.clicked = false; }
  setVirtual(keys, mouse) { this.virtual.keys = new Set(keys); this.virtual.mouse = mouse; }
  clearVirtual() { this.virtual.keys.clear(); this.virtual.mouse = null; }
  // Movement vector from WASD/arrows (normalised).
  moveVector() {
    let x = 0, y = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    if (this.down('KeyW') || this.down('ArrowUp')) y -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }
}
