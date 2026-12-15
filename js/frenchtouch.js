// FRENCH TOUCH 106.3 : house filtrée à la française.
// On "presse" une boucle disco de 8 mesures (cordes, accords stabs, guitare
// funky en doubles croches, basse disco qui saute d'octave, bouts de voix)
// en trois pistes : musique, grosse caisse, percussions. La radio la rejoue
// avec la recette French touch : filtre passe-bas résonant qui s'ouvre et se
// referme sur 8 à 16 mesures, phaser, compression qui pompe sur le kick,
// charleston ouvert entre les temps, breaks et montées.
//
// Calé sur un morceau de référence : 123 BPM, fa# mineur, F#m7 -> Dmaj7 -> E -> C#7,
// kick 4 temps, open hat à contretemps, son très grave et quasi mono.
import { env, fm, noiseBuf, noise, normalize, newCtx } from './vapormall.js';

export const BPM = 123;
export const BEAT = 60 / BPM;
const BEATS = 32;
const SR = 32000;
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const T = (beat) => 0.02 + beat * BEAT;

// [temps de début, durée en temps, basse, voicing]
const PROG = [
  [0, 4, 42, [57, 61, 64, 68]], // F#m9
  [4, 4, 38, [57, 61, 64, 66]], // Dmaj9
  [8, 2, 35, [57, 61, 62, 66]], // Bm9
  [10, 2, 40, [56, 59, 62, 66]], // E9
  [12, 4, 37, [53, 59, 64, 68]], // C#7#9
];
const CHORDS = [...PROG, ...PROG.map(([b, l, bs, v]) => [b + 16, l, bs, v])];

// guitare funky : doubles croches étouffées (1 = coup de médiator)
const STRUM = [0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 1, 0, 1, 0, 1, 1];
// riff de guitare (mesures 6 et 8) et bouts de voix
const RIFF = [66, 69, 71, 73, 71, 69, 66, 64];
const VOX = [[11, 78, 0.7], [11.75, 78, 0.5], [13, 85, 1.2], [27, 78, 0.7], [27.75, 81, 0.5], [29, 85, 1.5]];

async function renderMusic() {
  const ctx = newCtx(BEATS * BEAT + 1.5, SR);
  const master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);

  for (const [b, len, bass, voicing] of CHORDS) {
    const t0 = T(b), t1 = T(b + len);
    // cordes disco
    for (const n of voicing) {
      for (const det of [-11, 0, 11]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = midi(n + 12); o.detune.value = det;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.008, t0 + 0.12);
        g.gain.setValueAtTime(0.008, t1 - 0.04);
        g.gain.linearRampToValueAtTime(0.0001, t1 + 0.08);
        o.connect(f); f.connect(g); g.connect(master);
        o.start(t0); o.stop(t1 + 0.1);
      }
    }
    // accords "stab" à contretemps, typiques de la house
    for (let k = 0; k < len; k += 4) {
      for (const h of [0.5, 1.5, 2.75, 3.5]) {
        if (k + h >= len) continue;
        const t = T(b + k + h);
        for (const n of voicing) {
          for (const type of ['square', 'sawtooth']) {
            const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(n);
            const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3;
            f.frequency.setValueAtTime(3500, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.15);
            const g = ctx.createGain(); env(g, t, 0.003, 0.17, 0.015);
            o.connect(f); f.connect(g); g.connect(master);
            o.start(t); o.stop(t + 0.22);
          }
        }
      }
    }
    // guitare funky étouffée
    for (let s16 = 0; s16 < len * 4; s16++) {
      if (!STRUM[s16 % 16]) continue;
      const t = T(b + s16 / 4);
      voicing.slice(1).forEach((n, i) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n + 12);
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5;
        f.frequency.value = 1400 + 500 * Math.sin(s16 * 0.7); // petit effet wah
        const g = ctx.createGain(); env(g, t + i * 0.004, 0.002, 0.06, 0.035);
        o.connect(f); f.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.1);
      });
    }
    // basse disco : croches qui sautent d'octave + sub
    for (let e8 = 0; e8 < len * 2; e8++) {
      const t = T(b + e8 / 2);
      const up = e8 % 2 === 1;
      const n = bass + (up ? 12 : 0) + (e8 % 8 === 7 ? -2 : 0);
      for (const type of ['sawtooth', 'square']) {
        const o = ctx.createOscillator(); o.type = type; o.frequency.value = midi(n);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
        f.frequency.setValueAtTime(up ? 1100 : 700, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.16);
        const g = ctx.createGain(); env(g, t, 0.003, 0.2, up ? 0.09 : 0.13);
        o.connect(f); f.connect(g); g.connect(master);
        o.start(t); o.stop(t + 0.25);
      }
      if (!up) {
        const o = ctx.createOscillator(); o.frequency.value = midi(n);
        const g = ctx.createGain(); env(g, t, 0.004, 0.3, 0.42);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.36);
      }
    }
  }
  // riff de guitare en doubles croches (mesures 6 et 8)
  for (const bar of [5, 7]) {
    RIFF.forEach((n, i) => {
      const t = T(bar * 4 + 2 + i * 0.25);
      fm(ctx, master, t, midi(n), { ratio: 2, index: 1.2, idxEnd: 0.2, idxTime: 0.1, dur: 0.16, peak: 0.05 });
    });
  }
  // bouts de voix "ooh" filtrés
  for (const [b, n, d] of VOX) {
    const t = T(b), len = d * BEAT;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.4, t + 0.03);
    out.gain.setValueAtTime(0.34, t + len * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + len);
    out.connect(master);
    const src = ctx.createOscillator(); src.type = 'sawtooth';
    src.frequency.setValueAtTime(midi(n) * 0.98, t);
    src.frequency.linearRampToValueAtTime(midi(n), t + 0.05);
    const vib = ctx.createOscillator(); vib.frequency.value = 5.8;
    const vg = ctx.createGain(); vg.gain.value = midi(n) * 0.012;
    vib.connect(vg); vg.connect(src.frequency);
    for (const [fr, q, a] of [[420, 7, 1], [900, 9, 0.45], [2600, 10, 0.2]]) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr * 1.25; bp.Q.value = q;
      const ag = ctx.createGain(); ag.gain.value = a;
      src.connect(bp); bp.connect(ag); ag.connect(out);
    }
    for (const o of [src, vib]) { o.start(t); o.stop(t + len + 0.05); }
  }
  return ctx.startRendering();
}

async function renderKick() {
  const ctx = newCtx(BEATS * BEAT + 1, SR);
  const nb = noiseBuf(ctx);
  for (let beat = 0; beat < BEATS; beat++) {
    const t = T(beat);
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    const g = ctx.createGain(); env(g, t, 0.002, 0.45, 1);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.42);
    noise(ctx, nb, ctx.destination, t, 0.01, 0.08, 'highpass', 2500);
  }
  return ctx.startRendering();
}

async function renderTops() {
  const ctx = newCtx(BEATS * BEAT + 2, SR);
  const nb = noiseBuf(ctx);
  const out = ctx.destination;
  for (let beat = 0; beat < BEATS; beat++) {
    const t = T(beat);
    // clap sur 2 et 4
    if (beat % 2 === 1) {
      for (const dt of [0, 0.008, 0.016, 0.026]) noise(ctx, nb, out, t + dt, dt === 0.026 ? 0.14 : 0.02, 0.4, 'bandpass', 1300);
    }
    // charleston ouvert à contretemps
    noise(ctx, nb, out, T(beat + 0.5), 0.17, 0.32, 'highpass', 6000);
    // charleston fermé / shaker en doubles croches
    for (const q of [0, 0.25, 0.75]) noise(ctx, nb, out, T(beat + q), 0.025, q === 0.25 ? 0.12 : 0.07, 'highpass', 9000);
    // cymbale crash en début de boucle
    if (beat % 16 === 0) noise(ctx, nb, out, t, 1.6, 0.16, 'highpass', 4500);
  }
  return ctx.startRendering();
}

async function renderHouse() {
  if (!(window.OfflineAudioContext || window.webkitOfflineAudioContext)) return null;
  const [music, kick, tops] = await Promise.all([renderMusic(), renderKick(), renderTops()]);
  return { music: normalize(music, 0.9), kick: normalize(kick, 0.75), tops: normalize(tops, 0.28) };
}

// --------------------------------------------------------------- montage
const ALL = ['music', 'kick', 'tops'];
const MK = ['music', 'kick'];
const bars = (list, opt = {}) => list.map((b) => [b * 4, 4, opt]);
// balayage du filtre réparti sur plusieurs mesures (progression géométrique)
function sweep(list, f0, f1, opt = {}) {
  const n = list.length;
  return list.map((b, i) => [b * 4, 4, { ...opt, sweep: [f0 * Math.pow(f1 / f0, i / n), f0 * Math.pow(f1 / f0, (i + 1) / n)] }]);
}
const ALL8 = [0, 1, 2, 3, 4, 5, 6, 7];
const PARTS = {
  intro: sweep(ALL8, 220, 700, { stems: MK, q: 7 }),
  build: sweep(ALL8, 700, 7000, { stems: ALL, q: 6 }),
  A: bars(ALL8, { stems: ALL }),
  A2: [...bars([0, 1, 2, 3, 0, 1], { stems: ALL }), [12, 2, { stems: ALL }], [14, 1, { stems: ALL }], [15, 0.5, { stems: ALL }], [15, 0.25, { stems: ALL }], [15, 0.25, { stems: ALL }], ...bars([7], { stems: ALL })],
  break: [...sweep([0, 1, 2, 3], 9000, 300, { stems: ['music'], q: 8 }), ...sweep([4, 5, 6, 7], 300, 1500, { stems: MK, q: 8 })],
  rise: sweep([0, 1, 2, 3], 1500, 12000, { stems: ALL, q: 6 }),
};
const SONG = ['build', 'A', 'A2', 'break', 'rise', 'A', 'A2', 'A'];

export const HOUSE = {
  render: renderHouse,
  part: (i) => (i === 0 ? PARTS.intro : PARTS[SONG[(i - 1) % SONG.length]]),
  beat: BEAT,
  rate: 1,
  delay: 9000,
  lp: 12000,
  q: 0.8,
  pump: 0.4,
  pumpStems: ['kick'],
  verbMusic: 0.12,
  verbDrums: 0.03,
  drumsGain: 0.9,
  drumsLP: 15000,
  phaser: true,
  comp: { threshold: -24, ratio: 5 },
  makeup: 1.7,
};
