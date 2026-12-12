import React, {useEffect, useRef, useState} from 'react';
import {
  createSeamlessLoopBuffer,
  scanAudioBoundaries,
  SeamlessLoopResult,
} from './utils/BackgroundMusic';

export interface DynamicSoundtrackProps {
  readonly url: string;
  readonly isPlaying: boolean;
  readonly isMuted?: boolean;
  readonly volume?: number;
  readonly playbackRate?: number;
  readonly restartToken?: number;
  readonly onTrackUnavailable?: (unavailable: boolean) => void;
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

const DEFAULT_VOLUME = 0.25;
const DECLICK_RAMP_SEC = 0.025;
const VOLUME_TIME_CONSTANT_SEC = 0.02;
const RATE_TIME_CONSTANT_SEC = 0.18;
const DEFAULT_CROSSFADE_SEC = 0.55;

function clampGain(volume: number): number {
  return Number.isFinite(volume)
    ? Math.max(0, Math.min(1, volume))
    : DEFAULT_VOLUME;
}

function clampRate(rate: number): number {
  return Number.isFinite(rate) ? Math.max(0.5, Math.min(1.6, rate)) : 1.0;
}

/**
 * Web Audio seamless circular background music player with smooth dynamic
 * playbackRate tempo ramping (1.0 -> 1.12 in Zone 4 and Endless milestones),
 * HTMLAudioElement fallback, and error notification for synth fallback.
 */
export function DynamicSoundtrack({
  url,
  isPlaying,
  isMuted = false,
  volume = DEFAULT_VOLUME,
  playbackRate = 1.0,
  restartToken = 0,
  onTrackUnavailable,
}: DynamicSoundtrackProps): React.ReactElement | null {
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const trackGainRef = useRef<GainNode | null>(null);
  const loopResultRef = useRef<SeamlessLoopResult | null>(null);
  const unlockCleanupRef = useRef<(() => void) | null>(null);
  const fallbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const playbackGenRef = useRef(0);

  const isPlayingRef = useRef(isPlaying);
  const sanitizedVolume = clampGain(volume);
  const sanitizedRate = clampRate(playbackRate);
  const rateRef = useRef(sanitizedRate);
  rateRef.current = sanitizedRate;

  const [useFallback, setUseFallback] = useState(false);
  const useFallbackRef = useRef(false);
  const [platformMuted, setPlatformMuted] = useState(false);

  const effectiveMuted = isMuted || platformMuted;
  const effectiveMutedRef = useRef(effectiveMuted);
  effectiveMutedRef.current = effectiveMuted;
  const volumeRef = useRef(sanitizedVolume);
  volumeRef.current = sanitizedVolume;
  const onUnavailableRef = useRef(onTrackUnavailable);
  onUnavailableRef.current = onTrackUnavailable;

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    const handlePlatformMute = (e: Event) => {
      const customEvent = e as CustomEvent<{muted?: boolean}>;
      if (typeof customEvent.detail?.muted === 'boolean') {
        setPlatformMuted(customEvent.detail.muted);
      }
    };
    window.addEventListener('playground-mute', handlePlatformMute);
    return () => {
      window.removeEventListener('playground-mute', handlePlatformMute);
    };
  }, []);

  const getOrCreateContext = (): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      return audioCtxRef.current;
    }

    const AudioContextClass =
      window.AudioContext ||
      (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioContextClass) {
      setUseFallback(true);
      useFallbackRef.current = true;
      return null;
    }

    try {
      const ctx = new AudioContextClass();
      const masterGain = ctx.createGain();
      const now = Number.isFinite(ctx.currentTime)
        ? Math.max(0, ctx.currentTime)
        : 0;
      masterGain.gain.setValueAtTime(
        effectiveMutedRef.current ? 0 : volumeRef.current,
        now,
      );
      masterGain.connect(ctx.destination);

      audioCtxRef.current = ctx;
      masterGainRef.current = masterGain;

      const cleanupUnlock = () => {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
        window.removeEventListener('touchstart', unlock);
        window.removeEventListener('click', unlock);
      };

      const unlock = () => {
        if (ctx.state === 'suspended' && isPlayingRef.current) {
          void ctx.resume().catch(() => {});
        } else if (ctx.state === 'suspended') {
          void ctx
            .resume()
            .then(() => {
              if (!isPlayingRef.current && ctx.state === 'running') {
                void ctx.suspend().catch(() => {});
              }
            })
            .catch(() => {});
        }
        if (ctx.state === 'running') {
          cleanupUnlock();
        }
      };

      unlockCleanupRef.current = cleanupUnlock;
      window.addEventListener('pointerdown', unlock, {passive: true});
      window.addEventListener('keydown', unlock, {passive: true});
      window.addEventListener('touchstart', unlock, {passive: true});
      window.addEventListener('click', unlock, {passive: true});

      return ctx;
    } catch {
      setUseFallback(true);
      useFallbackRef.current = true;
      return null;
    }
  };

  const stopWebAudioSource = (): void => {
    playbackGenRef.current += 1;
    const prevSource = sourceNodeRef.current;
    const prevGain = trackGainRef.current;
    sourceNodeRef.current = null;
    trackGainRef.current = null;

    if (prevSource) {
      try {
        prevSource.onended = null;
        prevSource.stop();
        prevSource.disconnect();
      } catch {
        // Ignore already stopped source
      }
    }
    if (prevGain) {
      try {
        const ctx = audioCtxRef.current;
        if (ctx && Number.isFinite(ctx.currentTime)) {
          prevGain.gain.cancelScheduledValues(Math.max(0, ctx.currentTime));
        }
        prevGain.disconnect();
      } catch {
        // Ignore disconnected gain
      }
    }
  };

  const startWebAudioLoop = (): void => {
    if (useFallbackRef.current || !isPlayingRef.current) return;
    const ctx = getOrCreateContext();
    const loopResult = loopResultRef.current;
    const masterGain = masterGainRef.current;
    if (!ctx || !loopResult || !masterGain) return;

    stopWebAudioSource();
    const myGen = playbackGenRef.current;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const source = ctx.createBufferSource();
    source.buffer = loopResult.buffer;
    source.loop = true;
    source.loopStart = loopResult.loopStartSec;
    source.loopEnd = loopResult.loopEndSec;

    const now = Number.isFinite(ctx.currentTime)
      ? Math.max(0, ctx.currentTime)
      : 0;
    source.playbackRate.setValueAtTime(rateRef.current, now);

    const trackGain = ctx.createGain();
    trackGain.gain.setValueAtTime(0, now);
    trackGain.gain.linearRampToValueAtTime(1, now + DECLICK_RAMP_SEC);

    source.connect(trackGain);
    trackGain.connect(masterGain);

    source.onended = () => {
      try {
        source.disconnect();
        trackGain.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      if (sourceNodeRef.current === source && playbackGenRef.current === myGen) {
        sourceNodeRef.current = null;
        trackGainRef.current = null;
      }
    };

    source.start(0);
    sourceNodeRef.current = source;
    trackGainRef.current = trackGain;
  };

  // Load and decode bgm_arcade_rush.mp3 into a sample-accurate seamless AudioBuffer
  useEffect(() => {
    setUseFallback(false);
    useFallbackRef.current = false;
    onUnavailableRef.current?.(false);
    stopWebAudioSource();
    loopResultRef.current = null;

    if (!url) {
      onUnavailableRef.current?.(true);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    fetch(url, {
      mode: 'cors',
      credentials: 'omit',
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        const ctx = getOrCreateContext();
        if (!ctx) throw new Error('AudioContext unavailable');
        return ctx.decodeAudioData(buf);
      })
      .then((decoded) => {
        if (cancelled || controller.signal.aborted) return;
        const ctx = getOrCreateContext();
        if (!ctx) return;
        const bounds = scanAudioBoundaries(decoded);
        loopResultRef.current = createSeamlessLoopBuffer(
          ctx,
          decoded,
          bounds,
          DEFAULT_CROSSFADE_SEC,
        );
        onUnavailableRef.current?.(false);
        if (isPlayingRef.current) {
          startWebAudioLoop();
        }
      })
      .catch(() => {
        if (cancelled || controller.signal.aborted) return;
        setUseFallback(true);
        useFallbackRef.current = true;
      });

    return () => {
      cancelled = true;
      controller.abort();
      stopWebAudioSource();
      loopResultRef.current = null;
    };
  }, [url]);

  // Play / Pause control
  useEffect(() => {
    if (useFallback) {
      const audio = fallbackAudioRef.current;
      if (!audio) return;
      if (isPlaying) {
        void audio.play().catch(() => {});
      } else {
        audio.pause();
      }
      return;
    }

    const ctx = audioCtxRef.current;
    if (!ctx) return;

    if (isPlaying) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      if (!sourceNodeRef.current && loopResultRef.current) {
        startWebAudioLoop();
      }
    } else if (ctx.state === 'running') {
      void ctx.suspend().catch(() => {});
    }
  }, [isPlaying, useFallback]);

  // Hard reset BGM loop cleanly on Restart / Rematch / Quit-to-Title (zero doubled layers)
  useEffect(() => {
    if (restartToken === 0) return;
    if (useFallback) {
      const audio = fallbackAudioRef.current;
      if (!audio) return;
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore seek error before metadata load
      }
      if (isPlayingRef.current) {
        void audio.play().catch(() => {});
      }
      return;
    }

    stopWebAudioSource();
    if (isPlayingRef.current && loopResultRef.current) {
      startWebAudioLoop();
    }
  }, [restartToken, useFallback]);

  // Tab visibility pause/resume
  useEffect(() => {
    const onVis = () => {
      const ctx = audioCtxRef.current;
      if (!ctx || useFallback) return;
      if (document.hidden) {
        if (ctx.state === 'running') void ctx.suspend().catch(() => {});
      } else if (isPlayingRef.current && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [useFallback]);

  // Smooth Gain / Mute synchronization
  useEffect(() => {
    const targetGain = effectiveMuted ? 0 : sanitizedVolume;
    if (useFallback) {
      if (fallbackAudioRef.current) {
        fallbackAudioRef.current.muted = effectiveMuted;
        fallbackAudioRef.current.volume = targetGain;
      }
      return;
    }

    const ctx = audioCtxRef.current;
    const masterGain = masterGainRef.current;
    if (
      ctx &&
      masterGain &&
      ctx.state !== 'closed' &&
      Number.isFinite(ctx.currentTime)
    ) {
      masterGain.gain.setTargetAtTime(
        targetGain,
        Math.max(0, ctx.currentTime),
        VOLUME_TIME_CONSTANT_SEC,
      );
    }
  }, [effectiveMuted, sanitizedVolume, useFallback]);

  // Smooth dynamic tempo ramp (1.0 -> 1.12 in Zone 4 & Endless milestones)
  useEffect(() => {
    if (useFallback) {
      if (fallbackAudioRef.current) {
        try {
          fallbackAudioRef.current.playbackRate = sanitizedRate;
        } catch {
          // Ignore browser limits
        }
      }
      return;
    }

    const ctx = audioCtxRef.current;
    const src = sourceNodeRef.current;
    if (ctx && src && ctx.state !== 'closed' && Number.isFinite(ctx.currentTime)) {
      src.playbackRate.setTargetAtTime(
        sanitizedRate,
        Math.max(0, ctx.currentTime),
        RATE_TIME_CONSTANT_SEC,
      );
    }
  }, [sanitizedRate, useFallback]);

  useEffect(() => {
    return () => {
      stopWebAudioSource();
      if (unlockCleanupRef.current) {
        unlockCleanupRef.current();
        unlockCleanupRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
        masterGainRef.current = null;
      }
      loopResultRef.current = null;
    };
  }, []);

  if (useFallback && url) {
    return (
      <audio
        ref={fallbackAudioRef}
        src={url}
        loop
        autoPlay={isPlaying}
        onCanPlay={() => onUnavailableRef.current?.(false)}
        onError={() => onUnavailableRef.current?.(true)}
        style={{display: 'none'}}
      />
    );
  }

  return null;
}

export default DynamicSoundtrack;
