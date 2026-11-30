// Synthesised WebAudio sounds only — no audio files. Every effect is an
// oscillator/noise burst built at call time; unlock happens on first gesture.
export class SoundBank {
  constructor() {
    this.ctx = null; this.muted = false; this.master = null;
  }
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.22;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch { /* audio is optional */ }
  }
  tone(freq, dur, type = 'sine', vol = 0.5, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g); g.connect(this.master);
      o.start(t0); o.stop(t0 + dur + 0.02);
    } catch { /* ignore */ }
  }
  noise(dur, vol = 0.4, lowpass = 1200, delay = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource(); src.buffer = buf;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass;
      const g = this.ctx.createGain(); g.gain.value = vol;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t0);
    } catch { /* ignore */ }
  }
  chop() { this.noise(0.09, 0.5, 900); this.tone(180, 0.08, 'triangle', 0.35, 90); }
  pickup() { this.tone(660, 0.09, 'sine', 0.4, 990); }
  swing() { this.noise(0.12, 0.3, 2400); }
  hit() { this.noise(0.1, 0.55, 700); this.tone(140, 0.12, 'square', 0.3, 60); }
  hurt() { this.tone(220, 0.25, 'sawtooth', 0.4, 70); }
  wolfDie() { this.tone(320, 0.35, 'sawtooth', 0.35, 60); }
  build() { this.tone(392, 0.1, 'triangle', 0.4); this.tone(523, 0.12, 'triangle', 0.4, null, 0.09); this.tone(659, 0.16, 'triangle', 0.4, null, 0.18); }
  eat() { this.tone(520, 0.08, 'sine', 0.4, 780); this.tone(780, 0.1, 'sine', 0.35, 1040, 0.08); }
  denied() { this.tone(160, 0.15, 'square', 0.3, 110); }
  wolfHowl() { this.tone(520, 0.7, 'sine', 0.22, 780); this.tone(780, 0.5, 'sine', 0.15, 520, 0.4); }
  dawn() { this.tone(523, 0.18, 'triangle', 0.35); this.tone(659, 0.18, 'triangle', 0.35, null, 0.14); this.tone(784, 0.3, 'triangle', 0.35, null, 0.28); }
  win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.4, null, i * 0.16)); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.35, null, i * 0.2)); }
  click() { this.tone(880, 0.05, 'sine', 0.3); }
}
