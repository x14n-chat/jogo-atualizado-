// Áudio de ECOS DA LÂMINA: trilha em 3 camadas e efeitos 100% sintetizados.
// Nenhum arquivo externo é necessário; tudo nasce de osciladores e ruído filtrado.
export function createEcosAudio() {
  let ctx = null;
  let master = null, musicBus = null, sfxBus = null;
  let layers = null;
  let noiseBuffer = null;
  let paused = false;
  const levels = { master: .8, music: .55, sfx: .85 };

  function clamp01(v) { return Math.max(0, Math.min(1, Number(v) || 0)); }
  function ramp(param, value, time = .12) {
    if (!ctx) return;
    const t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setValueAtTime(param.value, t);
    param.linearRampToValueAtTime(value, t + time);
  }

  function buildNoise() {
    const len = ctx.sampleRate;
    noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  function buildLayers() {
    const mk = (type, freq, detune, filterFreq, gain) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      filter.Q.value = .6;
      g.gain.value = 0;
      osc.connect(filter).connect(g).connect(musicBus);
      osc.start();
      return { osc, filter, gain: g };
    };

    const ambient = mk('triangle', 110, -4, 420, 0);
    const ambient2 = mk('sine', 164.81, 5, 380, 0);
    const disco = mk('sine', 220, 3, 900, 0);
    const disco2 = mk('sine', 329.63, -3, 800, 0);
    const guard = mk('sawtooth', 55, 0, 180, 0);
    const shimmer = mk('sine', 523.25, 7, 1200, 0);

    // Pulso lento do guardião (LFO sobre a camada grave).
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = .9;
    lfoGain.gain.value = 0;
    lfo.connect(lfoGain);
    lfoGain.connect(guard.gain.gain);
    lfo.start();
    // O grave nunca fica negativo; o ganho base vem do pulso somado ao piso.
    guard.gain.gain.value = 0;

    // Tremulação suave da camada de descoberta.
    const lfo2 = ctx.createOscillator();
    const lfo2Gain = ctx.createGain();
    lfo2.frequency.value = .18;
    lfo2Gain.gain.value = .004;
    lfo2.connect(lfo2Gain);
    lfo2Gain.connect(disco.gain.gain);
    lfo2.start();

    layers = { ambient, ambient2, disco, disco2, guard, shimmer, lfoGain };
  }

  function start() {
    if (ctx) { ctx.resume().catch(() => {}); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return; }
    master = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    master.gain.value = paused ? 0 : levels.master;
    musicBus.gain.value = 0;
    sfxBus.gain.value = levels.sfx;
    musicBus.connect(master);
    sfxBus.connect(master);
    master.connect(ctx.destination);
    buildNoise();
    buildLayers();
    // Música entra suave após o primeiro gesto do jogador.
    const t = ctx.currentTime;
    musicBus.gain.setValueAtTime(0, t);
    musicBus.gain.linearRampToValueAtTime(levels.music, t + 1.2);
    applyLayer('ambient', 1.4);
    ctx.resume().catch(() => {});
  }

  function setLevel(kind, value) {
    if (!(kind in levels)) return;
    levels[kind] = clamp01(value);
    if (!ctx) return;
    if (kind === 'master') ramp(master.gain, paused ? 0 : levels.master);
    if (kind === 'music') ramp(musicBus.gain, levels.music);
    if (kind === 'sfx') ramp(sfxBus.gain, levels.sfx);
  }

  function setPaused(value) {
    paused = value === true;
    if (ctx) ramp(master.gain, paused ? 0 : levels.master, .25);
  }

  let currentLayer = 'ambient';
  function applyLayer(name, time = .9) {
    if (!layers) return;
    const on = (entry, target) => ramp(entry.gain.gain, target, time);
    const disco = name === 'discovery' || name === 'guardian';
    const guard = name === 'guardian';
    on(layers.ambient, .020);
    on(layers.ambient2, .012);
    on(layers.disco, disco ? .012 : 0);
    on(layers.disco2, disco ? .008 : 0);
    on(layers.guard, guard ? .028 : 0);
    on(layers.shimmer, guard ? .006 : 0);
    const lfoTarget = guard ? .014 : 0;
    layers.lfoGain.gain.cancelScheduledValues(ctx.currentTime);
    layers.lfoGain.gain.setValueAtTime(layers.lfoGain.gain.value, ctx.currentTime);
    layers.lfoGain.gain.linearRampToValueAtTime(lfoTarget, ctx.currentTime + time);
  }
  function setLayer(name) {
    if (name !== 'ambient' && name !== 'discovery' && name !== 'guardian') return;
    if (name === currentLayer) return;
    currentLayer = name;
    if (ctx) applyLayer(name);
  }

  // --- Efeitos sintetizados -------------------------------------------------
  function tone(type, f0, f1, dur, vol, when = 0, attack = .006) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    o.connect(g).connect(sfxBus);
    o.start(t0);
    o.stop(t0 + dur + .03);
  }

  function noise(dur, vol, type, freq, when = 0, freqEnd = null) {
    if (!ctx || !noiseBuffer) return;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    src.buffer = noiseBuffer;
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    if (freqEnd) filter.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
    filter.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
    src.connect(filter).connect(g).connect(sfxBus);
    src.start(t0);
    src.stop(t0 + dur + .02);
  }

  const sfx = {
    swing() { noise(.1, .05, 'bandpass', 1600, 0, 700); tone('sine', 480, 220, .1, .025); },
    hit() { noise(.07, .07, 'lowpass', 1400, 0, 400); tone('square', 160, 62, .12, .07); },
    dodge() { noise(.18, .05, 'bandpass', 700, 0, 1800); },
    jump() { tone('sine', 260, 520, .16, .035); noise(.1, .02, 'lowpass', 900, 0, 500); },
    magic() { tone('sine', 320, 980, .34, .055); tone('triangle', 640, 1280, .3, .03, .04); noise(.3, .03, 'highpass', 1200); },
    echo() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('sine', f, f, .5, .05, i * .1, .02));
      tone('triangle', 261.63, 523.25, .9, .02, 0, .1);
    },
    interact() { tone('sine', 660, 880, .1, .035); tone('sine', 880, 1100, .08, .02, .07); },
    hurt() { tone('square', 220, 85, .24, .07); noise(.14, .04, 'lowpass', 600); },
    heal() { tone('sine', 392, 784, .5, .04); tone('sine', 587.33, 1174.66, .4, .025, .08); },
    puzzleOk() { [392, 493.88, 587.33, 783.99].forEach((f, i) => tone('triangle', f, f, .45, .045, i * .09)); },
    puzzleFail() { tone('square', 196, 130, .3, .05); tone('square', 185, 110, .34, .04, .05); },
    bossWave() { noise(.55, .06, 'lowpass', 500, 0, 120); tone('sine', 84, 44, .6, .07); },
    bossSlam() { noise(.35, .09, 'lowpass', 380, 0, 90); tone('sine', 70, 36, .5, .1); },
    victory() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone('sine', f, f, .8, .05, i * .14, .03));
      tone('triangle', 130.81, 261.63, 1.8, .03, 0, .2);
    },
    ui() { tone('sine', 720, 720, .05, .03); },
    gate() { tone('triangle', 146.83, 293.66, .7, .04); noise(.5, .03, 'bandpass', 500, 0, 1500); },
    tram() {
      tone('triangle', 196, 246.94, .8, .03);
      tone('sine', 392, 392, .5, .02, .1);
      noise(.7, .045, 'bandpass', 300, 0, 900);
    },
    teleport() {
      [523.25, 659.25, 783.99].forEach((f, i) => tone('sine', f, f * 1.5, .6, .035, i * .07, .02));
      noise(.5, .03, 'highpass', 2000, 0, 6000);
    },
    unlock() {
      [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => tone('triangle', f, f, .55, .04, i * .08));
      tone('sine', 164.81, 329.63, 1, .025, 0, .15);
    },
    parry() {
      tone('triangle', 1046.5, 1567.98, .28, .08);
      tone('sine', 2093, 1760, .24, .05, .02);
      noise(.08, .06, 'highpass', 2400);
    },
    block() {
      tone('square', 220, 140, .12, .05);
      noise(.06, .04, 'bandpass', 900);
    },
    perfectDodge() {
      tone('sine', 523.25, 1046.5, .42, .06);
      tone('triangle', 783.99, 1567.98, .36, .045, .04);
      noise(.24, .04, 'bandpass', 1800, 0, 420);
    },
    stance() {
      tone('sine', 440, 660, .14, .04);
      tone('triangle', 660, 880, .12, .025, .04);
    },
    potion() {
      [523.25, 659.25, 987.77].forEach((f, i) => tone('sine', f, f * 1.15, .36, .045, i * .07));
    },
    lockOn() { tone('sine', 880, 1174.66, .07, .028); }
  };

  function play(name) {
    if (!ctx || paused) return;
    const fn = sfx[name];
    if (fn) { try { fn(); } catch {} }
  }

  return {
    start,
    play,
    setMaster: (v) => setLevel('master', v),
    setMusic: (v) => setLevel('music', v),
    setSfx: (v) => setLevel('sfx', v),
    setPaused,
    setLayer,
    get ready() { return Boolean(ctx); }
  };
}
