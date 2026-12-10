/**
 * 100% Procedural Web Audio API cozy Pokopia marimba score & Pixar cartoon foley engine.
 * Zero external audio files. Starts cleanly muted until user opts in.
 */

export class CinemaAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = false;
  private lastBeatIndex = -1;

  // Cheerful pentatonic marimba waltz melody in F major (cozy sunny toy-box vibe)
  private readonly melodyNotes = [
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    659.25, // E5
    587.33, // D5
    698.46, // F5
    880.0,  // A5
    783.99, // G5
    659.25, // E5
    587.33, // D5
    523.25, // C5
    698.46, // F5
    659.25, // E5
    587.33, // D5
    440.0,  // A4
  ];

  private readonly bassNotes = [
    174.61, // F3
    220.0,  // A3
    261.63, // C4
    196.0,  // G3
  ];

  public setEnabled(on: boolean): void {
    this.enabled = on;
    if (on) {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  /** Called from the film clock to step the gentle marimba score in sync with playback */
  public syncScore(filmTime: number, isPlaying: boolean): void {
    if (!this.enabled || !isPlaying || !this.ctx || this.ctx.state !== 'running') return;

    const beatIndex = Math.floor(filmTime * 2.4);
    if (beatIndex === this.lastBeatIndex) return;
    this.lastBeatIndex = beatIndex;

    const note = this.melodyNotes[beatIndex % this.melodyNotes.length];
    this.playMarimbaNote(note, 0.055, 0.34);

    if (beatIndex % 4 === 0) {
      const bass = this.bassNotes[(beatIndex / 4) % this.bassNotes.length];
      this.playMarimbaNote(bass, 0.045, 0.55);
    }
  }

  /** Plays synchronized slapstick cartoon foley effects */
  public playFoley(kind: 'pop' | 'boing' | 'bonk' | 'sparkle' | 'confetti'): void {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (kind === 'boing') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.28);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.34);
    } else if (kind === 'pop') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (kind === 'bonk') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.18);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } else {
      // Sparkle or confetti arpeggio chime
      const chord = kind === 'confetti' ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 880.0, 1174.66];
      chord.forEach((freq, i) => {
        this.playMarimbaNote(freq, 0.075, 0.42, i * 0.055);
      });
    }
  }

  private playMarimbaNote(freq: number, volume: number, duration: number, delay = 0): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
