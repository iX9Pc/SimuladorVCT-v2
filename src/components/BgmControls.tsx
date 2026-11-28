import { Music2, Pause, Play, SkipForward, Volume1, Volume2, VolumeX } from "lucide-react";
import { bgmEngine } from "../lib/bgmEngine.ts";
import { BGM_PLAYLIST, useAudioStore } from "../stores/useAudioStore.ts";

interface BgmControlsProps {
  /** Compact mode hides the track title below xl screens so crowded top bars stay single-line */
  compact?: boolean;
}

export function BgmControls({ compact = false }: BgmControlsProps) {
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const volume = useAudioStore((s) => s.volume);
  const isMuted = useAudioStore((s) => s.isMuted);
  const currentTrackIndex = useAudioStore((s) => s.currentTrackIndex);
  const duckCount = useAudioStore((s) => s.duckCount);
  const usingFallbackSynth = useAudioStore((s) => s.usingFallbackSynth);

  const togglePlay = useAudioStore((s) => s.togglePlay);
  const setVolume = useAudioStore((s) => s.setVolume);
  const toggleMute = useAudioStore((s) => s.toggleMute);
  const nextTrack = useAudioStore((s) => s.nextTrack);

  const track = BGM_PLAYLIST[currentTrackIndex] || BGM_PLAYLIST[0];
  const volumePct = isMuted ? 0 : Math.round(volume * 100);
  const isDucked = duckCount > 0 && isPlaying && !isMuted && volume > 0;

  const attributionTooltip = `${track.title} — ${track.artist} · ${track.tag}: ${track.vibe}${
    usingFallbackSynth ? " (Ambiente sintético activo hasta subir MP3)" : ""
  } · Cortesía de Riot Games · Creator-Safe${isDucked ? " · Atenuado al 40% en partido en vivo" : ""}`;

  const renderVolumeIcon = () => {
    if (isMuted || volume <= 0) return <VolumeX className="h-3.5 w-3.5 text-ink-muted" />;
    if (volume <= 0.45) return <Volume1 className="h-3.5 w-3.5 text-ink" />;
    return <Volume2 className="h-3.5 w-3.5 text-ink" />;
  };

  return (
    <div
      role="region"
      aria-label="Controles de música de fondo"
      title={attributionTooltip}
      className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-1 text-ink shrink-0"
    >
      {/* Play / Pause */}
      <button
        type="button"
        onClick={() => {
          bgmEngine.unlockFromUserGesture();
          togglePlay();
        }}
        title={isPlaying ? `Pausar música (${track.title})` : `Reproducir música (${track.title})`}
        aria-label={isPlaying ? "Pausar música" : "Reproducir música"}
        className={`inline-flex h-6 w-6 items-center justify-center rounded transition-colors cursor-pointer ${
          isPlaying && !isMuted && volume > 0
            ? "bg-vct/15 text-vct hover:bg-vct/25"
            : "bg-elevated text-ink-secondary hover:text-ink"
        }`}
      >
        {isPlaying ? (
          <Pause className="h-3 w-3 fill-current" />
        ) : (
          <Play className="h-3 w-3 fill-current" />
        )}
      </button>

      {/* Next Track */}
      <button
        type="button"
        onClick={() => {
          bgmEngine.unlockFromUserGesture();
          nextTrack();
        }}
        title={`Siguiente pista (${BGM_PLAYLIST[(currentTrackIndex + 1) % BGM_PLAYLIST.length]?.title}) · Cortesía de Riot Games · Creator-Safe`}
        aria-label="Siguiente pista"
        className="inline-flex h-6 w-6 items-center justify-center rounded text-ink-secondary hover:bg-elevated hover:text-ink transition-colors cursor-pointer"
      >
        <SkipForward className="h-3 w-3" />
      </button>

      {/* Mute / Unmute */}
      <button
        type="button"
        onClick={() => {
          bgmEngine.unlockFromUserGesture();
          toggleMute();
        }}
        title={isMuted ? "Quitar silencio de música" : "Silenciar música"}
        aria-label={isMuted ? "Quitar silencio" : "Silenciar música"}
        className="inline-flex h-6 w-6 items-center justify-center rounded hover:bg-elevated transition-colors cursor-pointer"
      >
        {renderVolumeIcon()}
      </button>

      {/* Compact Volume Slider + Tabular % */}
      <div className="hidden sm:inline-flex items-center gap-1.5 pl-0.5 pr-1">
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumePct}
          aria-label="Volumen de música de fondo"
          onChange={(e) => {
            bgmEngine.unlockFromUserGesture();
            setVolume(Number(e.target.value) / 100);
          }}
          className="h-1.5 w-16 lg:w-20 cursor-pointer appearance-none rounded-full border border-line bg-elevated accent-vct"
        />
        <span className="font-mono text-[10px] font-semibold tabular-nums text-ink-secondary w-7 text-right select-none">
          {volumePct}%
        </span>
      </div>

      {/* Discreet Track Title & Creator-Safe Attribution */}
      <div
        className={`${
          compact ? "hidden 2xl:inline-flex" : "hidden xl:inline-flex"
        } items-center gap-1 border-l border-line pl-2 pr-1 max-w-[138px] select-none`}
      >
        <Music2
          className={`h-3 w-3 shrink-0 ${
            isPlaying && !isMuted && volume > 0 ? "text-vct" : "text-ink-muted"
          }`}
        />
        <span className="truncate font-mono text-[10px] font-semibold tracking-wide text-ink-secondary">
          {track.title}
        </span>
        {isDucked && (
          <span
            title="Volumen atenuado al 40% durante partido en vivo"
            className="h-1.5 w-1.5 rounded-full bg-cyan-tac shrink-0"
          />
        )}
      </div>
    </div>
  );
}
