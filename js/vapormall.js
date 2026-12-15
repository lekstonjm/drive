// VAPOR MALL : vaporwave groovy (façon "future funk"), fabriquée comme dans le genre.
// 1) On "enregistre" une boucle de 8 mesures de city-pop / muzak 80s à 120 BPM,
//    en deux pistes (musique + batterie) et en basse définition (22 kHz) :
//    piano électrique FM, nappes en chorus large, basse ronde, bouts de voix,
//    boîte à rythmes 4 temps à réverb gatée.
// 2) La radio rejoue ce "sample" un peu ralenti (112 BPM, un demi-ton plus bas,
//    donc légèrement faux comme un vieux disque), avec compression qui pompe
//    sur chaque temps, boucles, répétitions, bégaiements et breaks sans batterie.
//
// Calé sur un morceau de référence : 112 BPM, kick à chaque temps, clap 2 et 4,
// basse tenue  E E C# A B B A A, accords maj9 / m9 avec un iv mineur emprunté.

export const SRC_BPM = 120;
export const BEAT = 60 / SRC_BPM; // durée d'un temps dans le sample (s)
export const SRC_BEATS = 32; // 8 mesures
export const SLOW_RATE = 0.935; // 120 -> 112 BPM, ≈ -1,16 demi-ton

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// Écrit un demi-ton au-dessus : une fois ralenti, ça retombe en Mi.
// [mesure, nb de mesures, basse, voicing]
const CHORDS = [
  [0, 2, 41, [57, 60, 64, 67]], // Fmaj9  -> Emaj9
  [2, 1, 38, [53, 57, 60, 64]], // Dm9    -> C#m9
  [3, 1, 34, [57, 60, 62, 65]], // Bbmaj9 -> Amaj9
  [4, 2, 36, [55, 58, 62, 65]], // C9sus  -> B9sus
  [6, 2, 34, [56, 60, 61, 65]], // Bbm9   -> Am9 (le iv mineur qui fait mal au coeur)
];

// bouts de voix "ah" sur les deux premières mesures : [temps, note, durée]
const CHOPS = [[2, 77, 0.4], [3, 77, 0.35], [3.5, 76, 0.3], [6, 77, 0.6], [7.5, 72, 0.4]];
// petite mélodie de cloches FM sur les mesures 5-8
const BELLS = [[16, 74], [16.75, 77], [17.5, 81], [19, 79], [20, 77], [22, 74], [24, 73], [24.75, 77], [25.5, 80], [27, 77], [28, 75], [30, 72]];

export function env(g, t, a, d, peak) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

export function fm(ctx, out, t, f, o) {
  const { ratio = 1, index = 2, idxEnd = 0.1, idxTime = 0.5, dur = 1, peak = 0.1, attack = 0.004 } = o;
  const car = ctx.createOscillator();
  car.frequency.value = f;
  const mod = ctx.createOscillator();
  mod.frequency.value = f * ratio;
  const mg = ctx.createGain();
  const depth = index * f * ratio;
  mg.gain.setValueAtTime(depth, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(0.5, depth * idxEnd), t + idxTime);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ctx.createGain();
  env(g, t, attack, dur, peak);
  car.connect(g);
  g.connect(out);
  car.start(t); mod.start(t);
  car.stop(t + attack + dur + 0.05); mod.stop(t + attack + dur + 0.05);
}

export function noiseBuf(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export function noise(ctx, nb, out, t, dur, peak, type, freq, gated = false) {
  const s = ctx.createBufferSource();
  s.buffer = nb;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  const g = ctx.createGain();
  if (gated) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.003);
    g.gain.setValueAtTime(peak * 0.7, t + dur * 0.85);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
  } else env(g, t, 0.002, dur, peak);
  s.connect(f); f.connect(g); g.connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

function gatedVerb(ctx) {
  const c = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 0.25);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.5 * (i < len * 0.85 ? 1 : 1 - (i - len * 0.85) / (len * 0.15));
  }
  c.buffer = b;
  return c;
}

// chorus stéréo large (deux lignes modulées, une à gauche, une à droite)
function wideChorus(ctx, input, out) {
  input.connect(out);
  for (const [pan, base, rate] of [[-0.9, 0.011, 0.7], [0.9, 0.017, 0.53]]) {
    const d = ctx.createDelay(0.05); d.delayTime.value = base;
    const l = ctx.createOscillator(); l.frequency.value = rate;
    const lg = ctx.createGain(); lg.gain.value = 0.004;
    l.connect(lg); lg.connect(d.delayTime); l.start(0);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const g = ctx.createGain(); g.gain.value = 1.1;
    input.connect(d); d.connect(g);
    if (p) { p.pan.value = pan; g.connect(p); p.connect(out); } else g.connect(out);
  }
}

export function newCtx(seconds, sr = 22050) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  return new OAC(2, Math.ceil(sr * seconds), sr);
}

const T = (beat) => 0.02 + beat * BEAT;

async function renderMusic() {
  const ctx = newCtx(SRC_BEATS * BEAT + 1.5);
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  const keys = ctx.createGain();
  wideChorus(ctx, keys, master);

  for (const [bar, bars, bass, voicing] of CHORDS) {
    const b = bar * 4, len = bars * 4;
    // nappe large
    for (const n of voicing) {
      for (const det of [-8, 8]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = midi(n); o.detune.value = det;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
        const g = ctx.createGain();
        const t = T(b), e = T(b + len);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.045, t + 0.25);
        g.gain.setValueAtTime(0.045, e - 0.05);
        g.gain.linearRampToValueAtTime(0.0001, e + 0.15);
        o.connect(f); f.connect(g); g.connect(keys);
        o.start(t); o.stop(e + 0.2);
      }
    }
    // piano électrique FM, comping city-pop syncopé
    for (let k = 0; k < bars; k++) {
      for (const [h, l] of [[0, 1], [1.5, 0.6], [2.5, 0.4], [3.5, 0.8]]) {
        voicing.forEach((n, i) => {
          const t = T(b + k * 4 + h) + i * 0.006;
          fm(ctx, keys, t, midi(n + 12), { ratio: 1, index: 1.4, idxEnd: 0.15, idxTime: 0.4, dur: l * BEAT * 1.4, peak: 0.07 });
          fm(ctx, keys, t, midi(n + 12), { ratio: 14, index: 0.5, idxEnd: 0.05, idxTime: 0.06, dur: 0.12, peak: 0.016 });
        });
      }
    }
    // basse : sub tenu + croches filtrées (la compression fera le reste)
    const f0 = midi(bass);
    {
      const o = ctx.createOscillator(); o.frequency.value = f0;
      const g = ctx.createGain(), t = T(b), e = T(b + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.02);
      g.gain.setValueAtTime(0.11, e - 0.04);
      g.gain.linearRampToValueAtTime(0.0001, e);
      o.connect(g); g.connect(master); o.start(t); o.stop(e + 0.05);
    }
    for (let e8 = 0; e8 < len * 2; e8++) {
      const t = T(b + e8 / 2);
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = f0 * (e8 % 8 === 7 ? 2 : 1);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4;
      f.frequency.setValueAtTime(1400, t);
      f.frequency.exponentialRampToValueAtTime(260, t + 0.18);
      const g = ctx.createGain(); env(g, t, 0.004, 0.22, 0.08);
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.3);
    }
  }

  // bouts de voix "ah" (mesures 1-2)
  for (const [b, n, d] of CHOPS) {
    const t = T(b), len = d * BEAT * 2;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    out.gain.setValueAtTime(0.42, t + len * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + len);
    out.connect(keys);
    const src = ctx.createOscillator(); src.type = 'sawtooth';
    src.frequency.setValueAtTime(midi(n) * 1.02, t);
    src.frequency.exponentialRampToValueAtTime(midi(n), t + 0.04);
    for (const [fr, q, a] of [[850, 7, 1], [1250, 9, 0.6], [2900, 10, 0.25]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr * 1.2; bp.Q.value = q;
      const ag = ctx.createGain(); ag.gain.value = a;
      src.connect(bp); bp.connect(ag); ag.connect(out);
    }
    src.start(t); src.stop(t + len + 0.05);
  }
  // cloches (mesures 5-8)
  for (const [b, n] of BELLS) {
    fm(ctx, keys, T(b), midi(n), { ratio: 3.5, index: 1.6, idxEnd: 0.2, idxTime: 0.6, dur: 1.1, peak: 0.05 });
  }
  return ctx.startRendering();
}

async function renderDrums() {
  const ctx = newCtx(SRC_BEATS * BEAT + 1);
  const nb = noiseBuf(ctx);
  const master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(ctx.destination);
  const gv = gatedVerb(ctx);
  const send = ctx.createGain(); send.gain.value = 0.4;
  send.connect(gv); gv.connect(master);
  for (let beat = 0; beat < SRC_BEATS; beat++) {
    const t = T(beat);
    // grosse caisse à chaque temps, longue et ronde
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.1);
    const g = ctx.createGain(); env(g, t, 0.002, 0.42, 1);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.45);
    noise(ctx, nb, master, t, 0.012, 0.15, 'highpass', 3000);
    // clap + caisse claire sur 2 et 4, réverb gatée
    if (beat % 2 === 1) {
      for (const dt of [0, 0.009, 0.018]) noise(ctx, nb, master, t + dt, 0.03, 0.3, 'bandpass', 1500);
      const c = ctx.createGain(); c.gain.value = 1;
      c.connect(master); c.connect(send);
      noise(ctx, nb, c, t, 0.2, 0.35, 'bandpass', 1900, true);
      const s = ctx.createOscillator(); s.type = 'triangle'; s.frequency.value = 200;
      const sg = ctx.createGain(); env(sg, t, 0.002, 0.08, 0.2);
      s.connect(sg); sg.connect(c); s.start(t); s.stop(t + 0.12);
    }
    // charleston : croches + "e" syncopés sur les temps 3 et 4
    noise(ctx, nb, master, t, 0.03, 0.2, 'highpass', 6000);
    noise(ctx, nb, master, T(beat + 0.5), beat % 4 === 3 ? 0.16 : 0.05, 0.4, 'highpass', 6000);
    if (beat % 4 >= 2) noise(ctx, nb, master, T(beat + 0.25), 0.05, 0.3, 'highpass', 5500);
    noise(ctx, nb, master, T(beat + 0.75), 0.03, 0.12, 'highpass', 7000);
  }
  return ctx.startRendering();
}

export function normalize(buf, target) {
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  const k = peak > 0 ? target / peak : 1;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  return buf;
}

export async function renderMallLoop() {
  if (!(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return null;
  const [music, drums] = await Promise.all([renderMusic(), renderDrums()]);
  return { music: normalize(music, 0.8), drums: normalize(drums, 0.75) };
}

// Montage : chaque partie = 8 mesures. Segment : [temps de début, durée en temps, options]
// options : drums (false = break sans batterie), lp (filtre "pièce d'à côté")
const bars = (list, opt = {}) => list.map((b) => [b * 4, 4, opt]);
const PARTS = {
  intro: [...bars([0, 1, 2, 3], { drums: false, lp: 500 }), ...bars([4, 5], { drums: false, lp: 1200 }), ...bars([6, 7], { drums: false })],
  A: bars([0, 1, 2, 3, 4, 5, 6, 7]),
  // boucle de 2 mesures répétée + bégaiement avant le iv mineur
  B: [...bars([0, 1, 0, 1, 4]), [20, 2, {}], [22, 1, {}], [23, 0.5, {}], [23, 0.5, {}], ...bars([6, 7])],
  break: bars([0, 1, 2, 3, 4, 5, 6, 7], { drums: false, lp: 900 }),
  build: [...bars([4, 5, 6], { drums: false, lp: 1400 }), [28, 2, { drums: false }], [30, 1, {}], [31, 0.5, {}], [31, 0.25, {}], [31, 0.25, {}]],
};
const SONG = ['A', 'B', 'A', 'break', 'build', 'B', 'A', 'B'];

export function mallPart(i) {
  if (i === 0) return PARTS.intro;
  return PARTS[SONG[(i - 1) % SONG.length]];
}

// Réglages de la station (voir sampler.js)
export const MALL = {
  render: renderMallLoop,
  part: mallPart,
  beat: BEAT,
  rate: SLOW_RATE,
  lp: 3200,
  q: 0.7,
  pump: 0.25,
  pumpStems: ['drums'],
  verbMusic: 0.3,
  verbDrums: 0.08,
  drumsGain: 1.15,
  drumsLP: 11000,
  wow: 0.004,
  flutter: 0.001,
  tapeStart: true,
  comp: { threshold: -20, ratio: 4 },
  makeup: 1.5,
};
