import { useEffect, useRef } from "react";
import { bgmEngine } from "../lib/bgmEngine.ts";
import { useAudioStore } from "../stores/useAudioStore.ts";

/**
 * Root-mounted headless audio bridge.
 * Stays mounted across all routes (/, /manager, /leyenda) so BGM never cuts or restarts.
 */
export function GlobalAudioEngine() {
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const volume = useAudioStore((s) => s.volume);
  const isMuted = useAudioStore((s) => s.isMuted);
  const currentTrackIndex = useAudioStore((s) => s.currentTrackIndex);
  const duckCount = useAudioStore((s) => s.duckCount);

  const prevVolumeRef = useRef<number>(volume);

  useEffect(() => {
    bgmEngine.init();
  }, []);

  useEffect(() => {
    const volumeDragged = prevVolumeRef.current !== volume;
    prevVolumeRef.current = volume;

    bgmEngine.syncState(
      {
        isPlaying,
        volume,
        isMuted,
        currentTrackIndex,
        duckCount
      },
      volumeDragged
    );
  }, [isPlaying, volume, isMuted, currentTrackIndex, duckCount]);

  return null;
}
