// Sound effects, synthesised with WebAudio only: no audio files, no
// network. Created lazily on the first user gesture (browsers block audio
// before one); every method is a no-op while muted or before that.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noiseBuf = null;
    this.slideNodes = null;
    this.sweepNodes = null;
  }

  // Call from a user gesture (Play button, first throw).
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  setMuted(muted) {
    this.muted = muted;
    if (muted) {
      this.slideStop();
      this.sweepStop();
    }
  }

  _noiseLoop(filterType, freq, gain) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start();
    return { src, filter, gain: g };
  }

  // Sliding whoosh, follows the moving stone's speed.
  slideStart() {
    if (!this.ctx || this.muted || this.slideNodes) return;
    this.slideNodes = this._noiseLoop('lowpass', 900, 0.0);
  }

  slideSetSpeed(speed01) {
    if (!this.slideNodes) return;
    const t = this.ctx.currentTime;
    this.slideNodes.gain.gain.setTargetAtTime(this.muted ? 0 : 0.02 + speed01 * 0.1, t, 0.1);
    this.slideNodes.filter.frequency.setTargetAtTime(500 + speed01 * 1200, t, 0.1);
  }

  slideStop() {
    if (!this.slideNodes) return;
    const nodes = this.slideNodes;
    this.slideNodes = null;
    try {
      nodes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      nodes.src.stop(this.ctx.currentTime + 0.2);
    } catch {
      // already stopped
    }
  }

  // Sweeping swish, while the S key or mouse button is held.
  sweepStart() {
    if (!this.ctx || this.muted || this.sweepNodes) return;
    this.sweepNodes = this._noiseLoop('bandpass', 2400, 0.05);
  }

  sweepStop() {
    if (!this.sweepNodes) return;
    const nodes = this.sweepNodes;
    this.sweepNodes = null;
    try {
      nodes.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      nodes.src.stop(this.ctx.currentTime + 0.2);
    } catch {
      // already stopped
    }
  }

  // Collision click; intensity 0..1 from the impact speed.
  click(intensity) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const vol = Math.min(0.5, 0.08 + intensity * 0.4);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t, Math.random() * 0.5, 0.1);
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 190 + intensity * 60;
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(vol * 0.7, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  // Two-note chime when an end is scored.
  chime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [659.25, 880].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = this.ctx.createGain();
      const start = t + i * 0.16;
      g.gain.setValueAtTime(0, start);
      g.gain.linearRampToValueAtTime(0.22, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.55);
    });
  }

  // Tiny UI blip for buttons.
  blip() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 520;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.09);
  }
}
