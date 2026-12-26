"use client";

import React, { useEffect, useId, useRef, useState, useCallback } from "react";
import {
  Play,
  Pause,
  SkipForward,
  Volume2,
  Lock,
  Music,
} from "lucide-react";
// import type { PlaybackState } from "@/types/jam";\
import type { Playback } from "@/types/jam";

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  unMute: () => void;
  isMuted: () => boolean;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    elementId: string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

interface YouTubePlayerProps {
  playback: Playback | null;
  canControl: boolean;
  hasQueueItems: boolean;
  onTogglePlay: (currentTime: number) => void;
  onSeek: (targetTime: number) => void;
  onSkip: () => void;
  onTrackEnded: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function YouTubePlayer({
  playback,
  canControl,
  hasQueueItems,
  onTogglePlay,
  onSeek,
  onSkip,
  onTrackEnded,
}: YouTubePlayerProps) {
  const containerId = `yt-player-${useId()}`;
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const loadedVideoIdRef = useRef<string | null>(null);
  const isApplyingRemoteRef = useRef(false);

  const onTrackEndedRef = useRef(onTrackEnded);
  onTrackEndedRef.current = onTrackEnded;

  const playbackRef = useRef(playback);
  playbackRef.current = playback;

  const [apiReady, setApiReady] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);

  useEffect(() => {
    if (window.YT && window.YT.Player) {
      setApiReady(true);
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );

    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      setApiReady(true);
    };

    if (!existingScript) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      tag.async = true;
      document.body.appendChild(tag);
    }
  }, []);

  useEffect(() => {
    if (!apiReady || playerRef.current) return;

    const YT = window.YT;
    if (!YT?.Player) return;

    const initialVideoId = playbackRef.current?.videoId;

    const instance = new YT.Player(containerId, {
      height: "100%",
      width: "100%",
      ...(initialVideoId ? { videoId: initialVideoId } : {}),
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
        origin: typeof window !== "undefined" ? window.location.origin : "" as string,
      },
      events: {
        onReady: (event) => {
          playerRef.current = event.target;
          setPlayerReady(true);
          if (playbackRef.current?.videoId) {
            loadedVideoIdRef.current = playbackRef.current.videoId;
          }
        },
        onStateChange: (event) => {
          const endedState = window.YT?.PlayerState.ENDED ?? 0;
          if (event.data === endedState && !isApplyingRemoteRef.current) {
            onTrackEndedRef.current();
          }
        },
      },
    });

    return () => {
      try {
        instance.destroy();
      } catch {
        // Ignore teardown errors on unmount
      }
      playerRef.current = null;
      setPlayerReady(false);
      loadedVideoIdRef.current = null;
    };
  }, [apiReady, containerId]);

  const computeExpectedTime = useCallback((state: Playback): number => {
    if (!state.isPlaying) {
      return Math.max(0, state.currentTime);
    }
    const elapsedSeconds = Math.max(0, (Date.now() - (state.updatedAt || Date.now())) / 1000);
    return Math.max(0, state.currentTime + elapsedSeconds);
  }, []);

  useEffect(() => {
    const player = playerRef.current;
    if (!playerReady || !player || !playback?.videoId) return;

    const expectedTime = computeExpectedTime(playback);
    isApplyingRemoteRef.current = true;

    try {
      if (loadedVideoIdRef.current !== playback.videoId) {
        loadedVideoIdRef.current = playback.videoId;
        if (playback.isPlaying) {
          player.loadVideoById(playback.videoId, expectedTime);
          if (audioUnlocked) {
            player.unMute();
          }
          player.playVideo();
        } else {
          player.cueVideoById(playback.videoId, expectedTime);
          player.pauseVideo();
        }
        setDisplayTime(expectedTime);
      } else {
        const localTime = player.getCurrentTime() || 0;
        const drift = Math.abs(localTime - expectedTime);

        if (drift > 2.0) {
          player.seekTo(expectedTime, true);
          setDisplayTime(expectedTime);
        }

        const YT = window.YT;
        const playerState = player.getPlayerState();

        if (playback.isPlaying && playerState !== YT?.PlayerState.PLAYING) {
          if (audioUnlocked) {
            player.unMute();
          }
          player.playVideo();
        } else if (!playback.isPlaying && playerState === YT?.PlayerState.PLAYING) {
          player.pauseVideo();
        }
      }
    } finally {
      window.setTimeout(() => {
        isApplyingRemoteRef.current = false;
      }, 250);
    }
  }, [playback, playerReady, audioUnlocked, computeExpectedTime]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const player = playerRef.current;
      if (!playerReady || !player || isScrubbing) return;

      const dur = player.getDuration() || 0;
      if (dur > 0) setDuration(dur);

      if (playback?.videoId) {
        const expected = computeExpectedTime(playback);
        setDisplayTime(dur > 0 ? Math.min(expected, dur) : expected);
      } else {
        setDisplayTime(0);
        setDuration(0);
      }
    }, 250);

    return () => window.clearInterval(interval);
  }, [playback, playerReady, isScrubbing, computeExpectedTime]);

  const handleUnlockAudio = () => {
    setAudioUnlocked(true);
    const player = playerRef.current;
    if (playerReady && player) {
      try {
        player.unMute();
        if (playback?.isPlaying) {
          const expected = computeExpectedTime(playback);
          player.seekTo(expected, true);
          player.playVideo();
        }
      } catch {
        // Ignore if player is still initializing
      }
    }
  };

  const handlePlayPauseClick = () => {
    if (!canControl || !playback?.videoId) return;
    const current =
      playerReady && playerRef.current
        ? playerRef.current.getCurrentTime() || displayTime
        : displayTime;
    onTogglePlay(current);
  };

  const handleScrubChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextSec = Number(e.target.value);
    setDisplayTime(nextSec);
  };

  const handleScrubCommit = (
    e: React.PointerEvent<HTMLInputElement> | React.KeyboardEvent<HTMLInputElement>
  ) => {
    setIsScrubbing(false);
    if (!canControl || !playback?.videoId) return;
    const val = Number((e.currentTarget as HTMLInputElement).value);
    onSeek(val);
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/90 overflow-hidden shadow-xl">
      <div className="relative aspect-video w-full bg-black">
        <div id={containerId} className="h-full w-full" />

        {!playback?.videoId && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/90 text-zinc-400 p-6 text-center">
            <div className="h-14 w-14 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3">
              <Music className="h-7 w-7 text-emerald-400" />
            </div>
            <p className="text-base font-medium text-zinc-200">No track playing right now</p>
            <p className="text-sm text-zinc-500 mt-1">
              Search for a song or paste a YouTube link to start the jam.
            </p>
          </div>
        )}

        {!audioUnlocked && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950/80 backdrop-blur-sm p-6 text-center">
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="group flex items-center gap-3 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold px-6 py-3.5 text-base shadow-lg shadow-emerald-500/20 transition cursor-pointer"
            >
              <Volume2 className="h-5 w-5 transition-transform group-hover:scale-110" />
              Tap to Join Audio
            </button>
            <p className="text-xs text-zinc-400 mt-3 max-w-xs">
              Required by browsers to enable synchronized unmuted playback on mobile and desktop.
            </p>
          </div>
        )}
      </div>

      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {playback?.thumbnail ? (
              <img
                src={playback.thumbnail}
                alt={playback.title}
                className="h-14 w-20 rounded-lg object-cover border border-zinc-800 shrink-0"
              />
            ) : (
              <div className="h-14 w-20 rounded-lg bg-zinc-800 flex items-center justify-center shrink-0">
                <Music className="h-5 w-5 text-zinc-500" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-white truncate">
                {playback?.title || "Waiting for a track"}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 truncate mt-0.5">
                {playback?.addedBy ? `Added by ${playback.addedBy}` : "Queue is empty"}
              </p>
            </div>
          </div>

          {!canControl && (
            <span
              title="Host Only Mode: Only the room host can control playback"
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 px-3 py-1 text-xs font-medium text-amber-300 shrink-0"
            >
              <Lock className="h-3.5 w-3.5" />
              Host Only Mode
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="relative flex items-center" title={!canControl ? "Host Only Mode" : undefined}>
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : Math.max(displayTime, 1)}
              step={1}
              value={displayTime}
              disabled={!canControl || !playback?.videoId}
              onPointerDown={() => setIsScrubbing(true)}
              onPointerUp={handleScrubCommit}
              onKeyUp={handleScrubCommit}
              onChange={handleScrubChange}
              className="w-full accent-emerald-500 h-1.5 bg-zinc-800 rounded-lg cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <div className="flex justify-between text-xs font-mono text-zinc-400">
            <span>{formatTime(displayTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-4 pt-1">
          <button
            type="button"
            onClick={handlePlayPauseClick}
            disabled={!canControl || !playback?.videoId}
            title={!canControl ? "Host Only Mode" : playback?.isPlaying ? "Pause" : "Play"}
            className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {playback?.isPlaying ? (
              <Pause className="h-5 w-5 fill-current" />
            ) : (
              <Play className="h-5 w-5 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onSkip}
            disabled={!canControl || (!playback?.videoId && !hasQueueItems)}
            title={!canControl ? "Host Only Mode" : "Skip to next track"}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <SkipForward className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}