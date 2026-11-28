import { BGM_PLAYLIST, useAudioStore } from "../stores/useAudioStore.ts";

interface BgmSyncSnapshot {
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  currentTrackIndex: number;
  duckCount: number;
}

// Distinct warm low-pass tactical ambient chord voicings (Hz) for each of the 5 tracks
// Used ONLY as a subtle atmospheric fallback if local MP3 files are missing
const FALLBACK_CHORDS: readonly number[][] = [
  [146.83, 220.0, 261.63, 329.63], // DIMENSIONAL — Dm9 tactical
  [185.0, 220.0, 277.18, 369.99],  // LOCK IT IN — F#m tense
  [130.81, 196.0, 233.08, 311.13], // NIGHTFALL — Cm9 dark broadcast
  [110.0, 164.81, 220.0, 261.63],  // CLIMB — Am heroic fifths
  [164.81, 246.94, 293.66, 392.0]  // VISIONS — Em7 calm ambient
];

const DUCK_MULTIPLIER = 0.4;
const RAMP_DURATION_MS = 350;

class BgmEngine {
  private initialized = false;
  private audio: HTMLAudioElement | null = null;
  private loadedTrackIndex = -1;
  private candidateIdx = 0;
  private failedTracks = new Set<number>();

  private unlocked = false;
  private unlockListenersBound = false;

  // Smooth volume ramp state for HTMLAudioElement
  private currentEffectiveVol = 0;
  private targetEffectiveVol = 0;
  private rampRafId: number | null = null;
  private rampStartTs = 0;
  private rampFromVol = 0;

  // Subtle Web Audio ambient fallback synth state
  private synthCtx: AudioContext | null = null;
  private synthMasterGain: GainNode | null = null;
  private synthFilter: BiquadFilterNode | null = null;
  private synthOscs: OscillatorNode[] = [];
  private synthLfo: OscillatorNode | null = null;
  private synthTrackIndex = -1;
  private synthActive = false;

  private lastSnapshot: BgmSyncSnapshot = {
    isPlaying: true,
    volume: 0.2,
    isMuted: false,
    currentTrackIndex: 0,
    duckCount: 0
  };

  init(): void {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;

    const audio = new Audio();
    audio.preload = "auto";
    audio.loop = false;
    audio.volume = 0;

    audio.addEventListener("ended", () => {
      useAudioStore.getState().nextTrack();
    });

    audio.addEventListener("error", () => {
      this.handleAudioError();
    });

    this.audio = audio;
    this.bindGlobalUnlock();
  }

  private bindGlobalUnlock(): void {
    if (this.unlockListenersBound || typeof window === "undefined") return;
    this.unlockListenersBound = true;

    const onFirstInteraction = () => {
      this.unlocked = true;
      useAudioStore.getState().setUnlocked(true);
      window.removeEventListener("pointerdown", onFirstInteraction);
      window.removeEventListener("keydown", onFirstInteraction);
      this.unlockListenersBound = false;
      this.syncState(this.lastSnapshot, false);
    };

    window.addEventListener("pointerdown", onFirstInteraction, { once: true, passive: true });
    window.addEventListener("keydown", onFirstInteraction, { once: true, passive: true });
  }

  private computeTargetVolume(snap: BgmSyncSnapshot): number {
    if (!snap.isPlaying || snap.isMuted || snap.volume <= 0) return 0;
    const duckFactor = snap.duckCount > 0 ? DUCK_MULTIPLIER : 1.0;
    return Math.max(0, Math.min(1, snap.volume * duckFactor));
  }

  private getCandidatesForTrack(trackIndex: number): string[] {
    const track = BGM_PLAYLIST[trackIndex];
    if (!track) return [];
    return track.fallbackSrc && track.fallbackSrc !== track.src
      ? [track.src, track.fallbackSrc]
      : [track.src];
  }

  private loadTrack(trackIndex: number, candidateIndex = 0): void {
    if (!this.audio) return;
    const candidates = this.getCandidatesForTrack(trackIndex);
    if (candidateIndex >= candidates.length) {
      this.failedTracks.add(trackIndex);
      this.loadedTrackIndex = trackIndex;
      this.candidateIdx = candidateIndex;
      useAudioStore.getState().setUsingFallbackSynth(true);
      this.syncFallbackSynth(this.lastSnapshot);
      return;
    }

    this.stopFallbackSynth();
    useAudioStore.getState().setUsingFallbackSynth(false);
    this.loadedTrackIndex = trackIndex;
    this.candidateIdx = candidateIndex;
    this.audio.src = candidates[candidateIndex];
    this.audio.load();
  }

  private handleAudioError(): void {
    if (this.loadedTrackIndex < 0) return;
    const nextCandidate = this.candidateIdx + 1;
    const candidates = this.getCandidatesForTrack(this.loadedTrackIndex);

    if (nextCandidate < candidates.length) {
      this.loadTrack(this.loadedTrackIndex, nextCandidate);
      if (this.unlocked && this.lastSnapshot.isPlaying && this.lastSnapshot.volume > 0) {
        this.attemptAudioPlay();
      }
      return;
    }

    // Both primary and fallback MP3 paths failed -> switch cleanly to subtle ambient synth
    this.failedTracks.add(this.loadedTrackIndex);
    useAudioStore.getState().setUsingFallbackSynth(true);
    this.syncFallbackSynth(this.lastSnapshot);
  }

  private attemptAudioPlay(): void {
    if (!this.audio) return;
    if (this.failedTracks.has(this.loadedTrackIndex)) {
      this.syncFallbackSynth(this.lastSnapshot);
      return;
    }

    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise
        .then(() => {
          this.unlocked = true;
          useAudioStore.getState().setUnlocked(true);
          useAudioStore.getState().setUsingFallbackSynth(false);
        })
        .catch((err: unknown) => {
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError") {
            // Browser blocked autoplay before user gesture; re-arm unlock cleanly
            this.unlocked = false;
            this.bindGlobalUnlock();
            return;
          }
          if (name === "NotSupportedError") {
            this.handleAudioError();
          }
          // AbortError happens naturally when switching tracks quickly — ignore silently
        });
    }
  }

  private rampAudioVolume(target: number, immediate: boolean): void {
    this.targetEffectiveVol = target;

    if (this.rampRafId !== null) {
      cancelAnimationFrame(this.rampRafId);
      this.rampRafId = null;
    }

    if (immediate || typeof performance === "undefined") {
      this.currentEffectiveVol = target;
      if (this.audio) this.audio.volume = target;
      this.updateSynthGain(target, immediate);
      return;
    }

    this.rampFromVol = this.currentEffectiveVol;
    this.rampStartTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - this.rampStartTs;
      const t = Math.min(1, elapsed / RAMP_DURATION_MS);
      // Smooth cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVol = this.rampFromVol + (this.targetEffectiveVol - this.rampFromVol) * eased;
      this.currentEffectiveVol = Math.max(0, Math.min(1, nextVol));

      if (this.audio) {
        this.audio.volume = this.currentEffectiveVol;
      }

      if (t < 1) {
        this.rampRafId = requestAnimationFrame(step);
      } else {
        this.rampRafId = null;
        this.currentEffectiveVol = this.targetEffectiveVol;
        if (this.audio) this.audio.volume = this.targetEffectiveVol;
      }
    };

    this.updateSynthGain(target, false);
    this.rampRafId = requestAnimationFrame(step);
  }

  private ensureSynthContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.synthCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.synthCtx = new Ctx();
    }
    if (this.synthCtx.state === "suspended") {
      this.synthCtx.resume().catch(() => {});
    }
    return this.synthCtx;
  }

  private startFallbackSynth(trackIndex: number, targetVol: number): void {
    const ctx = this.ensureSynthContext();
    if (!ctx) return;

    if (this.synthActive && this.synthTrackIndex === trackIndex) {
      this.updateSynthGain(targetVol, false);
      return;
    }

    this.stopFallbackSynth();

    const chord = FALLBACK_CHORDS[trackIndex % FALLBACK_CHORDS.length] || FALLBACK_CHORDS[0];
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(1.2, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    const scaled = Math.max(0.0001, targetVol * 0.24);
    masterGain.gain.linearRampToValueAtTime(scaled, now + 0.45);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    // Slow atmospheric filter breathing LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(0.09, now);
    lfoGain.gain.setValueAtTime(160, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    const oscs: OscillatorNode[] = [];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      osc.type = idx === 0 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx % 2 === 0 ? -4 : 5, now);
      voiceGain.gain.setValueAtTime(idx === 0 ? 0.34 : 0.16, now);
      osc.connect(voiceGain);
      voiceGain.connect(filter);
      osc.start(now);
      oscs.push(osc);
    });

    this.synthFilter = filter;
    this.synthMasterGain = masterGain;
    this.synthOscs = oscs;
    this.synthLfo = lfo;
    this.synthTrackIndex = trackIndex;
    this.synthActive = true;
  }

  private updateSynthGain(targetVol: number, immediate: boolean): void {
    if (!this.synthActive || !this.synthMasterGain || !this.synthCtx) return;
    const now = this.synthCtx.currentTime;
    const scaled = Math.max(0.0001, targetVol * 0.24);
    this.synthMasterGain.gain.cancelScheduledValues(now);
    this.synthMasterGain.gain.setValueAtTime(this.synthMasterGain.gain.value, now);
    if (immediate) {
      this.synthMasterGain.gain.setValueAtTime(scaled, now);
    } else {
      this.synthMasterGain.gain.linearRampToValueAtTime(scaled, now + RAMP_DURATION_MS / 1000);
    }
  }

  private stopFallbackSynth(): void {
    if (!this.synthActive) return;
    this.synthActive = false;
    this.synthTrackIndex = -1;

    try {
      this.synthOscs.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // noop
        }
      });
      this.synthOscs = [];
      if (this.synthLfo) {
        try {
          this.synthLfo.stop();
          this.synthLfo.disconnect();
        } catch {
          // noop
        }
        this.synthLfo = null;
      }
      if (this.synthFilter) {
        this.synthFilter.disconnect();
        this.synthFilter = null;
      }
      if (this.synthMasterGain) {
        this.synthMasterGain.disconnect();
        this.synthMasterGain = null;
      }
    } catch {
      // noop
    }
  }

  private syncFallbackSynth(snap: BgmSyncSnapshot): void {
    const targetVol = this.computeTargetVolume(snap);
    if (this.unlocked && snap.isPlaying && !snap.isMuted && snap.volume > 0) {
      this.startFallbackSynth(snap.currentTrackIndex, targetVol);
    } else {
      this.stopFallbackSynth();
    }
  }

  syncState(snap: BgmSyncSnapshot, immediateVolume = false): void {
    if (!this.initialized) this.init();
    const prev = this.lastSnapshot;
    this.lastSnapshot = snap;

    const trackChanged = this.loadedTrackIndex !== snap.currentTrackIndex;
    const targetVol = this.computeTargetVolume(snap);

    if (trackChanged) {
      if (this.failedTracks.has(snap.currentTrackIndex)) {
        this.loadedTrackIndex = snap.currentTrackIndex;
        if (this.audio) this.audio.pause();
        useAudioStore.getState().setUsingFallbackSynth(true);
        this.syncFallbackSynth(snap);
      } else {
        this.loadTrack(snap.currentTrackIndex, 0);
      }
    }

    // Handle play / pause state
    if (!snap.isPlaying || snap.volume <= 0) {
      this.rampAudioVolume(0, immediateVolume);
      if (this.audio && !this.audio.paused) {
        this.audio.pause();
      }
      this.stopFallbackSynth();
      return;
    }

    // Smoothly ramp volume (ducking or mute transitions use smooth 350ms ramp; slider drag is immediate)
    const isDuckOrMuteChange =
      prev.duckCount !== snap.duckCount || prev.isMuted !== snap.isMuted;
    this.rampAudioVolume(targetVol, immediateVolume && !isDuckOrMuteChange);

    if (!this.unlocked) {
      return;
    }

    if (this.failedTracks.has(snap.currentTrackIndex)) {
      this.syncFallbackSynth(snap);
    } else if (this.audio && (this.audio.paused || trackChanged)) {
      this.attemptAudioPlay();
    }
  }

  unlockFromUserGesture(): void {
    if (!this.unlocked) {
      this.unlocked = true;
      useAudioStore.getState().setUnlocked(true);
    }
  }
}

export const bgmEngine = new BgmEngine();
