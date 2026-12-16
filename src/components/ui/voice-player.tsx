"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppButton } from "./app-button";
import { AppInput } from "./app-input";
import { AudioLines } from "lucide-react";

function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}
/** Purpose: Play a draft or an attached voice note with the same controls. Inputs: File or signed URL, accessible label and optional retry. Output: Audio transport. Side effects: Releases local object URLs on teardown. */
export function VoicePlayer({
  label,
  src,
  refresh,
}: {
  label: string;
  src: string | File;
  refresh?: () => void;
}) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false),
    [elapsed, setElapsed] = useState(0),
    [duration, setDuration] = useState(0),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    audio.src = url;
    return () => {
      audio.pause();
      if (typeof src !== "string") URL.revokeObjectURL(url);
    };
  }, [src]);
  function play(restart = false) {
    const audio = ref.current;
    if (!audio) return;
    if (restart) audio.currentTime = 0;
    if (!restart && !audio.paused) audio.pause();
    else void audio.play().catch(() => setFailed(true));
  }
  return (
    <div
      role="group"
      aria-label={label}
      className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border-2 border-border bg-surface p-2"
      dir="ltr"
    >
      <audio
        hidden
        ref={ref}
        preload="metadata"
        onPlay={() => {
          setPlaying(true);
          setFailed(false);
        }}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
        onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          if (Number.isFinite(e.currentTarget.duration))
            setDuration(e.currentTarget.duration);
        }}
        onEnded={(e) => {
          setPlaying(false);
          setDuration(e.currentTarget.currentTime);
        }}
      />
      <AppIconButton
        label={playing ? "Pause voice note" : "Play voice note"}
        className="bg-brand text-quest-contrast"
        onClick={() => play()}
      >
        {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      </AppIconButton>
      <div className="grid min-w-0 gap-1">
        {duration > 0 ? (
          <AppInput
            aria-label="Seek voice note"
            type="range"
            min={0}
            max={duration}
            step={0.05}
            value={Math.min(duration, elapsed)}
            onChange={(e) => {
              if (ref.current) ref.current.currentTime = Number(e.target.value);
            }}
            className="h-5 min-h-0 w-full cursor-pointer border-0 bg-transparent p-0 accent-brand shadow-none"
          />
        ) : (
          <AudioLines aria-hidden className="mx-auto size-5 text-brand" />
        )}
        <span className="text-center font-mono text-xs tabular-nums text-text-secondary">
          {clock(elapsed)}
          {duration > 0 ? " / " + clock(duration) : ""}
        </span>
      </div>
      <AppIconButton label="Replay" onClick={() => play(true)}>
        <RotateCcw className="size-4" />
      </AppIconButton>
      {failed && (
        <div className="col-span-full text-xs text-error" role="alert">
          Could not play this recording.{" "}
          {refresh && (
            <AppButton size="sm" variant="secondary" onClick={refresh}>
              Refresh audio
            </AppButton>
          )}
        </div>
      )}
    </div>
  );
}
