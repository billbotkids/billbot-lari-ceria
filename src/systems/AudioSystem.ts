/**
 * Synthesized Web Audio API upbeat kids marimba/chiptune BGM + tactile Astro Bot SFX
 * + Indonesian Web Speech API (TTS) narration for quiz questions & praise.
 * Unlocks safely on first user gesture and never throws in headless browsers.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private muted = false;
  private voiceEnabled = true;

  private readonly melody = [
    523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880.0, 783.99,
    523.25, 783.99, 659.25, 523.25, 587.33, 659.25, 783.99, 1046.5,
  ];
  private readonly bass = [261.63, 261.63, 293.66, 293.66, 329.63, 329.63, 392.0, 261.63];

  get isMuted(): boolean {
    return this.muted;
  }

  get isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore in restricted environments
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
    if (muted) this.stopSpeech();
  }

  setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) this.stopSpeech();
  }

  startMusic(): void {
    if (this.musicTimer !== null) return;
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const mFreq = this.melody[this.musicStep % this.melody.length];
      this.playTone(mFreq, 'triangle', 0.14, 0.11, now);
      if (this.musicStep % 2 === 0) {
        const bFreq = this.bass[Math.floor(this.musicStep / 2) % this.bass.length];
        this.playTone(bFreq, 'sine', 0.22, 0.09, now);
      }
      this.musicStep += 1;
    }, 240);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playTone(freq: number, type: OscillatorType, dur: number, vol: number, startTime?: number, endFreq?: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t0 = startTime ?? this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playJump(): void {
    this.playTone(320, 'sine', 0.18, 0.24, undefined, 760);
  }

  playDuck(): void {
    // Sleek playful power-slide whoosh
    const t = this.ctx?.currentTime ?? 0;
    this.playTone(620, 'triangle', 0.22, 0.16, t, 210);
    this.playTone(940, 'sine', 0.14, 0.08, t + 0.04, 420);
  }

  playLane(): void {
    this.playTone(540, 'sine', 0.08, 0.12, undefined, 680);
  }

  playStar(combo = 0): void {
    const pitch = Math.min(1.5, 1 + combo * 0.05);
    this.playTone(660 * pitch, 'triangle', 0.1, 0.2);
    this.playTone(990 * pitch, 'sine', 0.18, 0.22, (this.ctx?.currentTime ?? 0) + 0.05);
  }

  playBoost(): void {
    this.playTone(390, 'sawtooth', 0.26, 0.12, undefined, 1180);
  }

  playHit(): void {
    this.playTone(220, 'square', 0.22, 0.16, undefined, 90);
  }

  playQuizAppear(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(523.25, 'triangle', 0.15, 0.22, t);
    this.playTone(659.25, 'triangle', 0.15, 0.22, t + 0.12);
    this.playTone(783.99, 'triangle', 0.25, 0.24, t + 0.24);
  }

  playQuizCorrect(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 'triangle', 0.22, 0.24, t + i * 0.085));
  }

  playQuizWrong(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(311, 'sine', 0.2, 0.18, t, 240);
    this.playTone(240, 'sine', 0.28, 0.18, t + 0.16, 185);
  }

  playVictory(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, 'triangle', i === 5 ? 0.55 : 0.16, 0.24, t + i * 0.13);
    });
  }

  speak(text: string): void {
    if (this.muted || !this.voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'id-ID';
      utter.rate = 0.98;
      utter.pitch = 1.12;
      window.speechSynthesis.speak(utter);
    } catch {
      // Gracefully ignore in unsupported browsers
    }
  }

  stopSpeech(): void {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }
  }

  dispose(): void {
    this.stopMusic();
    this.stopSpeech();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
