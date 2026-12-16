"use client";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, Paperclip, Trash2 } from "lucide-react";
import { AppFileButton } from "./app-file-button";
import { VoicePlayer } from "./voice-player";
import { AppButton } from "./app-button";
const formats = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"];
/** Purpose: Record speech and release microphone resources when finished. Inputs: File upload handler and disabled state. Output: Recording, preview and retry controls. Side effects: Requests microphone access only after a click. */
export function VoiceRecorder({
  onUpload,
  disabled,
  uploading,
}: {
  onUpload: (file: File) => Promise<unknown>;
  disabled: boolean;
  uploading: boolean;
}) {
  const recorder = useRef<MediaRecorder | null>(null),
    alive = useRef(false),
    requesting = useRef(false);
  const [state, setState] = useState<"idle" | "starting" | "recording">("idle"),
    [message, setMessage] = useState(""),
    [clip, setClip] = useState<File | null>(null);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (state !== "recording") return;
    const start = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      500,
    );
    return () => clearInterval(timer);
  }, [state]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      const r = recorder.current;
      if (r && r.state !== "inactive") r.stop();
      r?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    if (requesting.current || recorder.current?.state === "recording") return;
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setMessage("Recording is unavailable in this browser. Choose an audio file.");
      return;
    }
    const mime = formats.find((type) => MediaRecorder.isTypeSupported(type));
    if (!mime) {
      setMessage("Choose an audio file. This browser cannot record a supported format.");
      return;
    }
    requesting.current = true;
    setState("starting");
    setMessage("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 });
      recorder.current = r;
      const parts: Blob[] = [];
      let bytes = 0,
        failed = false;
      r.ondataavailable = (e) => {
        if (!e.data.size) return;
        bytes += e.data.size;
        if (bytes > 10 * 1024 * 1024) {
          failed = true;
          if (r.state !== "inactive") r.stop();
          return;
        }
        parts.push(e.data);
      };
      r.onerror = () => {
        failed = true;
        if (r.state !== "inactive") r.stop();
        r.stream.getTracks().forEach((t) => t.stop());
      };
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        if (!alive.current) return;
        setState("idle");
        if (failed || !parts.length) {
          setMessage("Recording could not be saved. Try a shorter clip.");
          return;
        }
        const type = mime.split(";")[0]!,
          ext = type === "audio/mp4" ? "m4a" : type.split("/")[1];
        setClip(
          new File(
            parts,
            `Voice-${new Date().toISOString().replaceAll(":", "-")}.${ext}`,
            { type },
          ),
        );
      };
      setElapsed(0);
      r.start(500);
      setState("recording");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (alive.current) {
        setMessage("Microphone unavailable. Check permission or choose an audio file.");
        setState("idle");
      }
    } finally {
      requesting.current = false;
    }
  }
  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-xs text-text-secondary" role="status">
        {state === "recording"
          ? "Recording · " +
            Math.floor(elapsed / 60) +
            ":" +
            String(elapsed % 60).padStart(2, "0")
          : clip
            ? "Preview your recording, then attach or discard it."
            : "Record or choose audio to preview before attaching."}
      </p>
      {clip && <VoicePlayer src={clip} label="Recording preview" />}
      <div className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
        {state === "recording" ? (
          <AppButton
            variant="danger"
            onClick={() => {
              const r = recorder.current;
              if (r?.state === "recording") r.stop();
            }}
          >
            <Square className="size-4" aria-hidden />
            Stop recording
          </AppButton>
        ) : clip ? null : (
          <AppButton
            size="sm"
            variant="primary"
            disabled={disabled || state === "starting"}
            onClick={() => void start()}
          >
            <Mic className="size-4" aria-hidden />
            {state === "starting" ? "Opening microphone…" : "Record voice"}
          </AppButton>
        )}
        {!clip && state === "idle" && (
          <AppFileButton
            label="Choose audio file"
            accept=".webm,.ogg,.opus,.m4a,.mp4,.wav"
            disabled={disabled}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (!file) return;
              if (!file.size || file.size > 10 * 1024 * 1024) {
                setMessage("Choose audio between 1 byte and 10 MiB.");
                return;
              }
              setMessage("");
              setClip(file);
            }}
          >
            Choose audio
          </AppFileButton>
        )}
        {clip && (
          <>
            <AppButton
              size="sm"
              disabled={disabled}
              onClick={async () => {
                try {
                  await onUpload(clip);
                  setClip(null);
                  setMessage("Voice attached.");
                } catch {
                  setMessage("Upload failed. Your recording is ready to retry.");
                }
              }}
            >
              <Paperclip className="size-4" aria-hidden />
              {uploading ? "Attaching…" : "Attach recording"}
            </AppButton>
            <AppButton
              variant="secondary"
              size="sm"
              disabled={disabled}
              onClick={() => {
                setMessage("");
                setClip(null);
              }}
            >
              <Trash2 className="size-4" aria-hidden />
              Discard
            </AppButton>
          </>
        )}
      </div>

      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
