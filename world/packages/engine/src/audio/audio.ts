/**
 * @purpose Fully synthesized WebAudio soundscape and effects — no audio files.
 */

export type Sfx = "swing" | "hit" | "shard" | "dash" | "heal" | "ultimate" | "hurt" | "ui" | "quest" | "jump" | "die";

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private water!: GainNode;
  private wind!: GainNode;
  private noise!: AudioBuffer;
  private timers: number[] = [];
  private chord = 0;
  muted = false;
  volume = 0.6;
  night = false;
  raining = false;

  /** Must be called from a user gesture. Safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      this.ctx = new Ctor();
    } catch {
      return;
    }
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      data[i] = last;
    }
    this.wind = this.bed("lowpass", 380, 0.09);
    this.water = this.bed("bandpass", 1100, 0);
    this.timers.push(window.setInterval(() => this.pad(), 7800));
    this.timers.push(window.setInterval(() => this.wildlife(), 1900));
    this.pad();
  }

  private bed(type: BiquadFilterType, freq: number, level: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.value = level;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return gain;
  }

  private tone(freq: number, dur: number, level: number, type: OscillatorType = "sine", delay = 0, slideTo?: number, attack = 0.01) {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private pad() {
    // D dorian progression: Dm – C – G – Am
    const chords = [
      [146.8, 220, 293.7, 349.2],
      [130.8, 196, 261.6, 329.6],
      [98, 196, 246.9, 293.7],
      [110, 220, 261.6, 329.6],
    ];
    const notes = chords[this.chord++ % chords.length];
    notes.forEach((f) => {
      this.tone(f, 8.5, 0.028, "triangle", 0, undefined, 2.5);
      this.tone(f * 1.004, 8.5, 0.018, "sine", 0.1, undefined, 3);
    });
    const melody = [587.3, 659.3, 698.5, 880, 784];
    if (Math.random() < 0.7) {
      for (let i = 0; i < 3; i++) {
        this.tone(melody[Math.floor(Math.random() * melody.length)], 1.8, 0.022, "sine", 1.5 + i * 0.9, undefined, 0.08);
      }
    }
  }

  private wildlife() {
    if (this.raining || Math.random() > 0.55) return;
    if (this.night) {
      for (let i = 0; i < 5; i++) this.tone(4200, 0.04, 0.012, "sine", i * 0.07);
    } else {
      const base = 2200 + Math.random() * 1600;
      for (let i = 0; i < 3; i++) this.tone(base, 0.11, 0.018, "sine", i * 0.13, base * (1.15 + Math.random() * 0.3));
    }
  }

  /** 0 (far) – 1 (at the water). */
  setWaterProximity(amount: number) {
    this.water?.gain.setTargetAtTime((this.raining ? 0.12 : 0) + amount * 0.16, this.ctx!.currentTime, 0.3);
  }

  setVolume(v: number) {
    this.volume = v;
    this.apply();
  }

  setMuted(m: boolean) {
    this.muted = m;
    this.apply();
  }

  private apply() {
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    if (this.wind) this.wind.gain.value = 0.09;
  }

  play(sfx: Sfx) {
    switch (sfx) {
      case "swing": this.tone(520, 0.16, 0.09, "sawtooth", 0, 140); break;
      case "hit": this.tone(180, 0.18, 0.18, "square", 0, 60); break;
      case "shard": [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.5, 0.09, "sine", i * 0.07)); break;
      case "dash": this.tone(200, 0.25, 0.1, "triangle", 0, 900); break;
      case "heal": [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.9, 0.07, "sine", i * 0.1)); break;
      case "ultimate": this.tone(80, 1.4, 0.28, "sawtooth", 0, 40); [440, 554, 659, 880].forEach((f, i) => this.tone(f, 1.6, 0.08, "triangle", i * 0.05)); break;
      case "hurt": this.tone(140, 0.3, 0.16, "sawtooth", 0, 70); break;
      case "ui": this.tone(940, 0.07, 0.05, "sine"); break;
      case "quest": [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.8, 0.09, "triangle", i * 0.12)); break;
      case "jump": this.tone(260, 0.14, 0.05, "sine", 0, 420); break;
      case "die": this.tone(330, 0.9, 0.1, "sawtooth", 0, 55); break;
    }
  }

  dispose() {
    this.timers.forEach(clearInterval);
    void this.ctx?.close();
    this.ctx = null;
  }
}
