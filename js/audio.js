export class Sound {
  constructor() {
    this.volume = 0.35;
  }
  tone(freq = 300, duration = 0.12, type = "sawtooth", end = 60) {
    if (!this.volume) return;
    try {
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume();
      const o = this.ctx.createOscillator(),
        g = this.ctx.createGain(),
        t = this.ctx.currentTime;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
      g.gain.setValueAtTime(this.volume * 0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + duration);
      o.connect(g).connect(this.ctx.destination);
      o.start();
      o.stop(t + duration);
    } catch {}
  }
  fire(cfg, skin) {
    this.tone(
      160 + cfg.id * 33 + (skin ? skin.seed % 60 : 0),
      cfg.type === "melee" ? 0.2 : 0.11,
      cfg.type === "utility" ? "sine" : "sawtooth",
      35 + cfg.id * 3,
    );
  }
  reload() {
    this.tone(850, 0.07, "square", 250);
  }
  hit(kill) {
    this.tone(kill ? 1200 : 600, kill ? 0.25 : 0.08, "sine", kill ? 1800 : 900);
  }
}
