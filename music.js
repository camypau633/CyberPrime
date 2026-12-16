(() => {
  'use strict';

  const STORAGE_KEY = 'cyberprime.music.enabled.v1';
  const BUTTON = document.getElementById('music-toggle');
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const STEP_SECONDS = 60 / 96 / 4;
  const STEPS_PER_BAR = 16;
  const TOTAL_STEPS = 128;
  const CHORDS = [
    [110.00, 164.81, 220.00, 261.63], // Am
    [87.31, 130.81, 174.61, 220.00],  // F
    [130.81, 196.00, 261.63, 329.63], // C
    [98.00, 146.83, 196.00, 246.94]   // G
  ];
  const ROOTS = [55.00, 43.65, 65.41, 49.00];
  const MELODY = [
    [null,659.25,null,523.25,null,440,null,523.25,null,659.25,null,783.99,null,659.25,null,523.25],
    [null,587.33,null,523.25,null,440,null,523.25,null,587.33,null,659.25,null,587.33,null,523.25],
    [null,523.25,null,659.25,null,783.99,null,659.25,null,587.33,null,523.25,null,440,null,523.25],
    [null,587.33,null,659.25,null,783.99,null,659.25,null,587.33,null,523.25,null,587.33,null,659.25]
  ];

  let enabled = readPreference();
  let context = null;
  let master = null;
  let timer = null;
  let nextTime = 0;
  let step = 0;
  let noiseBuffer = null;

  function readPreference() {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === null ? true : value === 'true';
    } catch (_) {
      return true;
    }
  }

  function savePreference() {
    try { localStorage.setItem(STORAGE_KEY, String(enabled)); } catch (_) {}
  }

  function updateButton() {
    if (!BUTTON) return;
    BUTTON.classList.toggle('music-off', !enabled);
    BUTTON.setAttribute('aria-pressed', String(enabled));
    BUTTON.setAttribute('aria-label', enabled ? 'Выключить музыку' : 'Включить музыку');
    BUTTON.title = enabled ? 'Фоновая музыка включена' : 'Фоновая музыка выключена';
    BUTTON.innerHTML = '<span aria-hidden="true">' + (enabled ? '♫' : '♪') + '</span>';
  }

  function setupAudio() {
    if (context || !AudioContextClass) return !!context;
    try {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      noiseBuffer = context.createBuffer(1, Math.floor(context.sampleRate * 0.22), context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return true;
    } catch (error) {
      context = null;
      master = null;
      return false;
    }
  }

  function envelope(gain, time, peak, attack, decay) {
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
  }

  function tone(frequency, time, duration, type, volume, filterFrequency) {
    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFrequency || 3200, time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.03);
  }

  function noise(time, duration, volume, cutoff, type) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noiseBuffer;
    filter.type = type;
    filter.frequency.setValueAtTime(cutoff, time);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(time);
    source.stop(time + duration + 0.02);
  }

  function pad(time, chord) {
    chord.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      oscillator.type = index === 0 ? 'triangle' : 'sawtooth';
      oscillator.frequency.setValueAtTime(frequency, time);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760 + index * 90, time);
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(index === 0 ? 0.026 : 0.014, time + 0.42);
      gain.gain.setValueAtTime(index === 0 ? 0.026 : 0.014, time + 2.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 2.48);
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      oscillator.start(time);
      oscillator.stop(time + 2.5);
    });
  }

  function kick(time) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(118, time);
    oscillator.frequency.exponentialRampToValueAtTime(43, time + 0.16);
    gain.gain.setValueAtTime(0.18, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(time);
    oscillator.stop(time + 0.24);
  }

  function schedule(index, time) {
    const bar = Math.floor(index / STEPS_PER_BAR) % 4;
    const position = index % STEPS_PER_BAR;

    if (position === 0) pad(time, CHORDS[bar]);

    if (position % 2 === 0) {
      const bassFrequency = ROOTS[bar] * (position === 12 ? 1.5 : position === 6 ? 1.25 : 1);
      tone(bassFrequency, time, 0.2, 'triangle', 0.105, 240);
      noise(time, 0.035, 0.012, 7200, 'highpass');
    }

    const melodyNote = MELODY[bar][position];
    if (melodyNote) tone(melodyNote, time, 0.28, 'triangle', 0.035, 4200);

    if (position === 0 || position === 8) kick(time);
    if (position === 4 || position === 12) {
      noise(time, 0.16, 0.052, 1700, 'bandpass');
      tone(185, time, 0.09, 'triangle', 0.018, 900);
    }
  }

  function tick() {
    if (!context || !enabled || context.state !== 'running') return;
    const horizon = context.currentTime + 0.13;
    while (nextTime < horizon) {
      schedule(step, nextTime);
      nextTime += STEP_SECONDS;
      step = (step + 1) % TOTAL_STEPS;
    }
  }

  async function startMusic() {
    if (!enabled || !setupAudio()) return;
    try {
      if (context.state !== 'running') await context.resume();
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0.62, context.currentTime, 0.12);
      if (!timer) {
        nextTime = context.currentTime + 0.05;
        timer = window.setInterval(tick, 25);
      }
    } catch (error) {
      // The next explicit tap can retry audio startup on mobile browsers.
    }
  }

  function stopMusic() {
    if (timer) window.clearInterval(timer);
    timer = null;
    if (context && master) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(0.0001, context.currentTime, 0.045);
    }
  }

  if (BUTTON) {
    BUTTON.addEventListener('click', () => {
      enabled = !enabled;
      savePreference();
      updateButton();
      if (enabled) startMusic();
      else stopMusic();
    });
  }

  ['start-game', 'play-again'].forEach(id => {
    const button = document.getElementById(id);
    if (button) button.addEventListener('click', startMusic);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && enabled && context && context.state === 'suspended') {
      startMusic();
    }
  });

  updateButton();
})();