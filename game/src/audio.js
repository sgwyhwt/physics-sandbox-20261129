// Crashyard sound: everything is synthesised with WebAudio, so the game
// ships no audio files and makes no network request. Each effect is a
// short burst of filtered noise or a falling oscillator.

export function makeAudio() {
  let ctx = null;
  let muted = false;
  function ensure() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function noiseBurst(duration, filterFreq, gainValue) {
    const ac = ensure();
    if (!ac || muted) return;
    const len = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ac.createBufferSource();
    src.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = filterFreq;
    const gain = ac.createGain();
    gain.gain.value = gainValue;
    src.connect(filter); filter.connect(gain); gain.connect(ac.destination);
    src.start();
  }
  function tone(freqFrom, freqTo, duration, gainValue, type) {
    const ac = ensure();
    if (!ac || muted) return;
    const osc = ac.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freqFrom, ac.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), ac.currentTime + duration);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(gainValue, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.connect(gain); gain.connect(ac.destination);
    osc.start(); osc.stop(ac.currentTime + duration);
  }
  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    thud(strength) { noiseBurst(0.09, 320, Math.min(0.4, 0.08 + strength * 0.001)); },
    snap() { noiseBurst(0.07, 1800, 0.25); tone(900, 240, 0.08, 0.12, 'square'); },
    pop() { tone(520, 980, 0.09, 0.18, 'sine'); },
    boom() { noiseBurst(0.5, 220, 0.6); tone(120, 32, 0.5, 0.4, 'sine'); },
    click() { tone(1200, 900, 0.04, 0.08, 'square'); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f, 0.22, 0.16, 'triangle'), i * 110)); },
    whoosh() { noiseBurst(0.25, 900, 0.15); },
  };
}
