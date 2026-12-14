// Ember Tide Tactics — tiny WebAudio synth: no audio files, every sound is a
// few oscillators. Muted until the first user gesture creates the context.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const amp = ac.createGain();
  amp.gain.value = gain;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noiseBurst(0.05, 0.03); },
  confirm() { tone(523, 0.09, 'triangle', 0.08); tone(784, 0.12, 'triangle', 0.08, null, 0.07); },
  cancel() { tone(392, 0.09, 'triangle', 0.06, 330); },
  swing() { noiseBurst(0.14, 0.08); tone(220, 0.14, 'sawtooth', 0.04, 90); },
  hit() { noiseBurst(0.16, 0.14); tone(140, 0.18, 'square', 0.08, 70); },
  crit() { noiseBurst(0.22, 0.16); tone(880, 0.2, 'square', 0.07, 1320); tone(110, 0.25, 'square', 0.1, 55, 0.02); },
  miss() { tone(980, 0.16, 'sine', 0.05, 520); },
  heal() { tone(659, 0.16, 'sine', 0.08); tone(880, 0.2, 'sine', 0.08, null, 0.1); tone(1318, 0.24, 'sine', 0.06, null, 0.2); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.09, null, i * 0.09)); },
  death() { tone(330, 0.4, 'sawtooth', 0.07, 82); noiseBurst(0.3, 0.08, 0.05); },
  phase() { tone(440, 0.14, 'triangle', 0.08); tone(440, 0.14, 'triangle', 0.08, null, 0.16); },
  victory() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, null, i * 0.18)); },
};
