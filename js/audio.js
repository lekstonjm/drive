// Audio 100% synthétisé : moteur + radio synthwave générative.
const BPM = 92;
// Progression rêveuse : Fmaj7 - Em7 - Dm7 - Cmaj7 (notes MIDI)
const CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const STATIONS = [
  { freq: 'FM 86.4', name: 'VAPOR FM' },
  { freq: 'FM 91.9', name: 'NEON WAVE' },
  { freq: 'FM 104.2', name: 'SUNSET 86' },
];

export class Audio {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);

    // ---- moteur
    this.engGain = ctx.createGain();
    this.engGain.gain.value = 0;
    this.engFilter = ctx.createBiquadFilter();
    this.engFilter.type = 'lowpass';
    this.engFilter.frequency.value = 600;
    this.eo1 = ctx.createOscillator(); this.eo1.type = 'sawtooth';
    this.eo2 = ctx.createOscillator(); this.eo2.type = 'square';
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    this.eo1.connect(this.engFilter);
    this.eo2.connect(g2); g2.connect(this.engFilter);
    this.engFilter.connect(this.engGain);
    this.engGain.connect(this.master);
    this.eo1.start(); this.eo2.start();

    // ---- bruit (vent / hors-piste / choc)
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 800; this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
    src.start();

    // ---- musique
    this.music = ctx.createGain();
    this.music.gain.value = this.musicOn ? 0.55 : 0;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.music.connect(this.analyser);
    this.music.connect(this.master);
    this.spec = new Uint8Array(this.analyser.frequencyBinCount);
    // écho
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = (60 / BPM) * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    this.delay.connect(dl); dl.connect(fb); fb.connect(this.delay);
    dl.connect(this.music);

    this.step = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this._schedule(), 25);
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.music) this.music.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.2);
  }

  suspend() { if (this.ctx) this.ctx.suspend(); }
  resume() { if (this.ctx) this.ctx.resume(); }

  _schedule() {
    const ctx = this.ctx;
    const sixteenth = 60 / BPM / 4;
    while (this.nextTime < ctx.currentTime + 0.15) {
      this._playStep(this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth;
      this.step++;
    }
  }

  _env(node, t, a, d, peak) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _osc(type, freq, t, a, d, peak, dest, filterFreq) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = ctx.createGain();
    this._env(g, t, a, d, peak);
    if (filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.frequency.value = filterFreq;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(dest);
    o.start(t); o.stop(t + a + d + 0.05);
  }

  _noiseHit(t, d, peak, type, freq) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    this._env(g, t, 0.002, d, peak);
    s.connect(f); f.connect(g); g.connect(this.music);
    s.start(t, Math.random()); s.stop(t + d + 0.05);
  }

  _playStep(step, t, dur) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = CHORDS[bar];
    const M = this.music;
    // kick
    if (s % 4 === 0) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      this._env(g, t, 0.003, 0.22, 0.9);
      o.connect(g); g.connect(M); o.start(t); o.stop(t + 0.3);
    }
    // snare (réverb façon années 80 = queue longue)
    if (s === 4 || s === 12) {
      this._noiseHit(t, 0.35, 0.35, 'bandpass', 1800);
      this._osc('triangle', 190, t, 0.002, 0.08, 0.25, M);
    }
    // charleston
    if (s % 2 === 0) this._noiseHit(t, 0.04, s % 4 === 2 ? 0.12 : 0.06, 'highpass', 7000);
    // basse en croches octaviées
    if (s % 2 === 0) {
      const root = chord[0] - 24 + (s % 4 === 2 ? 12 : 0);
      this._osc('sawtooth', midi(root), t, 0.005, dur * 1.6, 0.22, M, 700);
    }
    // arpège avec écho
    if (step >= 32) {
      const seq = [0, 1, 2, 3, 2, 1, 0, 2];
      const n = chord[seq[s % 8]] + 12;
      const g = this.ctx.createGain(); g.gain.value = 1;
      g.connect(M); g.connect(this.delay);
      this._osc('square', midi(n), t, 0.005, dur * 0.9, 0.06, g, 2600);
    }
    // nappe
    if (s === 0) {
      for (const n of chord) {
        for (const det of [-6, 6]) {
          const o = this.ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = midi(n);
          o.detune.value = det;
          const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1100;
          const g = this.ctx.createGain();
          const len = dur * 16;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.linearRampToValueAtTime(0.025, t + 0.4);
          g.gain.linearRampToValueAtTime(0.02, t + len - 0.2);
          g.gain.linearRampToValueAtTime(0.0001, t + len + 0.1);
          o.connect(f); f.connect(g); g.connect(M);
          o.start(t); o.stop(t + len + 0.2);
        }
      }
    }
  }

  // appelé à chaque image
  update(speedPct, rpm, throttle, offroad) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const f = 34 + rpm * 16;
    this.eo1.frequency.setTargetAtTime(f, t, 0.05);
    this.eo2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.engFilter.frequency.setTargetAtTime(300 + throttle * 900 + rpm * 120, t, 0.08);
    this.engGain.gain.setTargetAtTime(0.05 + throttle * 0.07 + speedPct * 0.03, t, 0.1);
    this.windGain.gain.setTargetAtTime(speedPct * 0.05 + (offroad ? 0.18 * speedPct + 0.04 : 0), t, 0.1);
    this.windFilter.frequency.setTargetAtTime(offroad ? 220 : 600 + speedPct * 900, t, 0.1);
  }

  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = this.ctx.createGain();
    this._env(g, t, 0.005, 0.4, 0.8);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t); s.stop(t + 0.5);
  }

  spectrum(n) {
    if (!this.analyser) return null;
    this.analyser.getByteFrequencyData(this.spec);
    const out = [];
    for (let i = 0; i < n; i++) out.push(this.spec[Math.min(this.spec.length - 1, 1 + i * 2)] / 255);
    return out;
  }
}
