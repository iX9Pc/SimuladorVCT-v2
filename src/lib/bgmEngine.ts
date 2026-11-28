import { BGM_PLAYLIST, useAudioStore } from "../stores/useAudioStore.ts";

interface BgmSyncSnapshot {
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  currentTrackIndex: number;
  duckCount: number;
}

interface SynthTrackPattern {
  bpm: number;
  /** 16-step melody/arp frequencies (Hz), null = rest */
  arp: readonly (number | null)[];
  /** 4-bar chord root bass frequencies (changes every 8 steps) */
  bass: readonly number[];
  /** Soft chord stab frequencies per bar */
  chords: readonly (readonly number[])[];
  /** Step indices (0..15) where a soft kick/sub pulse triggers */
  kickSteps: readonly number[];
  /** Step indices (0..15) where a subtle hi-hat tick triggers */
  hatSteps: readonly number[];
  arpWave: OscillatorType;
  filterCutoff: number;
  noteDecay: number;
}

// 5 distinct musical ADSR patterns (ZERO continuous drone/hum)
// Used ONLY as a clean fallback when the local MP3 files in /public/audio/ are absent
const FALLBACK_PATTERNS: readonly SynthTrackPattern[] = [
  // 0: DIMENSIONAL — 114 BPM Tactical Electronic (D minor)
  {
    bpm: 114,
    arp: [293.66, null, 349.23, 440.0, null, 523.25, 440.0, null, 293.66, null, 392.0, 440.0, 587.33, null, 523.25, 440.0],
    bass: [73.42, 58.27, 87.31, 65.41],
    chords: [
      [293.66, 349.23, 440.0],
      [233.08, 293.66, 349.23],
      [261.63, 349.23, 440.0],
      [261.63, 329.63, 392.0]
    ],
    kickSteps: [0, 6, 8, 14],
    hatSteps: [2, 4, 10, 12, 15],
    arpWave: "triangle",
    filterCutoff: 1450,
    noteDecay: 0.22
  },
  // 1: LOCK IT IN — 126 BPM Agent Select Tension (F# minor)
  {
    bpm: 126,
    arp: [369.99, 440.0, null, 554.37, 369.99, null, 493.88, 440.0, 369.99, 554.37, 659.25, null, 554.37, 493.88, 440.0, null],
    bass: [92.5, 73.42, 82.41, 69.3],
    chords: [
      [369.99, 440.0, 554.37],
      [293.66, 369.99, 440.0],
      [329.63, 415.3, 493.88],
      [277.18, 329.63, 415.3]
    ],
    kickSteps: [0, 3, 8, 11, 14],
    hatSteps: [2, 6, 10, 12, 15],
    arpWave: "sawtooth",
    filterCutoff: 1150,
    noteDecay: 0.16
  },
  // 2: NIGHTFALL — 94 BPM Dark Cinematic Broadcast (C minor)
  {
    bpm: 94,
    arp: [261.63, null, null, 311.13, null, 392.0, null, 466.16, 392.0, null, 311.13, null, 293.66, null, null, 246.94],
    bass: [65.41, 51.91, 87.31, 98.0],
    chords: [
      [261.63, 311.13, 392.0],
      [207.65, 261.63, 311.13],
      [174.61, 261.63, 349.23],
      [196.0, 246.94, 293.66]
    ],
    kickSteps: [0, 8],
    hatSteps: [4, 12],
    arpWave: "sine",
    filterCutoff: 950,
    noteDecay: 0.42
  },
  // 3: CLIMB — 120 BPM Uplifting Open Qualifier Anthem (A minor / C major)
  {
    bpm: 120,
    arp: [220.0, 261.63, 329.63, 440.0, 392.0, null, 329.63, 261.63, 349.23, 440.0, 523.25, null, 493.88, 392.0, 329.63, null],
    bass: [110.0, 87.31, 65.41, 98.0],
    chords: [
      [220.0, 261.63, 329.63],
      [174.61, 220.0, 261.63],
      [261.63, 329.63, 392.0],
      [196.0, 246.94, 293.66]
    ],
    kickSteps: [0, 4, 8, 12],
    hatSteps: [2, 6, 10, 14],
    arpWave: "triangle",
    filterCutoff: 1850,
    noteDecay: 0.24
  },
  // 4: VISIONS — 84 BPM Calm Ambient Rhodes/Bell (E minor)
  {
    bpm: 84,
    arp: [329.63, null, null, 493.88, null, null, 392.0, null, 293.66, null, null, 392.0, null, 329.63, null, null],
    bass: [82.41, 65.41, 98.0, 73.42],
    chords: [
      [164.81, 246.94, 293.66, 392.0],
      [130.81, 196.0, 246.94, 329.63],
      [196.0, 246.94, 293.66, 369.99],
      [146.83, 220.0, 293.66, 369.99]
    ],
    kickSteps: [0, 10],
    hatSteps: [6, 14],
    arpWave: "sine",
    filterCutoff: 1100,
    noteDecay: 0.55
  }
];

const DUCK_MULTIPLIER = 0.4;
const RAMP_DURATION_MS = 350;

class BgmEngine {
  private initialized = false;
  private audio: HTMLAudioElement | null = null;
  private loadedTrackIndex = -1;
  private candidateIdx = 0;
  private loadSeq = 0;
  private failedTracks = new Set<number>();

  private unlocked = false;
  private unlockListenersBound = false;

  // Smooth volume ramp state for HTMLAudioElement
  private currentEffectiveVol = 0;
  private targetEffectiveVol = 0;
  private rampRafId: number | null = null;
  private rampStartTs = 0;
  private rampFromVol = 0;

  // Musical Web Audio ADSR fallback sequencer state
  private synthCtx: AudioContext | null = null;
  private synthMasterGain: GainNode | null = null;
  private synthTimerId: number | null = null;
  private synthStep = 0;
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
      this.handleAudioError(this.loadSeq);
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

  private getCandidatesForTrack(trackIndex: number): readonly string[] {
    const track = BGM_PLAYLIST[trackIndex];
    if (!track) return [];
    if (track.candidates?.length) return track.candidates;
    return track.fallbackSrc && track.fallbackSrc !== track.src
      ? [track.src, track.fallbackSrc]
      : [track.src];
  }

  private loadTrack(trackIndex: number, candidateIndex = 0): void {
    if (!this.audio) return;
    const candidates = this.getCandidatesForTrack(trackIndex);
    const seq = ++this.loadSeq;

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

    // Verify loadSeq stays tied to this load attempt
    void seq;
  }

  private handleAudioError(seqAtError: number): void {
    if (seqAtError !== this.loadSeq) return;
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

    // All MP3 candidate paths failed -> engage musical rhythmic ADSR fallback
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

    const seq = this.loadSeq;
    const playPromise = this.audio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise
        .then(() => {
          if (seq !== this.loadSeq) return;
          this.unlocked = true;
          useAudioStore.getState().setUnlocked(true);
          useAudioStore.getState().setUsingFallbackSynth(false);
        })
        .catch((err: unknown) => {
          if (seq !== this.loadSeq) return;
          const name = err instanceof DOMException ? err.name : "";
          if (name === "NotAllowedError") {
            this.unlocked = false;
            this.bindGlobalUnlock();
            return;
          }
          if (name === "NotSupportedError") {
            this.handleAudioError(seq);
          }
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
      this.updateSynthGain(target, true);
      return;
    }

    this.rampFromVol = this.currentEffectiveVol;
    this.rampStartTs = performance.now();

    const step = (now: number) => {
      const elapsed = now - this.rampStartTs;
      const t = Math.min(1, elapsed / RAMP_DURATION_MS);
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

  private playSynthStep(
    ctx: AudioContext,
    master: GainNode,
    pattern: SynthTrackPattern,
    globalStep: number
  ): void {
    const now = ctx.currentTime + 0.015;
    const stepInBar = globalStep % 16;
    const barIdx = Math.floor(globalStep / 16) % pattern.bass.length;

    // 1. Melodic Arp / Pluck note (clean ADSR, fades to 0 — never drones)
    const arpFreq = pattern.arp[stepInBar];
    if (arpFreq) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = pattern.arpWave;
      osc.frequency.setValueAtTime(arpFreq, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(pattern.filterCutoff * 1.4, now);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(220, pattern.filterCutoff * 0.45),
        now + pattern.noteDecay
      );

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.18, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + pattern.noteDecay);

      osc.connect(filter);
      filter.connect(env);
      env.connect(master);

      osc.start(now);
      osc.stop(now + pattern.noteDecay + 0.03);
    }

    // 2. Soft chord pulse at beat 1 of each bar
    if (stepInBar === 0) {
      const chord = pattern.chords[barIdx] || pattern.chords[0];
      const chordDur = Math.min(1.4, (60 / pattern.bpm) * 2.2);
      chord.forEach((freq) => {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(pattern.filterCutoff * 0.85, now);

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(0.075, now + 0.05);
        env.gain.exponentialRampToValueAtTime(0.0001, now + chordDur);

        osc.connect(filter);
        filter.connect(env);
        env.connect(master);

        osc.start(now);
        osc.stop(now + chordDur + 0.04);
      });
    }

    // 3. Rhythmic Bass / Kick pulse
    if (pattern.kickSteps.includes(stepInBar)) {
      const bassFreq = pattern.bass[barIdx] || 73.42;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(bassFreq * 1.5, now);
      osc.frequency.exponentialRampToValueAtTime(bassFreq, now + 0.06);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

      osc.connect(env);
      env.connect(master);

      osc.start(now);
      osc.stop(now + 0.28);
    }

    // 4. Subtle crisp hi-hat tick (short high-passed noise burst)
    if (pattern.hatSteps.includes(stepInBar)) {
      const bufSize = Math.floor(ctx.sampleRate * 0.03);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.setValueAtTime(7200, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.045, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      noise.connect(hp);
      hp.connect(env);
      env.connect(master);

      noise.start(now);
    }
  }

  private startFallbackSynth(trackIndex: number, targetVol: number): void {
    const ctx = this.ensureSynthContext();
    if (!ctx) return;

    if (this.synthActive && this.synthTrackIndex === trackIndex) {
      this.updateSynthGain(targetVol, false);
      return;
    }

    this.stopFallbackSynth();

    const pattern = FALLBACK_PATTERNS[trackIndex % FALLBACK_PATTERNS.length] || FALLBACK_PATTERNS[0];
    const now = ctx.currentTime;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    const scaled = Math.max(0.0001, targetVol * 0.65);
    masterGain.gain.linearRampToValueAtTime(scaled, now + 0.25);
    masterGain.connect(ctx.destination);

    this.synthMasterGain = masterGain;
    this.synthTrackIndex = trackIndex;
    this.synthStep = 0;
    this.synthActive = true;

    const sixteenthMs = Math.round((60 / pattern.bpm / 4) * 1000);

    // Trigger first step immediately so feedback on Play/Next is instant
    this.playSynthStep(ctx, masterGain, pattern, this.synthStep++);

    this.synthTimerId = window.setInterval(() => {
      if (!this.synthActive || !this.synthCtx || !this.synthMasterGain) return;
      if (this.synthCtx.state === "suspended") return;
      this.playSynthStep(this.synthCtx, this.synthMasterGain, pattern, this.synthStep++);
    }, sixteenthMs);
  }

  private updateSynthGain(targetVol: number, immediate: boolean): void {
    if (!this.synthActive || !this.synthMasterGain || !this.synthCtx) return;
    const now = this.synthCtx.currentTime;
    const scaled = Math.max(0.0001, targetVol * 0.65);
    this.synthMasterGain.gain.cancelScheduledValues(now);
    this.synthMasterGain.gain.setValueAtTime(this.synthMasterGain.gain.value, now);
    if (immediate) {
      this.synthMasterGain.gain.setValueAtTime(scaled, now);
    } else {
      this.synthMasterGain.gain.linearRampToValueAtTime(scaled, now + RAMP_DURATION_MS / 1000);
    }
  }

  private stopFallbackSynth(): void {
    if (this.synthTimerId !== null) {
      window.clearInterval(this.synthTimerId);
      this.synthTimerId = null;
    }
    this.synthActive = false;
    this.synthTrackIndex = -1;
    this.synthStep = 0;

    if (this.synthMasterGain) {
      try {
        this.synthMasterGain.disconnect();
      } catch {
        // noop
      }
      this.synthMasterGain = null;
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

    if (!snap.isPlaying || snap.volume <= 0) {
      this.rampAudioVolume(0, immediateVolume);
      if (this.audio && !this.audio.paused) {
        this.audio.pause();
      }
      this.stopFallbackSynth();
      return;
    }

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
