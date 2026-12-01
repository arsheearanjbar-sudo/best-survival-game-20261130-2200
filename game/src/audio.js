// Every sound is made here, with the Web Audio API and nothing else: no audio
// files, no network. A soft wind loop, day birds, night crickets, and short synth
// blips for chopping, picking up, crafting, cooking, hits and banishings.

export function createAudio() {
  let context = null;
  let master = null;
  let wind = null;
  let muted = false;
  let night = false;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      context = new AC();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      startWind();
      return true;
    } catch {
      return false;
    }
  }

  function startWind() {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    wind = context.createGain();
    wind.gain.value = 0.05;
    source.connect(filter);
    filter.connect(wind);
    wind.connect(master);
    source.start();
    const lfo = context.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = context.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain);
    lfoGain.connect(wind.gain);
    lfo.start();
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!context || muted) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, context.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, context.currentTime + dur);
    gain.gain.setValueAtTime(vol || 0.2, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(context.currentTime + dur + 0.02);
  }

  function noise(dur, vol, freq) {
    if (!context || muted) return;
    const length = Math.floor(context.sampleRate * dur);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 800;
    const gain = context.createGain();
    gain.gain.value = vol || 0.2;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  const sounds = {
    chop() { noise(0.09, 0.35, 500); tone(90, 0.08, 'triangle', 0.25, 55); },
    pickup() { tone(660, 0.09, 'sine', 0.18, 880); },
    craft() { tone(523, 0.12, 'sine', 0.2); setTimeout(() => tone(784, 0.16, 'sine', 0.2), 90); },
    cook() { noise(0.2, 0.15, 1200); tone(440, 0.2, 'sine', 0.12, 660); },
    eat() { tone(300, 0.1, 'triangle', 0.2, 220); },
    hurt() { tone(160, 0.25, 'sawtooth', 0.25, 70); noise(0.15, 0.2, 400); },
    banish() { tone(880, 0.3, 'sine', 0.18, 1760); noise(0.25, 0.12, 2400); },
    roar() { tone(70, 0.7, 'sawtooth', 0.3, 45); },
    click() { tone(700, 0.05, 'square', 0.08); },
    nightfall() { tone(220, 0.8, 'sine', 0.15, 110); },
    dawn() { tone(330, 0.5, 'sine', 0.15, 660); },
  };

  return {
    ensure,
    play(name) {
      if (!ensure()) return;
      const fn = sounds[name];
      if (fn) fn();
    },
    setNight(value) {
      night = value;
      if (wind) wind.gain.value = night ? 0.08 : 0.05;
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    get muted() {
      return muted;
    },
  };
}
