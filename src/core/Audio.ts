/** Every sound is synthesised; there are no audio files. */
const PENTA = [0, 2, 4, 7, 9];
const hz = (semi: number): number => 523.25 * 2 ** (semi / 12);

export class Audio {
  private ac: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private motor: { g: GainNode; o: OscillatorNode } | null = null;
  private lastHit = 0;
  private beat = 0;
  private nextBeat = 0;
  /** reasons to be silent: user setting, portal setting, ad, hidden tab */
  private mutes = new Set<string>();

  /** Call from a user gesture. */
  unlock(): void {
    if (this.ac) {
      if (this.ac.state === 'suspended' && !this.mutes.has('hidden')) void this.ac.resume();
      return;
    }
    try {
      const ac = new AudioContext();
      this.ac = ac;
      this.master = ac.createGain();
      const comp = ac.createDynamicsCompressor();
      this.master.connect(comp).connect(ac.destination);
      this.music = ac.createGain();
      this.music.gain.value = 0.16;
      this.music.connect(this.master);
      this.noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.applyMute();
    } catch {
      this.ac = null;
    }
  }

  mute(reason: string, on: boolean): void {
    if (on) this.mutes.add(reason);
    else this.mutes.delete(reason);
    this.applyMute();
    if (reason === 'hidden' && this.ac) void (on ? this.ac.suspend() : this.ac.resume());
  }
  get silent(): boolean {
    return this.mutes.size > 0;
  }
  private applyMute(): void {
    if (this.ac) this.master.gain.setTargetAtTime(this.silent ? 0 : 0.8, this.ac.currentTime, 0.02);
  }

  private tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, slide = 0, out?: AudioNode): void {
    const ac = this.ac;
    if (!ac || (this.silent && !out)) return;
    const t = ac.currentTime + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out ?? this.master);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  private noise(dur: number, vol: number, freq: number, q = 1, at = 0, type: BiquadFilterType = 'bandpass'): void {
    const ac = this.ac;
    if (!ac || this.silent) return;
    const t = ac.currentTime + at;
    const s = ac.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 0.8, dur + 0.05);
  }

  /** Marble contact: pitch +-8 %, volume +-15 %, rate limited. */
  hit(surface: string, v: number): void {
    const now = performance.now();
    if (!this.ac || now - this.lastHit < 22) return;
    this.lastHit = now;
    const p = 0.92 + Math.random() * 0.16;
    const vol = Math.min(1, v / 520) * (0.85 + Math.random() * 0.3);
    if (surface === 'glass' || surface === 'gate') this.tone(2100 * p, 0.07, 0.06 * vol);
    else if (surface === 'marble') this.tone(1700 * p, 0.04, 0.045 * vol, 'triangle');
    else if (surface === 'bumper') {
      this.tone(660 * p, 0.14, 0.12, 'triangle', 0, 990 * p);
    } else if (surface === 'tramp') this.tone(220 * p, 0.22, 0.14, 'sine', 0, 520 * p);
    else {
      this.noise(0.05, 0.2 * vol, 1100 * p, 3);
      this.tone(430 * p, 0.05, 0.07 * vol, 'triangle');
    }
  }
  /** Rising pentatonic; each combo level lifts the key by two semitones. */
  sorted(combo: number): void {
    const n = combo - 1;
    const semi = PENTA[n % 5] + Math.min(5, Math.floor(n / 5)) * 2;
    this.tone(hz(semi), 0.26, 0.12);
    this.tone(hz(semi + 12), 0.16, 0.04, 'triangle');
  }
  ring(): void {
    for (const [f, v] of [[1, 0.12], [2.76, 0.06], [5.4, 0.03]]) this.tone(784 * f, 0.9, v);
  }
  wrong(): void {
    this.tone(196, 0.13, 0.09, 'triangle', 0, 130);
  }
  pick(): void {
    this.tone(520, 0.06, 0.09, 'triangle', 0, 760);
  }
  place(): void {
    this.noise(0.07, 0.35, 700, 2);
    this.tone(180, 0.1, 0.2, 'triangle', 0, 110);
  }
  turn(): void {
    this.noise(0.025, 0.28, 2600, 4);
    this.noise(0.025, 0.2, 2000, 4, 0.045);
  }
  deny(): void {
    this.tone(170, 0.12, 0.11, 'square', 0, 120);
  }
  click(): void {
    this.noise(0.03, 0.25, 1800, 2);
    this.tone(600, 0.05, 0.07, 'triangle');
  }
  coin(): void {
    this.tone(988, 0.08, 0.08, 'square');
    this.tone(1319, 0.25, 0.08, 'square', 0.07);
  }
  pour(): void {
    this.tone(140, 0.4, 0.2, 'sawtooth', 0, 300);
    this.ring();
  }
  star(i: number): void {
    this.tone(hz([0, 4, 7][i]), 0.45, 0.16, 'triangle');
    this.tone(hz([12, 16, 19][i]), 0.5, 0.07);
  }
  save(): void {
    [0, 4, 7, 12].forEach((s, i) => this.tone(hz(s), 0.3, 0.13, 'triangle', i * 0.05));
    this.noise(0.14, 0.4, 300, 1);
  }
  heart(): void {
    this.tone(70, 0.13, 0.4, 'sine', 0, 45);
    this.tone(62, 0.15, 0.3, 'sine', 0.17, 40);
  }
  perfect(): void {
    [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => this.tone(hz(s), 0.6, 0.11, 'triangle', i * 0.075));
  }
  /** "Ppu-ung" */
  fail(): void {
    const ac = this.ac;
    if (!ac || this.silent) return;
    this.tone(330, 0.95, 0.24, 'sawtooth', 0, 58);
    this.tone(325, 0.95, 0.2, 'sine', 0, 55);
    this.noise(0.5, 0.25, 240, 0.8, 0.35, 'lowpass');
    for (let i = 0; i < 12; i++) this.tone(900 + Math.random() * 900, 0.05, 0.04, 'triangle', 0.3 + i * 0.05);
  }

  motorOn(on: boolean): void {
    const ac = this.ac;
    if (!ac) return;
    if (on && !this.motor) {
      const o = ac.createOscillator();
      const f = ac.createBiquadFilter();
      const g = ac.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 60;
      f.type = 'lowpass';
      f.frequency.value = 170;
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.055, ac.currentTime, 0.2);
      o.connect(f).connect(g).connect(this.master);
      o.start();
      this.motor = { g, o };
    } else if (!on && this.motor) {
      this.motor.g.gain.setTargetAtTime(0, ac.currentTime, 0.12);
      this.motor.o.stop(ac.currentTime + 0.8);
      this.motor = null;
    }
  }

  /** A slow music box in C major, scheduled a little ahead of time. Call every frame. */
  tickMusic(): void {
    const ac = this.ac;
    if (!ac || this.silent || ac.state !== 'running') return;
    if (this.nextBeat < ac.currentTime - 0.5) this.nextBeat = ac.currentTime + 0.1;
    while (this.nextBeat < ac.currentTime + 0.25) {
      const at = this.nextBeat - ac.currentTime;
      const chord = [[0, 4, 7], [-3, 0, 4], [5, 9, 12], [-5, 2, 7]][Math.floor(this.beat / 8) % 4];
      const step = this.beat % 8;
      if (step === 0) this.tone(hz(chord[0] - 24), 1.5, 0.5, 'triangle', at, 0, this.music);
      if (step === 4) this.tone(hz(chord[2] - 24), 1.1, 0.35, 'triangle', at, 0, this.music);
      // a fixed hash keeps the tune irregular but repeatable
      const h = (Math.imul(this.beat % 64, 2654435761) >>> 24) % 8;
      if (h < 5) this.tone(hz(chord[h % 3] + (h > 2 ? 12 : 0)), 0.7, 0.3, 'sine', at, 0, this.music);
      this.beat++;
      this.nextBeat += 0.29;
    }
  }
}
