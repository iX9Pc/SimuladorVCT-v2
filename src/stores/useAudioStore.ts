import { create } from "zustand";

export interface BgmTrack {
  id: string;
  title: string;
  artist: string;
  src: string;
  fallbackSrc: string;
  candidates: readonly string[];
  tag: string;
  vibe: string;
  isChampionsAnthem?: boolean;
}

export const BGM_STORAGE_KEY = "vct-sim-bgm-settings";

export const BGM_PLAYLIST: readonly BgmTrack[] = [
  {
    id: "dimensional",
    title: "DIMENSIONAL",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/DIMENSIONAL.mp3",
    fallbackSrc: "/audio/DIMENSIONAL.mp3",
    candidates: [
      "/audios/DIMENSIONAL.mp3",
      "/audios/dimensional.mp3",
      "/audio/DIMENSIONAL.mp3",
      "/audio/dimensional.mp3",
      "/DIMENSIONAL.mp3"
    ],
    tag: "Lobby / Táctico",
    vibe: "Electrónica táctica y moderna"
  },
  {
    id: "lock-it-in",
    title: "LOCK IT IN",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/LOCK%20IT%20IN.mp3",
    fallbackSrc: "/audio/LOCK%20IT%20IN.mp3",
    candidates: [
      "/audios/LOCK%20IT%20IN.mp3",
      "/audios/lock-it-in.mp3",
      "/audios/LOCK_IT_IN.mp3",
      "/audio/LOCK%20IT%20IN.mp3",
      "/audio/lock-it-in.mp3",
      "/LOCK%20IT%20IN.mp3"
    ],
    tag: "Competitivo",
    vibe: "Tensión creciente previa a partidos y playoffs"
  },
  {
    id: "nightfall",
    title: "NIGHTFALL",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/NIGHTFALL.mp3",
    fallbackSrc: "/audio/NIGHTFALL.mp3",
    candidates: [
      "/audios/NIGHTFALL.mp3",
      "/audios/nightfall.mp3",
      "/audio/NIGHTFALL.mp3",
      "/audio/nightfall.mp3",
      "/NIGHTFALL.mp3"
    ],
    tag: "Broadcast",
    vibe: "Oscura y cinematográfica de transmisión nocturna"
  },
  {
    id: "climb",
    title: "CLIMB",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/CLIMB.mp3",
    fallbackSrc: "/audio/CLIMB.mp3",
    candidates: [
      "/audios/CLIMB.mp3",
      "/audios/climb.mp3",
      "/audio/CLIMB.mp3",
      "/audio/climb.mp3",
      "/CLIMB.mp3"
    ],
    tag: "Torneo",
    vibe: "Épica y motivadora para escalar desde Open Qualifiers"
  },
  {
    id: "visions",
    title: "VISIONS",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/VISIONS.mp3",
    fallbackSrc: "/audio/VISIONS.mp3",
    candidates: [
      "/audios/VISIONS.mp3",
      "/audios/visions.mp3",
      "/audio/VISIONS.mp3",
      "/audio/visions.mp3",
      "/VISIONS.mp3"
    ],
    tag: "Ambiente",
    vibe: "Ambiental y calmada para revisar estadísticas, ofertas y entrenamientos"
  },
  {
    id: "die-for-you",
    title: "DIE FOR YOU",
    artist: "Grabbitz · VALORANT Champions",
    src: "/audios/DieForYou.mp3",
    fallbackSrc: "/audio/DieForYou.mp3",
    candidates: [
      "/audios/DieForYou.mp3",
      "/audios/DIE%20FOR%20YOU.mp3",
      "/audio/DieForYou.mp3"
    ],
    tag: "Champions",
    vibe: "Himno oficial de VALORANT Champions · Tensión de escenario mundial",
    isChampionsAnthem: true
  },
  {
    id: "fire-again",
    title: "FIRE AGAIN",
    artist: "Ashnikko · VALORANT Champions",
    src: "/audios/FireAgain.mp3",
    fallbackSrc: "/audio/FireAgain.mp3",
    candidates: [
      "/audios/FireAgain.mp3",
      "/audios/FIRE%20AGAIN.mp3",
      "/audio/FireAgain.mp3"
    ],
    tag: "Champions",
    vibe: "Himno explosivo de VALORANT Champions · Energía de Gran Final",
    isChampionsAnthem: true
  },
  {
    id: "ticking-away",
    title: "TICKING AWAY",
    artist: "Grabbitz & bbno$ · VALORANT Champions",
    src: "/audios/Ticking%20Away.mp3",
    fallbackSrc: "/audio/Ticking%20Away.mp3",
    candidates: [
      "/audios/Ticking%20Away.mp3",
      "/audios/TickingAway.mp3",
      "/audio/Ticking%20Away.mp3"
    ],
    tag: "Champions",
    vibe: "Himno de VALORANT Champions · Presión del reloj y clutch definitivo",
    isChampionsAnthem: true
  },
  {
    id: "superpower",
    title: "SUPERPOWER",
    artist: "KISS OF LIFE & Mark Tuan · Champions",
    src: "/audios/SUPERPOWER.mp3",
    fallbackSrc: "/audio/SUPERPOWER.mp3",
    candidates: [
      "/audios/SUPERPOWER.mp3",
      "/audios/superpower.mp3",
      "/audio/SUPERPOWER.mp3"
    ],
    tag: "Champions",
    vibe: "Himno de VALORANT Champions · Adrenalina internacional de estadio",
    isChampionsAnthem: true
  },
  {
    id: "last-shot",
    title: "LAST SHOT",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/Last%20Shot.mp3",
    fallbackSrc: "/audio/Last%20Shot.mp3",
    candidates: [
      "/audios/Last%20Shot.mp3",
      "/audios/LastShot.mp3",
      "/audio/Last%20Shot.mp3"
    ],
    tag: "Champions",
    vibe: "Épica de ronda decisiva y playoffs internacionales",
    isChampionsAnthem: true
  },
  {
    id: "if-the-sun-burns-out",
    title: "IF THE SUN BURNS OUT TONIGHT",
    artist: "VALORANT · Riot Games Music",
    src: "/audios/IfTheSunBurnsOutTonight.mp3",
    fallbackSrc: "/audio/IfTheSunBurnsOutTonight.mp3",
    candidates: [
      "/audios/IfTheSunBurnsOutTonight.mp3",
      "/audios/If%20The%20Sun%20Burns%20Out%20Tonight.mp3",
      "/audio/IfTheSunBurnsOutTonight.mp3"
    ],
    tag: "Champions",
    vibe: "Cinematográfica e intensa para instancias finales de temporada",
    isChampionsAnthem: true
  }
] as const;

interface PersistedAudioSettings {
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  currentTrackIndex: number;
}

const DEFAULT_SETTINGS: PersistedAudioSettings = {
  isPlaying: true,
  volume: 0.2,
  isMuted: false,
  currentTrackIndex: 0
};

function clampVolume(v: number): number {
  if (!Number.isFinite(v)) return DEFAULT_SETTINGS.volume;
  return Math.max(0, Math.min(1, Math.round(v * 100) / 100));
}

function clampTrackIndex(idx: number): number {
  const len = BGM_PLAYLIST.length;
  if (!Number.isFinite(idx) || len === 0) return 0;
  return ((Math.floor(idx) % len) + len) % len;
}

function loadPersistedSettings(): PersistedAudioSettings {
  try {
    const raw = localStorage.getItem(BGM_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedAudioSettings>;
    return {
      isPlaying: typeof parsed.isPlaying === "boolean" ? parsed.isPlaying : DEFAULT_SETTINGS.isPlaying,
      volume: typeof parsed.volume === "number" ? clampVolume(parsed.volume) : DEFAULT_SETTINGS.volume,
      isMuted: typeof parsed.isMuted === "boolean" ? parsed.isMuted : DEFAULT_SETTINGS.isMuted,
      currentTrackIndex:
        typeof parsed.currentTrackIndex === "number"
          ? clampTrackIndex(parsed.currentTrackIndex)
          : DEFAULT_SETTINGS.currentTrackIndex
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function savePersistedSettings(settings: PersistedAudioSettings): void {
  try {
    localStorage.setItem(BGM_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

interface AudioStoreState extends PersistedAudioSettings {
  duckCount: number;
  isUnlocked: boolean;
  usingFallbackSynth: boolean;

  togglePlay: () => void;
  setPlaying: (playing: boolean) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  nextTrack: () => void;
  setTrackIndex: (index: number) => void;
  playChampionsAnthem: (seed?: number) => void;
  acquireLiveDuck: () => void;
  releaseLiveDuck: () => void;
  setUnlocked: (unlocked: boolean) => void;
  setUsingFallbackSynth: (fallback: boolean) => void;
}

const initial = loadPersistedSettings();

export const useAudioStore = create<AudioStoreState>((set, get) => {
  const persistCurrent = () => {
    const { isPlaying, volume, isMuted, currentTrackIndex } = get();
    savePersistedSettings({ isPlaying, volume, isMuted, currentTrackIndex });
  };

  return {
    ...initial,
    duckCount: 0,
    isUnlocked: false,
    usingFallbackSynth: false,

    togglePlay: () => {
      const next = !get().isPlaying;
      set({ isPlaying: next, isUnlocked: true });
      persistCurrent();
    },

    setPlaying: (playing) => {
      set({ isPlaying: playing });
      persistCurrent();
    },

    setVolume: (rawVol) => {
      const volume = clampVolume(rawVol);
      const shouldUnmute = volume > 0 && get().isMuted;
      set({
        volume,
        isMuted: shouldUnmute ? false : get().isMuted,
        isUnlocked: true
      });
      persistCurrent();
    },

    toggleMute: () => {
      set({ isMuted: !get().isMuted, isUnlocked: true });
      persistCurrent();
    },

    nextTrack: () => {
      const nextIdx = clampTrackIndex(get().currentTrackIndex + 1);
      set({ currentTrackIndex: nextIdx });
      persistCurrent();
    },

    setTrackIndex: (index) => {
      const nextIdx = clampTrackIndex(index);
      set({ currentTrackIndex: nextIdx });
      persistCurrent();
    },

    playChampionsAnthem: (seed) => {
      const cur = BGM_PLAYLIST[get().currentTrackIndex];
      if (cur?.isChampionsAnthem) return;
      const anthemIndices = BGM_PLAYLIST.map((t, i) => (t.isChampionsAnthem ? i : -1)).filter(
        (i) => i >= 0
      );
      if (anthemIndices.length === 0) return;
      const pick =
        typeof seed === "number"
          ? anthemIndices[Math.abs(Math.floor(seed)) % anthemIndices.length]
          : anthemIndices[Math.floor(Math.random() * anthemIndices.length)];
      set({ currentTrackIndex: pick });
      persistCurrent();
    },

    acquireLiveDuck: () => {
      set((s) => ({ duckCount: s.duckCount + 1 }));
    },

    releaseLiveDuck: () => {
      set((s) => ({ duckCount: Math.max(0, s.duckCount - 1) }));
    },

    setUnlocked: (unlocked) => {
      if (get().isUnlocked !== unlocked) {
        set({ isUnlocked: unlocked });
      }
    },

    setUsingFallbackSynth: (fallback) => {
      if (get().usingFallbackSynth !== fallback) {
        set({ usingFallbackSynth: fallback });
      }
    }
  };
});
