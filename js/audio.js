// Audio 100% synthétisé : moteur + autoradio avec trois stations générées en temps réel.
//  - NEON FM 86.4     : synthwave entraînante
//  - DOWNTEMPO 99.1   : downtempo planant, synthés étouffés, bande qui pleure,
//                       réverbération immense et craquements de vinyle
//  - VAPOR MALL 101.7 : vraie vaporwave, sample de muzak 80s ralenti et découpé (vapormall.js)
import { renderMallLoop, mallPart, BEAT as MALL_BEAT, SLOW_RATE } from './vapormall.js';

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const STATIONS = [
  { freq: 'FM 86.4', name: 'NEON FM', prog: 'synth' },
  { freq: 'FM 99.1', name: 'DOWNTEMPO', prog: 'chill' },
  { freq: 'FM 101.7', name: 'VAPOR MALL', prog: 'mall' },
];
const MALL_LP = 3200;

// ---------------------------------------------------------------- Synthwave
const SYNTH_BPM = 92;
// Fmaj7 - Em7 - Dm7 - Cmaj7
const SYNTH_CHORDS = [
  [53, 57, 60, 64],
  [52, 55, 59, 62],
  [50, 53, 57, 60],
  [48, 52, 55, 59],
];

// ---------------------------------------------------------------- Vaporwave
const VAPOR_BPM = 63;
// Ebmaj9 - Cm9 - Abmaj9 - Bb13sus : accords "galerie marchande 1987"
const VAPOR_CHORDS = [
  [51, 55, 58, 62, 65],
  [48, 51, 55, 58, 62],
  [44, 48, 51, 55, 58],
  [46, 51, 53, 56, 60],
];
// mélodie de "saxo" fantôme sur 4 mesures : [mesure, pas, note, durée en pas]
const VAPOR_MELODY = [
  [0, 2, 70, 3], [0, 6, 72, 2], [0, 8, 75, 8],
  [1, 0, 74, 4], [1, 4, 70, 4], [1, 10, 67, 6],
  [2, 0, 68, 6], [2, 8, 72, 3], [2, 11, 70, 5],
  [3, 0, 70, 10], [3, 12, 65, 4],
];
const TAPE_DETUNE = -45; // tout est un peu "ralenti"

export class Audio {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.station = 0;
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

    // ---- bus musique (radio on/off) + analyseur pour l'égaliseur
    this.music = ctx.createGain();
    this.music.gain.value = this.musicOn ? 0.6 : 0;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 64;
    this.music.connect(this.analyser);
    this.music.connect(this.master);
    this.spec = new Uint8Array(this.analyser.frequencyBinCount);

    this._buildSynthStation();
    this._buildVaporStation();
    this._buildMallStation();

    this.prog = STATIONS[this.station].prog;
    this.synthBus.gain.value = this.prog === 'synth' ? 1 : 0;
    this.vaporBus.gain.value = this.prog === 'chill' ? 1 : 0;
    this.mallBus.gain.value = this.prog === 'mall' ? 1 : 0;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.1;
    this._enter(this.prog, this.nextTime);
    this.timer = setInterval(() => this._schedule(), 25);
  }

  _buildSynthStation() {
    const ctx = this.ctx;
    this.synthBus = ctx.createGain();
    this.synthBus.connect(this.music);
    this.delay = ctx.createDelay(1);
    this.delay.delayTime.value = (60 / SYNTH_BPM) * 0.75;
    const fb = ctx.createGain(); fb.gain.value = 0.35;
    const dl = ctx.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    this.delay.connect(dl); dl.connect(fb); fb.connect(this.delay);
    dl.connect(this.synthBus);
  }

  _buildVaporStation() {
    const ctx = this.ctx;
    this.vaporBus = ctx.createGain();
    this.vaporBus.connect(this.music);

    // réverbération géante (réponse impulsionnelle générée : 7 s, sombre)
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this._makeImpulse(7, 2.4);
    this.verbSend = ctx.createGain(); this.verbSend.gain.value = 1;
    const verbWet = ctx.createGain(); verbWet.gain.value = 1.4;
    const preDelay = ctx.createDelay(0.2); preDelay.delayTime.value = 0.06;
    this.verbSend.connect(preDelay); preDelay.connect(this.reverb);
    this.reverb.connect(verbWet); verbWet.connect(this.music); // partagée entre stations

    // synthés étouffés : tout passe dans un passe-bas bas perché
    this.vaporIn = ctx.createGain();
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass'; this.muffle.frequency.value = 950; this.muffle.Q.value = 0.9;
    const dry = ctx.createGain(); dry.gain.value = 0.55;
    const send = ctx.createGain(); send.gain.value = 0.9;
    this.vaporIn.connect(this.muffle);
    this.muffle.connect(dry); dry.connect(this.vaporBus);
    this.muffle.connect(send); send.connect(this.verbSend);

    // batterie lointaine, noyée dans la réverb
    this.drumsIn = ctx.createGain();
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 1800;
    const dDry = ctx.createGain(); dDry.gain.value = 0.5;
    const dSend = ctx.createGain(); dSend.gain.value = 1.1;
    this.drumsIn.connect(dlp);
    dlp.connect(dDry); dDry.connect(this.vaporBus);
    dlp.connect(dSend); dSend.connect(this.verbSend);

    // bande magnétique : pleurage (wow), scintillement (flutter), décalage global
    this.detuneSum = ctx.createGain();
    const wow = ctx.createOscillator(); wow.frequency.value = 0.21;
    const wowG = ctx.createGain(); wowG.gain.value = 22;
    const wow2 = ctx.createOscillator(); wow2.frequency.value = 0.067;
    const wow2G = ctx.createGain(); wow2G.gain.value = 14;
    const flut = ctx.createOscillator(); flut.frequency.value = 6.3;
    const flutG = ctx.createGain(); flutG.gain.value = 3;
    wow.connect(wowG); wowG.connect(this.detuneSum);
    wow2.connect(wow2G); wow2G.connect(this.detuneSum);
    flut.connect(flutG); flutG.connect(this.detuneSum);
    this.tapeOffset = ctx.createConstantSource ? ctx.createConstantSource() : null;
    if (this.tapeOffset) {
      this.tapeOffset.offset.value = TAPE_DETUNE;
      this.tapeOffset.connect(this.detuneSum);
      this.tapeOffset.start();
    }
    wow.start(); wow2.start(); flut.start();

    // craquements de vinyle
    const cl = ctx.sampleRate * 4;
    const cb = ctx.createBuffer(1, cl, ctx.sampleRate);
    const c = cb.getChannelData(0);
    for (let i = 0; i < cl; i++) {
      c[i] = (Math.random() * 2 - 1) * 0.012;
      if (Math.random() < 0.0006) {
        const amp = (Math.random() * 0.6 + 0.2) * (Math.random() < 0.5 ? -1 : 1);
        for (let k = 0; k < 8 && i + k < cl; k++) c[i + k] += amp * Math.pow(0.5, k);
      }
    }
    const crackle = ctx.createBufferSource();
    crackle.buffer = cb; crackle.loop = true;
    const chp = ctx.createBiquadFilter(); chp.type = 'highpass'; chp.frequency.value = 900;
    const cg = ctx.createGain(); cg.gain.value = 0.5;
    crackle.connect(chp); chp.connect(cg); cg.connect(this.vaporBus);
    crackle.start();
  }

  _buildMallStation() {
    const ctx = this.ctx;
    // porte de la station
    this.mallBus = ctx.createGain();
    // compresseur de bus : le côté "écrasé" des productions du genre
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.15; comp.knee.value = 6;
    const makeup = ctx.createGain(); makeup.gain.value = 1.5;
    this.mallBus.connect(comp); comp.connect(makeup); makeup.connect(this.music);
    // piste musique : compression qui pompe -> filtre -> bus (+ un peu de réverb)
    this.mallPump = ctx.createGain();
    this.mallLP = ctx.createBiquadFilter();
    this.mallLP.type = 'lowpass'; this.mallLP.frequency.value = MALL_LP; this.mallLP.Q.value = 0.7;
    this.mallPump.connect(this.mallLP);
    this.mallLP.connect(this.mallBus);
    const sm = ctx.createGain(); sm.gain.value = 0.3;
    this.mallLP.connect(sm); sm.connect(this.verbSend);
    // piste batterie
    this.mallDrums = ctx.createGain(); this.mallDrums.gain.value = 1.15;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 11000;
    this.mallDrums.connect(dlp); dlp.connect(this.mallBus);
    const sd = ctx.createGain(); sd.gain.value = 0.08;
    dlp.connect(sd); sd.connect(this.verbSend);
    // vitesse de lecture du "sample" : pleurage + démarrage/arrêt de cassette
    this.rateSum = ctx.createGain();
    const wow = ctx.createOscillator(); wow.frequency.value = 0.27;
    const wg = ctx.createGain(); wg.gain.value = 0.004;
    const fl = ctx.createOscillator(); fl.frequency.value = 5.7;
    const fg = ctx.createGain(); fg.gain.value = 0.001;
    wow.connect(wg); wg.connect(this.rateSum);
    fl.connect(fg); fg.connect(this.rateSum);
    wow.start(); fl.start();
    this.mallTape = ctx.createConstantSource ? ctx.createConstantSource() : null;
    if (this.mallTape) { this.mallTape.offset.value = 0; this.mallTape.connect(this.rateSum); this.mallTape.start(); }
    this.mallBuffer = null;
    this.mallPart = 0;
    this.mallQueue = [];
    renderMallLoop().then((b) => { this.mallBuffer = b; }).catch(() => {});
  }

  _mallSource(buffer, dest, start, beats, t, dur) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = SLOW_RATE;
    this.rateSum.connect(src.playbackRate);
    src.onended = () => { try { this.rateSum.disconnect(src.playbackRate); } catch (e) { /* déjà fait */ } };
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.005);
    g.gain.setValueAtTime(1, t + dur - 0.008);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(g); g.connect(dest);
    src.start(t, start * MALL_BEAT + 0.02, beats * MALL_BEAT + 0.05);
    src.stop(t + dur + 0.05);
  }

  _playMallSeg([start, beats, opt = {}], t) {
    const dur = (beats * MALL_BEAT) / SLOW_RATE;
    const beatDur = MALL_BEAT / SLOW_RATE;
    const drums = opt.drums !== false;
    this._mallSource(this.mallBuffer.music, this.mallPump, start, beats, t, dur);
    if (drums) this._mallSource(this.mallBuffer.drums, this.mallDrums, start, beats, t, dur);
    // compression "sidechain" : la musique se creuse à chaque coup de grosse caisse
    const p = this.mallPump.gain;
    p.cancelScheduledValues(t);
    if (drums) {
      const first = Math.ceil(start - 1e-6);
      for (let b = first; b < start + beats - 1e-6; b++) {
        const tb = t + (b - start) * beatDur;
        p.setValueAtTime(0.25, tb);
        p.setTargetAtTime(1, tb + 0.015, 0.085);
      }
    } else {
      p.setTargetAtTime(1, t, 0.05);
    }
    // passages étouffés "comme dans la pièce d'à côté"
    this.mallLP.frequency.setTargetAtTime(opt.lp || MALL_LP, t, 0.15);
    return dur;
  }

  // effets d'entrée sur une station (démarrage de cassette)
  _enter(prog, t) {
    if (prog === 'chill') this._tapeStart(t);
    if (prog === 'mall') {
      this.mallQueue = [];
      this.mallPart = 0;
      if (this.mallTape) {
        const p = this.mallTape.offset;
        p.cancelScheduledValues(0);
        p.setValueAtTime(-0.55, t - 0.05);
        p.linearRampToValueAtTime(0, t + 1.3);
      }
    }
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // bruit filtré de plus en plus sombre au fil de la queue
        const k = 0.5 - 0.42 * t;
        lp += ((Math.random() * 2 - 1) - lp) * k;
        d[i] = lp * Math.pow(1 - t, decay);
      }
    }
    return buf;
  }

  // ---------------------------------------------------------------- contrôle
  setMusic(on) {
    this.musicOn = on;
    if (this.music) this.music.gain.setTargetAtTime(on ? 0.6 : 0, this.ctx.currentTime, 0.2);
  }

  setStation(i) {
    i = ((i % STATIONS.length) + STATIONS.length) % STATIONS.length;
    const prev = STATIONS[this.station].prog;
    this.station = i;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const prog = STATIONS[i].prog;
    // grésillement de recherche de station
    if (this.musicOn) this._static(t);
    // arrêt de cassette : la station qu'on quitte ralentit jusqu'à s'arrêter
    if (prev === 'chill' && prog !== 'chill' && this.tapeOffset) {
      const p = this.tapeOffset.offset;
      p.cancelScheduledValues(t);
      p.setValueAtTime(TAPE_DETUNE, t);
      p.linearRampToValueAtTime(-2400, t + 0.9);
    }
    if (prev === 'mall' && prog !== 'mall' && this.mallTape) {
      const p = this.mallTape.offset;
      p.cancelScheduledValues(t);
      p.setValueAtTime(0, t);
      p.linearRampToValueAtTime(-SLOW_RATE + 0.04, t + 0.9);
    }
    const buses = { synth: this.synthBus, chill: this.vaporBus, mall: this.mallBus };
    for (const [k, bus] of Object.entries(buses)) {
      bus.gain.cancelScheduledValues(t);
      const on = k === prog;
      const delay = on ? 0.3 : k === prev && k !== 'synth' ? 0.5 : 0;
      bus.gain.setTargetAtTime(on ? 1 : 0, t + delay, on ? 0.15 : 0.25);
    }
    this.prog = prog;
    this.step = 0;
    this.nextTime = t + 0.6;
    this._enter(prog, this.nextTime);
  }

  _tapeStart(t) {
    // démarrage de cassette : la hauteur monte jusqu'à la vitesse "ralentie"
    if (!this.tapeOffset) return;
    const p = this.tapeOffset.offset;
    p.cancelScheduledValues(0);
    p.setValueAtTime(-1500, t - 0.1);
    p.linearRampToValueAtTime(TAPE_DETUNE, t + 1.4);
  }

  _static(t) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500; f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
    g.gain.setValueAtTime(0.2, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    s.connect(f); f.connect(g); g.connect(this.music);
    s.start(t, Math.random()); s.stop(t + 0.7);
  }

  suspend() { if (this.ctx) this.ctx.suspend(); }
  resume() { if (this.ctx) this.ctx.resume(); }

  _schedule() {
    const ctx = this.ctx;
    const bpm = this.prog === 'chill' ? VAPOR_BPM : SYNTH_BPM;
    const sixteenth = 60 / bpm / 4;
    if (this.nextTime < ctx.currentTime - 0.5) this.nextTime = ctx.currentTime + 0.05; // après une pause
    if (this.prog === 'mall') {
      while (this.nextTime < ctx.currentTime + 0.25) {
        if (!this.mallBuffer) { this.nextTime = ctx.currentTime + 0.1; return; } // sample pas encore prêt
        if (!this.mallQueue.length) this.mallQueue = mallPart(this.mallPart++).slice();
        this.nextTime += this._playMallSeg(this.mallQueue.shift(), this.nextTime);
      }
      return;
    }
    while (this.nextTime < ctx.currentTime + 0.2) {
      if (this.prog === 'chill') this._vaporStep(this.step, this.nextTime, sixteenth);
      else this._synthStep(this.step, this.nextTime, sixteenth);
      this.nextTime += sixteenth;
      this.step++;
    }
  }

  // ---------------------------------------------------------------- briques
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

  _noiseHit(t, d, peak, type, freq, dest) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain();
    this._env(g, t, 0.002, d, peak);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random()); s.stop(t + d + 0.05);
  }

  // Oscillateur "sur bande" : suit le pleurage global
  _tapeOsc(type, freq, t, stop) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    this.detuneSum.connect(o.detune);
    o.onended = () => { try { this.detuneSum.disconnect(o.detune); } catch (e) { /* déjà fait */ } };
    o.start(t);
    o.stop(stop);
    return o;
  }

  // ---------------------------------------------------------------- station synthwave
  _synthStep(step, t, dur) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const chord = SYNTH_CHORDS[bar];
    const M = this.synthBus;
    if (s % 4 === 0) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      this._env(g, t, 0.003, 0.22, 0.9);
      o.connect(g); g.connect(M); o.start(t); o.stop(t + 0.3);
    }
    if (s === 4 || s === 12) {
      this._noiseHit(t, 0.35, 0.35, 'bandpass', 1800, M);
      this._osc('triangle', 190, t, 0.002, 0.08, 0.25, M);
    }
    if (s % 2 === 0) this._noiseHit(t, 0.04, s % 4 === 2 ? 0.12 : 0.06, 'highpass', 7000, M);
    if (s % 2 === 0) {
      const root = chord[0] - 24 + (s % 4 === 2 ? 12 : 0);
      this._osc('sawtooth', midi(root), t, 0.005, dur * 1.6, 0.22, M, 700);
    }
    if (step >= 32) {
      const seq = [0, 1, 2, 3, 2, 1, 0, 2];
      const n = chord[seq[s % 8]] + 12;
      const g = this.ctx.createGain(); g.gain.value = 1;
      g.connect(M); g.connect(this.delay);
      this._osc('square', midi(n), t, 0.005, dur * 0.9, 0.06, g, 2600);
    }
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

  // ---------------------------------------------------------------- station vaporwave
  // piano électrique façon "Rhodes" lointain
  _epiano(n, t, peak, len) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    // trémolo
    const trem = ctx.createOscillator(); trem.frequency.value = 3.2;
    const tg = ctx.createGain(); tg.gain.value = peak * 0.25;
    trem.connect(tg); tg.connect(g.gain);
    trem.start(t); trem.stop(t + len);
    const f = midi(n);
    const o1 = this._tapeOsc('sine', f, t, t + len);
    const o2 = this._tapeOsc('triangle', f * 2, t, t + len);
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    o1.connect(g); o2.connect(g2); g2.connect(g);
    // "tine" métallique de l'attaque
    const tine = this._tapeOsc('sine', f * 7, t, t + 0.3);
    const tg2 = ctx.createGain();
    this._env(tg2, t, 0.002, 0.25, peak * 0.25);
    tine.connect(tg2); tg2.connect(this.vaporIn);
    g.connect(this.vaporIn);
  }

  _vPad(chord, t, len) {
    const ctx = this.ctx;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(300, t);
    f.frequency.linearRampToValueAtTime(900, t + len * 0.5);
    f.frequency.linearRampToValueAtTime(350, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 1.4);
    g.gain.setValueAtTime(0.03, t + len - 0.6);
    g.gain.linearRampToValueAtTime(0.0001, t + len + 1.2);
    for (const n of chord) {
      for (const det of [-9, 9]) {
        const o = this._tapeOsc('sawtooth', midi(n + 12), t, t + len + 1.3);
        o.detune.value = det;
        o.connect(f);
      }
    }
    f.connect(g); g.connect(this.vaporIn);
  }

  _vBass(n, t, len, peak = 0.32) {
    const o = this._tapeOsc('triangle', midi(n), t, t + len + 0.1);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(this.vaporIn);
  }

  // "saxo" fantôme, vibrato lent, noyé dans la réverb
  _vLead(n, t, len) {
    const ctx = this.ctx;
    const o = this._tapeOsc('sawtooth', midi(n), t, t + len + 1);
    const o2 = this._tapeOsc('triangle', midi(n), t, t + len + 1);
    const vib = ctx.createOscillator(); vib.frequency.value = 4.6;
    const vg = ctx.createGain(); vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(18, t + 0.6);
    vib.connect(vg); vg.connect(o.detune); vg.connect(o2.detune);
    vib.start(t); vib.stop(t + len + 1);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; f.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.12);
    g.gain.setValueAtTime(0.045, t + len * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.8);
    o.connect(f); o2.connect(f); f.connect(g);
    g.connect(this.vaporIn);
    const extra = ctx.createGain(); extra.gain.value = 0.6;
    g.connect(extra); extra.connect(this.verbSend);
  }

  // chœur "ooh" ralenti qui glisse vers le bas (échantillon pitché)
  _vChoir(n, t, len) {
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.09, t + 0.35);
    out.gain.exponentialRampToValueAtTime(0.0001, t + len);
    for (const [fr, q, amp] of [[380, 7, 1], [950, 9, 0.5], [2400, 10, 0.15]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q;
      const a = ctx.createGain(); a.gain.value = amp;
      for (const det of [-12, 0, 12]) {
        const o = this._tapeOsc('sawtooth', midi(n), t, t + len + 0.1);
        o.detune.setValueAtTime(det, t);
        o.detune.linearRampToValueAtTime(det - 120, t + len);
        o.connect(bp);
      }
      bp.connect(a); a.connect(out);
    }
    out.connect(this.vaporIn);
    const extra = ctx.createGain(); extra.gain.value = 1;
    out.connect(extra); extra.connect(this.verbSend);
  }

  _vKick(t) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    this._env(g, t, 0.006, 0.5, 0.75);
    o.connect(g); g.connect(this.drumsIn); o.start(t); o.stop(t + 0.6);
  }

  _vSnare(t) {
    this._noiseHit(t, 0.3, 0.3, 'bandpass', 1300, this.drumsIn);
    this._osc('triangle', 170, t, 0.002, 0.12, 0.2, this.drumsIn);
  }

  _vaporStep(step, t, dur) {
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;
    const loop = Math.floor(step / 64);
    const chord = VAPOR_CHORDS[bar];
    const barLen = dur * 16;

    // nappe + piano électrique (accord égrené)
    if (s === 0) {
      this._vPad(chord, t, barLen);
      chord.forEach((n, i) => this._epiano(n + 12, t + i * 0.035, 0.07, 3.2));
    }
    if (s === 10) chord.slice(2).forEach((n, i) => this._epiano(n + 12, t + i * 0.03, 0.045, 2.4));
    if (s === 14 && bar % 2 === 1) chord.slice(3).forEach((n, i) => this._epiano(n + 24, t + i * 0.05, 0.03, 2));

    // basse ronde
    if (s === 0) this._vBass(chord[0] - 12, t, dur * 6);
    if (s === 7) this._vBass(chord[0] - 12, t, dur * 2, 0.2);
    if (s === 11) this._vBass(chord[0] - 5, t, dur * 4, 0.22);

    // batterie lente après l'intro
    if (loop >= 1 || bar >= 2) {
      if (s === 0 || s === 10) this._vKick(t);
      if (s === 4 || s === 12) this._vSnare(t);
      if (s % 4 === 2) this._noiseHit(t, 0.06, 0.05, 'highpass', 5000, this.drumsIn);
    }

    // mélodie une boucle sur deux
    if (loop % 2 === 1) {
      for (const [b, st, n, l] of VAPOR_MELODY) if (b === bar && st === s) this._vLead(n, t, dur * l);
    }
    // chœur fantôme
    if (s === 8 && (bar === 1 || bar === 3) && loop >= 1) this._vChoir(chord[2] + 12, t, barLen * 0.9);
  }

  // ---------------------------------------------------------------- moteur / effets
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
