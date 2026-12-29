// Tiny WebAudio synth: no audio files, everything is generated.
let ctx = null, muted = false;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
  if (muted) return; const a = ac(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol = 0.08, freq = 1200) {
  if (muted) return; const a = ac(); if (!a) return;
  const n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination); src.start();
}
export const sfx = {
  throwStone() { noise(0.5, 0.1, 700); tone(220, 0.35, 'sine', 0.05, 160); },
  clack(power = 1) { tone(1400 + power * 600, 0.09, 'square', 0.05 + power * 0.05); noise(0.06, 0.06, 2600); },
  sweep() { noise(0.16, 0.045, 1800 + Math.random() * 700); },
  freeze() { tone(880, 0.25, 'sine', 0.08, 440); tone(1320, 0.3, 'sine', 0.05, 220); },
  melt() { tone(520, 0.45, 'sine', 0.09, -380); noise(0.4, 0.06, 500); },
  score() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.1), i * 95)); },
  lose() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.09), i * 120)); },
  click() { tone(740, 0.07, 'triangle', 0.06); },
  toggleMute() { muted = !muted; return muted; },
  get muted() { return muted; },
};
