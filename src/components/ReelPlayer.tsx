"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Plays the clips one after another as if they were already joined,
 * cutting each at its shot length (a clip can be longer than its shot).
 */
export default function ReelPlayer({ clips }: { clips: { src: string; seconds: number }[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (playing) video.current?.play().catch(() => setPlaying(false));
  }, [at, playing]);

  if (!clips.length) {
    return <div className="grid aspect-[9/16] w-full place-items-center rounded bg-ink text-sm text-haze">No clips to play yet</div>;
  }

  const index = Math.min(at, clips.length - 1);
  const next = () => {
    if (index + 1 < clips.length) setAt(index + 1);
    else {
      setPlaying(false);
      setAt(0);
    }
  };

  return (
    <div>
      <video
        ref={video}
        key={clips[index].src}
        src={clips[index].src}
        muted
        playsInline
        className="aspect-[9/16] w-full rounded bg-ink object-cover"
        onTimeUpdate={(e) => {
          if (e.currentTarget.currentTime >= clips[index].seconds) next();
        }}
        onEnded={next}
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          className="btn btn-plain"
          onClick={() => {
            if (playing) {
              video.current?.pause();
              setPlaying(false);
            } else setPlaying(true);
          }}
        >
          {playing ? "Pause" : "Play it through"}
        </button>
        <span className="text-xs text-graphite">
          Shot {index + 1} of {clips.length}
        </span>
      </div>
    </div>
  );
}
