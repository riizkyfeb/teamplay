/**
 * Offline-first Web Audio API sound effects synthesizer.
 * Requires no external audio assets and respects user Sound & Volume settings.
 */

class SoundService {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.7;

  public configure(enabled: boolean, volumePercent: number) {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volumePercent / 100));
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.01) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainScale = 0.25,
    startOffset = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    const peak = Math.max(0.001, gainScale * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public click() {
    this.tone(520, 0.055, 'sine', 0.14, 0, 680);
  }

  public cardFlip() {
    this.tone(320, 0.12, 'triangle', 0.18, 0, 640);
    this.tone(640, 0.14, 'sine', 0.1, 0.06, 880);
  }

  public wheelTick(pitchFactor = 1) {
    this.tone(420 * pitchFactor, 0.04, 'triangle', 0.16, 0, 260 * pitchFactor);
  }

  public timerTick() {
    this.tone(760, 0.05, 'sine', 0.12);
  }

  public timerEnd() {
    this.tone(587.33, 0.18, 'triangle', 0.25, 0);
    this.tone(587.33, 0.18, 'triangle', 0.25, 0.22);
    this.tone(880, 0.42, 'sine', 0.28, 0.44);
  }

  public reveal() {
    this.tone(392, 0.16, 'sine', 0.2, 0);
    this.tone(523.25, 0.28, 'triangle', 0.22, 0.09);
  }

  public nightBell() {
    this.tone(220, 0.9, 'sine', 0.24, 0, 196);
    this.tone(330, 0.6, 'triangle', 0.1, 0.05, 293);
  }

  public dayChime() {
    this.tone(440, 0.2, 'sine', 0.18, 0);
    this.tone(554.37, 0.22, 'sine', 0.18, 0.14);
    this.tone(659.25, 0.35, 'triangle', 0.22, 0.28);
  }

  public victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, idx === 3 ? 0.55 : 0.18, 'triangle', 0.22, idx * 0.11);
    });
  }

  public danger() {
    this.tone(260, 0.2, 'sawtooth', 0.1, 0, 180);
    this.tone(190, 0.25, 'sawtooth', 0.08, 0.16, 130);
  }
}

export const sound = new SoundService();
