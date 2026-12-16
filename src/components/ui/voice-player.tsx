"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, LoaderCircle } from "lucide-react";
import { AppIconButton } from "./app-icon-button";
import { AppButton } from "./app-button";
import { AppSlider } from "./app-slider";

function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

const speeds = [1, 1.25, 1.5, 2];
let active: HTMLAudioElement | null = null;

/** Purpose: Play a private draft or attached recording with a shared transport.
 * Inputs: Local file or signed URL, accessible label and optional URL renewal.
 * Output: Custom seek, replay, speed, time and playback controls.
 * Side effects: Pauses other voice players and releases local media on teardown.
 */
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
    [failed, setFailed] = useState(false),
    [waiting, setWaiting] = useState(false),
    [speed, setSpeed] = useState(1);
  useEffect(() => {
    const audio = ref.current!;
    const url = typeof src === "string" ? src : URL.createObjectURL(src);
    audio.src = url;
    return () => {
      if (active === audio) active = null;
      audio.pause();
      audio.removeAttribute("src");
      if (typeof src !== "string") URL.revokeObjectURL(url);
    };
  }, [src]);

  function play(restart = false) {
    const audio = ref.current;
    if (!audio) return;
    if (!restart && !audio.paused) {
      audio.pause();
      return;
    }
    if (audio.error) audio.load();
    if (restart || audio.ended) audio.currentTime = 0;
    audio.playbackRate = speed;
    void audio.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFailed(true);
      setWaiting(false);
      setPlaying(false);
    });
  }
  function readDuration(audio: HTMLAudioElement) {
    // MediaRecorder WebM files can omit duration. Use the actual buffered end when loaded.
    if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    else if (audio.buffered.length)
      setDuration(audio.buffered.end(audio.buffered.length - 1));
  }
  return (
    <div
      dir="ltr"
      role="group"
      aria-label={label}
      className="@container min-w-0 rounded-lg border-2 border-border bg-surface p-2"
    >
      <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 @min-[26rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto]">
        <audio
          hidden
          ref={ref}
          preload={typeof src === "string" ? "none" : "metadata"}
          onLoadStart={() => {
            setDuration(0);
            setElapsed(0);
            setFailed(false);
            setWaiting(false);
            setPlaying(false);
          }}
          onPlay={(e) => {
            if (active && active !== e.currentTarget) active.pause();
            active = e.currentTarget;
            setPlaying(true);
            setFailed(false);
          }}
          onPlaying={() => setWaiting(false)}
          onWaiting={() => setWaiting(true)}
          onPause={() => {
            setPlaying(false);
            setWaiting(false);
          }}
          onError={() => {
            setFailed(true);
            setPlaying(false);
            setWaiting(false);
          }}
          onTimeUpdate={(e) => {
            setElapsed(e.currentTarget.currentTime);
            readDuration(e.currentTarget);
          }}
          onProgress={(e) => readDuration(e.currentTarget)}
          onDurationChange={(e) => readDuration(e.currentTarget)}
          onEnded={(e) => {
            setPlaying(false);
            setDuration(e.currentTarget.currentTime);
            setWaiting(false);
          }}
        />
        <AppIconButton
          label={playing ? "Pause voice note" : "Play voice note"}
          className="border-brand-hover bg-brand text-quest-contrast hover:bg-brand-hover hover:text-quest-contrast"
          onClick={() => play()}
        >
          {waiting && playing ? (
            <LoaderCircle className="size-5 motion-safe:animate-spin" />
          ) : playing ? (
            <Pause className="size-5 fill-current" />
          ) : (
            <Play className="size-5 fill-current" />
          )}
        </AppIconButton>
        <AppSlider
          label="Seek voice note"
          value={elapsed}
          max={duration}
          step={0.05}
          valueText={clock(elapsed) + " / " + clock(duration)}
          onChange={(next) => {
            if (ref.current) {
              ref.current.currentTime = next;
              setElapsed(next);
            }
          }}
        />
        <AppIconButton
          label="Replay"
          title="Replay"
          className="border-transparent bg-transparent shadow-none"
          onClick={() => play(true)}
        >
          <RotateCcw className="size-4" />
        </AppIconButton>
        <div className="col-span-full flex items-center justify-between gap-1 @min-[26rem]:col-span-1">
          <span className="ps-1 font-mono text-xs font-semibold tabular-nums text-text-secondary">
            {clock(elapsed)} / {duration ? clock(duration) : "--:--"}
          </span>
          <AppButton
            variant="ghost"
            size="sm"
            className="min-w-12 px-2 font-mono text-brand"
            aria-label={"Playback speed " + speed + "×"}
            onClick={() => {
              const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length]!;
              if (ref.current) ref.current.playbackRate = next;
              setSpeed(next);
            }}
          >
            {speed}×
          </AppButton>
        </div>
      </div>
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
