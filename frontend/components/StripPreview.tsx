"use client";

import { useEffect, useRef, useState } from "react";
import Wordmark from "./Wordmark";

const FORMATS = [
  { ext: "png", label: "PNG", mime: "image/png" },
  { ext: "jpg", label: "JPG", mime: "image/jpeg" },
] as const;

export default function StripPreview({
  resultUrl,
  videoUrl,
  gifUrl,
  photoCount,
  shotTimes,
  timerSeconds,
  onRestart,
}: {
  resultUrl: string;
  videoUrl: string | null;
  gifUrl: string | null;
  photoCount: number;
  shotTimes: number[];
  timerSeconds: number;
  onRestart: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [framedVideoUrl, setFramedVideoUrl] = useState<string | null>(null);
  const holdAfterShotSeconds = 0;

  useEffect(() => {
    if (!videoUrl || typeof MediaRecorder === "undefined") return;
    let cancelled = false;
    const sources = Array.from({ length: photoCount }, () => {
      const source = document.createElement("video");
      source.src = videoUrl;
      source.muted = true;
      source.playsInline = true;
      return source;
    });
    Promise.all(sources.map((source) => new Promise<void>((resolve) => {
      source.onloadedmetadata = () => resolve();
    }))).then(async () => {
      if (cancelled) return;
      const cellWidth = 360;
      const cellHeight = 270;
      const columns = photoCount > 4 ? 2 : 1;
      const rows = Math.ceil(photoCount / columns);
      const footerHeight = 72;
      const canvas = document.createElement("canvas");
      canvas.width = columns * cellWidth + (columns + 1) * 16;
      canvas.height = rows * cellHeight + (rows + 1) * 16 + footerHeight;
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(30);
      if (!ctx || !stream) return;
      const type = ["video/webm;codecs=vp9", "video/webm"].find((value) => MediaRecorder.isTypeSupported(value)) || "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType: type });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder.onstop = () => {
        if (!cancelled) setFramedVideoUrl(URL.createObjectURL(new Blob(chunks, { type })));
      };
      const starts = sources.map((_, index) => Math.max(0, (shotTimes[index] ?? 0) - timerSeconds));
      const ends = sources.map((source, index) => Math.min(source.duration, (shotTimes[index] ?? source.duration) + holdAfterShotSeconds));
      const durations = ends.map((end, index) => Math.max(0.2, end - starts[index]));
      // Repeat each shot clip twice in the exported strip video.
      const exportDuration = Math.max(...durations) * 2;
      sources.forEach((source, index) => {
        source.currentTime = starts[index];
        source.ontimeupdate = () => {
          if (source.currentTime >= ends[index] - 0.03) {
            source.currentTime = starts[index];
            void source.play();
          }
        };
      });
      const startedAt = performance.now();
      const draw = () => {
        if (cancelled) return;
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let index = 0; index < photoCount; index++) {
          const row = Math.floor(index / columns);
          const column = index % columns;
          const x = 16 + column * cellWidth;
          const y = 16 + row * cellHeight;
          ctx.save();
          ctx.translate(x + cellWidth, y);
          ctx.scale(-1, 1);
          ctx.drawImage(sources[index], 0, 0, cellWidth, cellHeight);
          ctx.restore();
        }
        ctx.fillStyle = "#E5342A";
        ctx.font = "bold 22px Arial";
        ctx.fillText("PB&K", 20, canvas.height - 26);
        ctx.fillStyle = "#FCEFCB";
        ctx.font = "16px Arial";
        ctx.textAlign = "right";
        ctx.fillText(new Date().toLocaleDateString(), canvas.width - 20, canvas.height - 26);
        ctx.textAlign = "left";
        if (performance.now() - startedAt < exportDuration * 1000) requestAnimationFrame(draw);
        else recorder.stop();
      };
      recorder.start();
      await Promise.all(sources.map((source) => source.play().catch(() => undefined)));
      draw();
    });
    return () => { cancelled = true; };
  }, [videoUrl, photoCount, shotTimes, timerSeconds]);

  function download(ext: (typeof FORMATS)[number]["ext"], mime: string) {
    if (ext === "png") {
      const a = document.createElement("a");
      a.href = resultUrl;
      a.download = "pb-and-k-strip.png";
      a.click();
      return;
    }

    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current ?? document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `pb-and-k-strip.${ext}`;
          a.click();
          URL.revokeObjectURL(url);
        },
        mime,
        0.95
      );
    };
    img.src = resultUrl;
  }

  return (
    <div className="safe-area-page flex min-h-dvh flex-col bg-cream px-6 py-8 sm:px-10 sm:py-10">
      <Wordmark size="sm" />

      <div className="flex flex-1 flex-col items-center justify-center gap-8 pt-10 md:flex-row md:gap-16 md:pt-0">
        <div className="flex flex-col items-center gap-4">
          {videoUrl ? (
            <div className={`${photoCount > 4 ? "w-[360px] sm:w-[460px]" : "w-[220px] sm:w-[260px]"} overflow-hidden rounded-2xl border-[10px] border-black bg-black`} aria-label="Animated video strip">
              <div className={`grid gap-[3px] bg-black p-[3px] ${photoCount > 4 ? "grid-cols-2" : "grid-cols-1"}`}>
                {Array.from({ length: photoCount }, (_, index) => (
                  <video
                    key={index}
                    src={videoUrl}
                    autoPlay
                    muted
                    playsInline
                    preload="auto"
                    className="aspect-[4/3] w-full object-cover"
                    style={{ transform: "scaleX(-1)" }}
                    onLoadedMetadata={(event) => {
                      const time = shotTimes[index];
                      if (time !== undefined) event.currentTarget.currentTime = Math.max(0, time - timerSeconds);
                    }}
                    onCanPlay={(event) => {
                      const time = shotTimes[index];
                      if (time !== undefined && event.currentTarget.currentTime < Math.max(0, time - timerSeconds)) {
                        event.currentTarget.currentTime = Math.max(0, time - timerSeconds);
                      }
                    }}
                    onTimeUpdate={(event) => {
                      const captureTime = shotTimes[index];
                      const start = captureTime === undefined ? undefined : Math.max(0, captureTime - timerSeconds);
                      const end = captureTime === undefined ? undefined : captureTime + holdAfterShotSeconds;
                      if (start !== undefined && end !== undefined && end > start && event.currentTarget.currentTime >= end) {
                        event.currentTarget.currentTime = start;
                        void event.currentTarget.play();
                      }
                    }}
                    onEnded={(event) => {
                      const captureTime = shotTimes[index];
                      const start = captureTime === undefined ? undefined : Math.max(0, captureTime - timerSeconds);
                      if (start !== undefined) {
                        event.currentTarget.currentTime = start;
                        void event.currentTarget.play();
                      }
                    }}
                    aria-label={`Video shot ${index + 1}`}
                  />
                ))}
              </div>
              <div className="flex items-end justify-between bg-black px-3 py-2 text-[10px] text-cream">
                <span className="font-bold text-red">PB&amp;K</span>
                <span>{new Date().toLocaleDateString()}</span>
              </div>
            </div>
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={resultUrl} alt="Your photobooth strip" className="max-h-[55vh] max-w-[85vw] rounded-2xl sm:max-h-[65vh]" />
          )}
          <canvas ref={canvasRef} className="hidden" />

        </div>

        <div className="flex flex-col items-center gap-6">
          <h2 className="text-center font-display text-6xl font-black leading-[0.95] text-red sm:text-7xl md:text-left">
            strip
            <br />
            is
            <br />
            ready
          </h2>
          <div className="flex flex-wrap justify-center gap-3">
            <button onClick={() => download("jpg", "image/jpeg")} className="btn-red px-6 py-2.5 text-sm font-bold">
              download image
            </button>
            {videoUrl && (framedVideoUrl ? (
              <a href={framedVideoUrl} download="pb-and-k-strip-video.webm" className="btn-red px-6 py-2.5 text-sm font-bold">download video</a>
            ) : (
              <button disabled className="btn-red cursor-wait px-6 py-2.5 text-sm font-bold opacity-60">preparing video&hellip;</button>
            ))}
            {gifUrl && <a href={gifUrl} download="pb-and-k-shots.gif" className="btn-red px-6 py-2.5 text-sm font-bold">download GIF</a>}
          </div>
          <button onClick={onRestart} className="font-display text-lg font-black text-red underline decoration-dotted underline-offset-4">
            take another
          </button>
        </div>
      </div>
    </div>
  );
}
