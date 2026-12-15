// Station "à sample" : une boucle pré-rendue (en plusieurs pistes) est rejouée
// segment par segment, comme un producteur qui découpe un disque :
// vitesse de lecture modifiée, boucles, bégaiements, compression qui pompe
// sur la grosse caisse, filtre qui s'ouvre et se ferme, phaser.
//
// cfg = {
//   render()        -> Promise<{ music, <autres pistes>... }>  (AudioBuffers)
//   part(i)         -> liste de segments [début (temps), durée (temps), options]
//   beat, rate      durée d'un temps dans le sample, vitesse de lecture
//   lp, q           filtre passe-bas par défaut sur la piste musique
//   pump, pumpStems profondeur du pompage, pistes qui le déclenchent
//   verbMusic, verbDrums, drumsGain, drumsLP, wow, flutter, phaser,
//   tapeStart, comp {threshold, ratio}, makeup
// }
// options d'un segment : stems [...], drums:false, lp, q, sweep [f0, f1]
export class SamplerStation {
  constructor(audio, cfg) {
    this.cfg = cfg;
    const ctx = (this.ctx = audio.ctx);
    // porte de la station + compresseur de bus
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = cfg.comp?.threshold ?? -20;
    comp.ratio.value = cfg.comp?.ratio ?? 4;
    comp.attack.value = 0.01; comp.release.value = 0.15; comp.knee.value = 6;
    const makeup = ctx.createGain(); makeup.gain.value = cfg.makeup ?? 1.5;
    this.bus.connect(comp); comp.connect(makeup); makeup.connect(audio.music);

    // piste musique : pompage -> (phaser) -> filtre -> bus
    this.pump = ctx.createGain();
    this.lp = ctx.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = cfg.lp;
    this.lp.Q.value = cfg.q ?? 0.7;
    if (cfg.phaser) this.pump.connect(this._phaser(this.lp));
    else this.pump.connect(this.lp);
    this.lp.connect(this.bus);
    const sm = ctx.createGain(); sm.gain.value = cfg.verbMusic ?? 0.3;
    this.lp.connect(sm); sm.connect(audio.verbSend);

    // pistes batterie
    this.drums = ctx.createGain(); this.drums.gain.value = cfg.drumsGain ?? 1;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = cfg.drumsLP ?? 11000;
    this.drums.connect(dlp); dlp.connect(this.bus);
    const sd = ctx.createGain(); sd.gain.value = cfg.verbDrums ?? 0.08;
    dlp.connect(sd); sd.connect(audio.verbSend);

    // vitesse de lecture : pleurage + démarrage/arrêt de cassette
    this.rateSum = ctx.createGain();
    for (const [f, depth] of [[0.27, cfg.wow ?? 0], [5.7, cfg.flutter ?? 0]]) {
      if (!depth) continue;
      const o = ctx.createOscillator(); o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = depth;
      o.connect(g); g.connect(this.rateSum); o.start();
    }
    this.tape = ctx.createConstantSource ? ctx.createConstantSource() : null;
    if (this.tape) { this.tape.offset.value = 0; this.tape.connect(this.rateSum); this.tape.start(); }

    this.buffer = null;
    this.partIdx = 0;
    this.queue = [];
    this.rendering = false;
    // pré-calcul différé pour ne pas charger le démarrage du jeu
    this.timer = setTimeout(() => this.prepare(), cfg.delay ?? 6000);
  }

  prepare() {
    if (this.rendering) return;
    this.rendering = true;
    clearTimeout(this.timer);
    this.cfg.render().then((b) => { this.buffer = b; }).catch(() => {});
  }

  // phaser : 4 passe-tout modulés lentement, mélangés au signal direct
  _phaser(dest) {
    const ctx = this.ctx;
    const input = ctx.createGain();
    input.connect(dest);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.12;
    const depth = ctx.createGain(); depth.gain.value = 700;
    lfo.connect(depth); lfo.start();
    let node = input;
    for (let i = 0; i < 4; i++) {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass'; ap.frequency.value = 900; ap.Q.value = 0.5;
      depth.connect(ap.frequency);
      node.connect(ap);
      node = ap;
    }
    const wet = ctx.createGain(); wet.gain.value = 0.8;
    node.connect(wet); wet.connect(dest);
    return input;
  }

  get ready() { return !!this.buffer; }

  enter(t) {
    this.prepare();
    this.queue = [];
    this.partIdx = 0;
    if (this.cfg.tapeStart && this.tape) {
      const p = this.tape.offset;
      p.cancelScheduledValues(0);
      p.setValueAtTime(-0.55, t - 0.05);
      p.linearRampToValueAtTime(0, t + 1.3);
    }
  }

  leave(t) {
    if (this.cfg.tapeStart && this.tape) {
      const p = this.tape.offset;
      p.cancelScheduledValues(t);
      p.setValueAtTime(0, t);
      p.linearRampToValueAtTime(-this.cfg.rate + 0.04, t + 0.9);
    }
  }

  // planifie le segment suivant à l'instant t, renvoie sa durée réelle
  next(t) {
    if (!this.queue.length) this.queue = this.cfg.part(this.partIdx++).slice();
    return this._play(this.queue.shift(), t);
  }

  _source(buffer, dest, start, beats, t, dur) {
    const { beat, rate } = this.cfg;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    this.rateSum.connect(src.playbackRate);
    src.onended = () => { try { this.rateSum.disconnect(src.playbackRate); } catch (e) { /* déjà fait */ } };
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(1, t + 0.005);
    g.gain.setValueAtTime(1, t + dur - 0.008);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(g); g.connect(dest);
    src.start(t, start * beat + 0.02, beats * beat + 0.05);
    src.stop(t + dur + 0.05);
  }

  _play([start, beats, opt = {}], t) {
    const cfg = this.cfg;
    const dur = (beats * cfg.beat) / cfg.rate;
    const beatDur = cfg.beat / cfg.rate;
    const all = Object.keys(this.buffer);
    const stems = opt.stems || (opt.drums === false ? ['music'] : all);
    for (const name of stems) {
      if (!this.buffer[name]) continue;
      this._source(this.buffer[name], name === 'music' ? this.pump : this.drums, start, beats, t, dur);
    }
    // compression "sidechain" : la musique se creuse à chaque coup de grosse caisse
    const p = this.pump.gain;
    p.cancelScheduledValues(t);
    if (stems.some((s) => (cfg.pumpStems || ['drums']).includes(s))) {
      for (let b = Math.ceil(start - 1e-6); b < start + beats - 1e-6; b++) {
        const tb = t + (b - start) * beatDur;
        p.setValueAtTime(cfg.pump, tb);
        p.setTargetAtTime(1, tb + 0.015, 0.085);
      }
    } else {
      p.setTargetAtTime(1, t, 0.05);
    }
    // filtre : balayage (French touch) ou position fixe
    const f = this.lp.frequency;
    f.cancelScheduledValues(t);
    if (opt.sweep) {
      f.setValueAtTime(opt.sweep[0], t);
      f.exponentialRampToValueAtTime(opt.sweep[1], t + dur);
    } else {
      f.setTargetAtTime(opt.lp || cfg.lp, t, 0.15);
    }
    this.lp.Q.setTargetAtTime(opt.q ?? cfg.q ?? 0.7, t, 0.1);
    return dur;
  }
}
