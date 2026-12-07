import { RNG } from './rng.js';

// Synthesised sound: every effect is built with the Web Audio API, no audio
// files. The engine stays silent until the first user gesture (browser policy)
// and never makes a network request. Noise comes from a seeded RNG, never
// Math.random, so the game holds no unseeded randomness anywhere.

const noiseRng = new RNG(987654321);

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.crowdGain = null;
    this.crowdStarted = false;
  }

  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    } catch {
      return false;
    }
    return true;
  }

  resume() {
    if (this.ensure() && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.startCrowd();
  }

  setMuted(m) { this.muted = m; }

  // A short tone burst: frequency slide, gain envelope.
  tone(freqFrom, freqTo, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* audio is decoration; never break the game */ }
  }

  // Filtered noise burst (crowd roar / kick thump).
  noise(dur, filterFreq, vol, type = 'bandpass') {
    if (!this.ctx || this.muted) return;
    try {
      const t = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = noiseRng.next() * 2 - 1;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filter = this.ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = filterFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(g).connect(this.ctx.destination);
      src.start(t);
    } catch { /* ignore */ }
  }

  // Low crowd bed that loops under play.
  startCrowd() {
    if (!this.ctx || this.crowdStarted || this.muted) return;
    try {
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = last * 0.98 + (noiseRng.next() * 2 - 1) * 0.02;
        data[i] = last * 3;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      this.crowdGain = this.ctx.createGain();
      this.crowdGain.gain.value = 0.05;
      src.connect(filter).connect(this.crowdGain).connect(this.ctx.destination);
      src.start();
      this.crowdStarted = true;
    } catch { /* ignore */ }
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'kick':
        this.tone(160, 60, 0.12, 'sine', 0.5);
        this.noise(0.08, 900, 0.25);
        break;
      case 'whistle':
        this.tone(2350, 2350, 0.16, 'square', 0.12);
        this.tone(2350, 2100, 0.28, 'square', 0.12);
        break;
      case 'goal':
        this.noise(1.6, 700, 0.5);
        this.tone(523, 784, 0.5, 'triangle', 0.2);
        break;
      case 'save':
        this.noise(0.5, 500, 0.4);
        this.tone(392, 523, 0.25, 'triangle', 0.18);
        break;
      case 'click':
        this.tone(880, 660, 0.06, 'sine', 0.15);
        break;
      default:
        break;
    }
  }
}
