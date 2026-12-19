import type { GardenAudioScale } from './asciiGarden';

const SCALES: Record<GardenAudioScale, readonly number[]> = {
  majorPent: [
    146.83, 164.81, 185.0, 220.0, 246.94, 293.66, 329.63, 369.99, 440.0, 493.88, 587.33, 659.25,
    739.99, 880.0,
  ],
  hirajoshi: [
    146.83, 164.81, 174.61, 220.0, 233.08, 293.66, 329.63, 349.23, 440.0, 466.16, 587.33, 659.25,
    698.46, 880.0,
  ],
  minorPent: [
    130.81, 155.56, 174.61, 196.0, 233.08, 261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 622.25,
    698.46, 783.99,
  ],
};

/**
 * Optional procedural Web Audio ambiance engine (100% built-in, off until user enables).
 * Synthesizes soft breeze, warm drone pad, subtle growth plucks, and wind chimes.
 */
export class GardenSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter1: BiquadFilterNode | null = null;
  private windFilter2: BiquadFilterNode | null = null;
  private padGain: GainNode | null = null;
  private padOscs: Array<{ osc: OscillatorNode; ratio: number }> = [];
  private noiseSource: AudioBufferSourceNode | null = null;

  private enabled = false;
  private volume = 0.55;
  private currentScale: GardenAudioScale = 'hirajoshi';
  private currentPadRoot = 146.83;
  private lastChimeTime = 0;
  private lastGustTime = 0;

  isEnabled(): boolean {
    return this.enabled;
  }

  setThemeAudio(scale: GardenAudioScale, padRoot: number): void {
    this.currentScale = scale;
    this.currentPadRoot = padRoot;
    if (!this.ctx || !this.padOscs.length) return;
    const now = this.ctx.currentTime;
    this.padOscs.forEach(({ osc, ratio }) => {
      osc.frequency.setTargetAtTime(padRoot * ratio, now, 1.2);
    });
  }

  toggle(scale: GardenAudioScale, padRoot: number): boolean {
    this.currentScale = scale;
    this.currentPadRoot = padRoot;
    if (!this.enabled) {
      this.init();
      this.enabled = true;
      if (this.ctx && this.masterGain) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.25);
        this.padGain?.gain.setTargetAtTime(0.028, this.ctx.currentTime, 0.6);
      }
      this.setThemeAudio(scale, padRoot);
      this.playGustWhoosh(0);
    } else {
      this.enabled = false;
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.2);
      }
    }
    return this.enabled;
  }

  private init(): void {
    if (this.ctx) return;
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.34;
      const delay1 = this.ctx.createDelay(1.0);
      delay1.delayTime.value = 0.29;
      const delay2 = this.ctx.createDelay(1.0);
      delay2.delayTime.value = 0.43;
      const fb1 = this.ctx.createGain();
      fb1.gain.value = 0.36;
      const fb2 = this.ctx.createGain();
      fb2.gain.value = 0.32;
      const damp = this.ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 2400;

      this.reverbSend.connect(delay1);
      this.reverbSend.connect(delay2);
      delay1.connect(damp);
      delay2.connect(damp);
      damp.connect(this.masterGain);
      delay1.connect(fb1);
      fb1.connect(delay2);
      delay2.connect(fb2);
      fb2.connect(delay1);

      const noise = this.ctx.createBufferSource();
      noise.buffer = this.createPinkNoiseBuffer(4);
      noise.loop = true;
      this.windFilter1 = this.ctx.createBiquadFilter();
      this.windFilter1.type = 'bandpass';
      this.windFilter1.frequency.value = 380;
      this.windFilter1.Q.value = 1.4;
      this.windFilter2 = this.ctx.createBiquadFilter();
      this.windFilter2.type = 'bandpass';
      this.windFilter2.frequency.value = 1150;
      this.windFilter2.Q.value = 2.1;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.02;

      noise.connect(this.windFilter1);
      noise.connect(this.windFilter2);
      this.windFilter1.connect(this.windGain);
      this.windFilter2.connect(this.windGain);
      this.windGain.connect(this.masterGain);
      noise.start();
      this.noiseSource = noise;

      this.padGain = this.ctx.createGain();
      this.padGain.gain.value = 0.028;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.connect(this.padGain);
      this.padGain.connect(this.masterGain);

      const ratios = [1, 1.003, 1.5, 2.002];
      ratios.forEach((ratio, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = this.currentPadRoot * ratio;
        const g = this.ctx.createGain();
        g.gain.value = idx === 3 ? 0.24 : 0.42;
        osc.connect(g);
        g.connect(lp);
        osc.start();
        this.padOscs.push({ osc, ratio });
      });
    } catch {
      this.ctx = null;
    }
  }

  private createPinkNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const bufferSize = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  updateWind(windForce: number, cursorSpeed: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter1 || !this.windFilter2 || !this.enabled) {
      return;
    }
    const now = this.ctx.currentTime;
    const intensity = Math.min(1.5, Math.abs(windForce) * 0.45 + cursorSpeed * 0.015);
    this.windGain.gain.setTargetAtTime(0.018 + intensity * 0.085, now, 0.15);
    this.windFilter1.frequency.setTargetAtTime(280 + intensity * 400, now, 0.18);
    this.windFilter2.frequency.setTargetAtTime(920 + intensity * 1300, now, 0.18);
  }

  playBloomChime(heightNorm: number, panVal = 0): void {
    if (!this.ctx || !this.masterGain || !this.reverbSend || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.14) return;
    this.lastChimeTime = now;

    const scale = SCALES[this.currentScale] ?? SCALES.hirajoshi;
    const baseIdx = Math.floor(scale.length * 0.45 + heightNorm * (scale.length * 0.55));
    const idx = Math.max(0, Math.min(scale.length - 1, baseIdx));
    const freq = scale[idx] * (Math.random() > 0.65 ? 2 : 1);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.65);

    const out = this.createPanner(panVal);
    osc.connect(gain);
    gain.connect(out);
    out.connect(this.masterGain);
    out.connect(this.reverbSend);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  playGustWhoosh(panVal = 0): void {
    if (!this.ctx || !this.masterGain || !this.reverbSend || !this.enabled) return;
    const now = this.ctx.currentTime;
    if (now - this.lastGustTime < 0.25) return;
    this.lastGustTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.createPinkNoiseBuffer(0.9);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 0.28);
    bp.frequency.exponentialRampToValueAtTime(320, now + 0.85);
    bp.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    const out = this.createPanner(panVal);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(out);
    out.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.88);

    const scale = SCALES[this.currentScale] ?? SCALES.hirajoshi;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.065;
      const freq = scale[Math.min(scale.length - 1, 6 + i * 2)];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.036, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.55);
      const pOut = this.createPanner(Math.max(-0.8, Math.min(0.8, panVal + (i - 1.5) * 0.22)));
      osc.connect(g);
      g.connect(pOut);
      pOut.connect(this.masterGain);
      pOut.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 0.58);
    }
  }

  private createPanner(panVal: number): AudioNode {
    if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-0.9, Math.min(0.9, panVal || 0));
      return p;
    }
    return this.ctx!.createGain();
  }

  dispose(): void {
    try {
      this.noiseSource?.stop();
      this.padOscs.forEach(({ osc }) => osc.stop());
      this.ctx?.close().catch(() => {});
    } catch {
      // Ignore already-closed audio nodes
    }
    this.padOscs = [];
    this.noiseSource = null;
    this.ctx = null;
    this.enabled = false;
  }
}
