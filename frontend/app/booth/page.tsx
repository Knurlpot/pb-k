"use client";

import { useState } from "react";
import CountSelector from "@/components/CountSelector";
import TimerSelector from "@/components/TimerSelector";
import Camera from "@/components/Camera";
import ReviewShots, { Adjustments } from "@/components/ReviewShots";
import StripPreview from "@/components/StripPreview";
import Wordmark from "@/components/Wordmark";
import { buildGif, buildStrip } from "@/lib/api";
import { FilterId, LayoutId, StripColor } from "@/lib/filters";

type Step =
  | "count"
  | "timer"
  | "capture"
  | "review"
  | "processing"
  | "result"
  | "error";

export default function BoothPage() {
  const [step, setStep] = useState<Step>("count");
  const [count, setCount] = useState(4);
  const [timerSeconds, setTimerSeconds] = useState(3);
  const [photos, setPhotos] = useState<string[]>([]);
  const [retakeIndex, setRetakeIndex] = useState<number | null>(null);
  const [adjustments, setAdjustments] = useState<Adjustments>({
    invert: false,
    brightness: 1,
    contrast: 1,
  });
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [gifUrl, setGifUrl] = useState<string | null>(null);
  const [shotTimes, setShotTimes] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function restart() {
    setStep("count");
    setPhotos([]);
    setRetakeIndex(null);
    setResultUrl(null);
    setErrorMsg(null);
    setAdjustments({ invert: false, brightness: 1, contrast: 1 });
  }

  async function handleDevelop(
    photoOrder: string[],
    filter: FilterId,
    layout: LayoutId,
    finalAdjustments: Adjustments,
    mirrored: boolean,
    stripColor: StripColor
  ) {
    setStep("processing");
    try {
      setPhotos(photoOrder);
      const [url, gif] = await Promise.all([
        buildStrip(
          photoOrder,
          filter,
          layout,
          finalAdjustments,
          "png",
          mirrored,
          stripColor
        ),
        buildGif(photoOrder).catch(() => null),
      ]);
      setResultUrl(url);
      setGifUrl(gif);
      setStep("result");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong.");
      setStep("error");
    }
  }

  function handleBack() {
    if (step === "count") window.location.href = "/";
    else if (step === "timer") setStep("count");
    else if (step === "capture") setStep("timer");
    else if (step === "review") { setPhotos([]); setStep("capture"); }
  }

  if (step === "count") {
    return <CountSelector onChoose={(n) => { setCount(n); setStep("timer"); }} onBack={handleBack} />;
  }

  if (step === "timer") {
    return (
      <TimerSelector
        onChoose={(s) => {
          setTimerSeconds(s);
          setStep("capture");
        }}
        onBack={handleBack}
      />
    );
  }

  if (step === "capture") {
    return (
      <Camera
        count={count}
        mode="camera"
        timerSeconds={timerSeconds}
        retakeIndex={retakeIndex}
        initialPhotos={photos}
          onComplete={(p, video, times) => {
          if (retakeIndex !== null) {
            const nextPhotos = [...photos];
            nextPhotos[retakeIndex] = p[0];
            setPhotos(nextPhotos);
            setRetakeIndex(null);
            setStep("review");
            return;
          }

          setPhotos(p);
          if (video) setVideoUrl(URL.createObjectURL(video));
          if (times) setShotTimes(times);
          setStep("review");
        }}
        onBack={handleBack}
      />
    );
  }

  if (step === "review") {
    return (
      <ReviewShots
        photos={photos}
        onPhotosChange={(nextPhotos) => {
          // Keep each video's capture timestamp attached to its photo when shots are swapped.
          const nextTimes = nextPhotos.map((photo) => {
            const originalIndex = photos.indexOf(photo);
            return originalIndex >= 0 ? shotTimes[originalIndex] ?? 0 : 0;
          });
          setPhotos(nextPhotos);
          setShotTimes(nextTimes);
        }}
        onRetake={(index) => {
          setRetakeIndex(index);
          setStep("capture");
        }}
        onDone={(adj) => {
          setAdjustments(adj);
          void handleDevelop(photos, "original", photos.length > 4 ? "grid" : "strip", adj, false, "black");
        }}
        onBack={handleBack}
      />
    );
  }

  if (step === "processing") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-6 text-center">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-red/30 border-t-red" />
        <p className="font-display text-3xl font-black text-red">developing your strip&hellip;</p>
      </div>
    );
  }

  if (step === "error") {
    return (
      <div className="flex min-h-screen flex-col bg-cream px-8 py-10">
        <Wordmark size="sm" />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <p className="font-display text-3xl font-black text-red">that didn&apos;t develop right</p>
          <p className="max-w-sm text-ink/70">{errorMsg}</p>
          <button onClick={restart} className="btn-red px-8 py-3 text-lg font-bold">
            try again
          </button>
        </div>
      </div>
    );
  }

  if (step === "result" && resultUrl) {
    return <StripPreview resultUrl={resultUrl} videoUrl={videoUrl} gifUrl={gifUrl} photoCount={photos.length} shotTimes={shotTimes} timerSeconds={timerSeconds} onRestart={restart} />;
  }

  return null;
}
