"use client";

/**
 * Lightweight zero-asset Web Audio engine for Doodledo Child App.
 * Generates a warm, cozy marimba/kalimba storybook BGM loop and playful SFX,
 * while automatically ducking/pausing whenever TTS or the microphone is active.
 */

const MUTE_STORAGE_KEY = "doodledo_sound_muted";

// Gentle C-major pentatonic storybook melody (frequencies in Hz, 0 = rest)
const MELODY_NOTES = [
  523.25, 659.25, 783.99, 659.25, // C5 E5 G5 E5
  587.33, 659.25, 523.25, 0,      // D5 E5 C5 -
  440.0, 523.25, 659.25, 523.25,  // A4 C5 E5 C5
  587.33, 523.25, 440.0, 0,       // D5 C5 A4 -
  523.25, 659.25, 783.99, 880.0,  // C5 E5 G5 A5
  783.99, 659.25, 587.33, 0,      // G5 E5 D5 -
  659.25, 587.33, 523.25, 440.0,  // E5 D5 C5 A4
  523.25, 0, 523.25, 0,           // C5 - C5 -
];

const STEP_MS = 340; // ~88 BPM eighth-note feel: calm & kid-friendly

class DoodledoSoundEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopTimer: number | null = null;
  private stepIdx = 0;

  private unlocked = false;
  private muted = false;
  private inChildArea = false;
  private micActiveCount = 0;
  private ttsActiveCount = 0;
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window !== "undefined") {
      try {
        this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === "1";
      } catch {
        this.muted = false;
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.055;
      this.bgmGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.16;
      this.sfxGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean) {
    this.muted = next;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
    }
    this.syncBgmPlayback();
    this.notify();
  }

  toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playTap();
    }
    return this.muted;
  }

  unlock() {
    this.unlocked = true;
    this.ensureContext();
    this.syncBgmPlayback();
  }

  setInChildArea(active: boolean) {
    this.inChildArea = active;
    if (!active) {
      this.stopLoop();
    } else {
      this.syncBgmPlayback();
    }
  }

  setMicActive(active: boolean) {
    this.micActiveCount = Math.max(0, this.micActiveCount + (active ? 1 : -1));
    this.syncBgmPlayback();
  }

  setTtsActive(active: boolean) {
    this.ttsActiveCount = Math.max(0, this.ttsActiveCount + (active ? 1 : -1));
    this.syncBgmPlayback();
  }

  private shouldPlayBgm(): boolean {
    return (
      this.unlocked &&
      this.inChildArea &&
      !this.muted &&
      this.micActiveCount === 0 &&
      this.ttsActiveCount === 0
    );
  }

  private syncBgmPlayback() {
    if (this.shouldPlayBgm()) {
      this.startLoop();
    } else {
      this.stopLoop();
    }
  }

  private playMarimbaNote(freq: number, durationSec = 0.28, volume = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !this.bgmGain || freq <= 0) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    // Subtle soft octave harmonic for warm kalimba/marimba timbre
    harm.type = "triangle";
    harm.frequency.setValueAtTime(freq * 2, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.18, now);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.55 * volume, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    harm.connect(harmGain);
    harmGain.connect(env);
    env.connect(this.bgmGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + durationSec + 0.02);
    harm.stop(now + durationSec + 0.02);
  }

  private startLoop() {
    if (this.loopTimer !== null || typeof window === "undefined") return;
    this.loopTimer = window.setInterval(() => {
      if (!this.shouldPlayBgm()) {
        this.stopLoop();
        return;
      }
      const freq = MELODY_NOTES[this.stepIdx % MELODY_NOTES.length];
      if (freq > 0) {
        this.playMarimbaNote(freq, 0.3, 0.85);
      }
      // Soft bass root note every 4 steps
      if (this.stepIdx % 4 === 0) {
        const bass = this.stepIdx % 16 === 8 ? 220.0 : 261.63; // A3 / C4
        this.playMarimbaNote(bass, 0.55, 0.45);
      }
      this.stepIdx = (this.stepIdx + 1) % MELODY_NOTES.length;
    }, STEP_MS);
  }

  private stopLoop() {
    if (this.loopTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType = "sine",
    gainLevel = 0.45,
    delaySec = 0,
  ) {
    if (this.muted || this.micActiveCount > 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, now + durationSec);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainLevel, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  /** Soft wooden button pop */
  playTap() {
    this.playTone(460, 640, 0.055, "sine", 0.3);
  }

  /** Crisp camera shutter click */
  playShutter() {
    this.playTone(900, 320, 0.045, "triangle", 0.4);
    this.playTone(1200, 500, 0.035, "sine", 0.25, 0.04);
  }

  /** Cheerful chime for reading pass or mastered word */
  playSuccess() {
    this.playTone(523.25, 523.25, 0.14, "sine", 0.45, 0);
    this.playTone(659.25, 659.25, 0.14, "sine", 0.45, 0.09);
    this.playTone(783.99, 783.99, 0.22, "sine", 0.5, 0.18);
  }

  /** Soft encouraging boing when not matched yet */
  playGentleRetry() {
    this.playTone(392, 311, 0.18, "triangle", 0.35, 0);
  }

  /** Bright fanfare for Ketemu! and Semua kata sudah bisa! */
  playCelebration() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.2, "triangle", 0.45, idx * 0.09);
    });
  }
}

export const soundEngine = new DoodledoSoundEngine();
