// Synthesised WebAudio sound only: no audio files, no network. Every effect is
// a short oscillator or filtered-noise burst built when it is played, so the
// first user gesture (start) creates the AudioContext and later sounds are free.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') context.resume();
    return context;
  }

  function tone(freqStart, freqEnd, duration, type, gainValue) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + duration);
    gain.gain.setValueAtTime(gainValue, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function noise(duration, gainValue, lowFreq) {
    const ctx = ensure();
    if (ctx === null || muted) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; return muted; },
    shoot() { tone(880, 320, 0.09, 'square', 0.05); },
    kill() { noise(0.18, 0.22, 900); tone(220, 40, 0.18, 'sawtooth', 0.12); },
    closeKill() { tone(1320, 660, 0.12, 'square', 0.09); noise(0.12, 0.18, 1600); },
    hit() { noise(0.3, 0.3, 500); tone(160, 50, 0.3, 'sawtooth', 0.18); },
    waveHorn() { tone(196, 392, 0.35, 'triangle', 0.14); tone(294, 588, 0.35, 'triangle', 0.08); },
    gameOver() { tone(392, 392, 0.22, 'triangle', 0.14); tone(311, 311, 0.22, 'triangle', 0.14); tone(233, 110, 0.5, 'triangle', 0.16); },
    lifeBonus() { tone(523, 523, 0.1, 'sine', 0.12); tone(659, 659, 0.1, 'sine', 0.12); tone(784, 784, 0.18, 'sine', 0.12); },
  };
}
