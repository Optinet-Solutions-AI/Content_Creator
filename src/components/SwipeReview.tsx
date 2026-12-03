"use client";

import { useEffect, useRef, useState } from "react";

export interface SwipeItem {
  id: string;
  src: string;
  title: string;
  /** Tailwind aspect class for the picture, e.g. aspect-[9/16]. */
  shape: string;
  /** Extra line under the title, such as what the shot shows. */
  caption?: string;
}

/**
 * Review pictures one at a time, full size: keep (swipe right, →) or throw out (swipe left, ←).
 * A note typed before throwing out is passed on, so "throw out" can also mean "redo with this change".
 */
export default function SwipeReview({
  items,
  keepLabel,
  dropLabel,
  dropHint,
  onKeep,
  onDrop,
  onClose,
  done,
}: {
  items: SwipeItem[];
  keepLabel: string;
  dropLabel: string;
  /** Shown under the note box: what throwing out does and costs. */
  dropHint: string;
  onKeep: (id: string) => Promise<void> | void;
  onDrop: (id: string, note?: string) => Promise<void> | void;
  onClose: () => void;
  /** What to say once every picture has been reviewed. */
  done: (kept: number, dropped: number) => string;
}) {
  // The queue is fixed when the review opens, so pictures redone meanwhile do not jump in.
  const [queue] = useState(items);
  const [at, setAt] = useState(0);
  const [kept, setKept] = useState(0);
  const [dropped, setDropped] = useState(0);
  const [note, setNote] = useState("");
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState<"" | "left" | "right">("");
  const start = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const item = queue[at];

  async function decide(way: "left" | "right") {
    if (!item || leaving) return;
    setLeaving(way);
    const n = note.trim() || undefined;
    // Let the card fly off before the next one shows; the work itself carries on in the background.
    setTimeout(() => {
      setLeaving("");
      setDx(0);
      setNote("");
      setAt((i) => i + 1);
    }, 220);
    if (way === "right") {
      setKept((k) => k + 1);
      await onKeep(item.id);
    } else {
      setDropped((d) => d + 1);
      await onDrop(item.id, n);
    }
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") decide("right");
      else if (e.key === "ArrowLeft") decide("left");
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const offset = leaving === "right" ? 700 : leaving === "left" ? -700 : dx;
  const tint = offset > 60 ? "ring-ok" : offset < -60 ? "ring-redo" : "ring-white/10";

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/85 p-4" role="dialog" aria-modal="true" aria-label="Review one by one">
      <div className="flex w-full max-w-md items-center justify-between pb-3 text-sm text-white">
        <span className="font-semibold">{item ? `${at + 1} of ${queue.length}` : "All reviewed"}</span>
        <button onClick={onClose} className="font-medium text-haze hover:text-white">
          Close
        </button>
      </div>

      {item ? (
        <>
          <div
            className={`relative w-full max-w-md touch-none select-none overflow-hidden rounded-xl bg-[#0c141b] shadow-2xl ring-4 ${tint} ${item.shape}`}
            style={{
              maxHeight: "62vh",
              transform: `translateX(${offset}px) rotate(${offset / 25}deg)`,
              transition: dragging ? "none" : "transform 200ms ease-out",
            }}
            onPointerDown={(e) => {
              start.current = e.clientX;
              setDragging(true);
              (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
            onPointerUp={() => {
              const moved = dx;
              start.current = null;
              setDragging(false);
              if (moved > 110) decide("right");
              else if (moved < -110) decide("left");
              else setDx(0);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.src} alt={item.title} draggable={false} className="h-full w-full object-contain" />
            {offset > 60 && <span className="absolute left-4 top-4 rounded bg-ok px-2 py-1 text-sm font-bold text-white">{keepLabel}</span>}
            {offset < -60 && <span className="absolute right-4 top-4 rounded bg-redo px-2 py-1 text-sm font-bold text-white">{dropLabel}</span>}
          </div>
          <div className="mt-3 w-full max-w-md text-white">
            <p className="font-semibold">{item.title}</p>
            {item.caption && <p className="line-clamp-2 text-sm text-haze">{item.caption}</p>}
            <label htmlFor="swipe-note" className="mt-3 block text-xs font-medium text-haze">
              What to change <span className="font-normal">optional</span>
            </label>
            <textarea
              id="swipe-note"
              rows={1}
              className="mt-1 w-full resize-none rounded-md border border-white/20 bg-white/10 px-3 py-2 text-sm text-white outline-none focus:border-white/60"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <p className="mt-1 text-xs text-haze">{dropHint}</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button className="btn border border-redo/60 bg-redo/15 py-3 text-white hover:bg-redo/30" onClick={() => decide("left")}>
                ← {dropLabel}
              </button>
              <button className="btn bg-ok py-3 text-white hover:bg-ok/90" onClick={() => decide("right")}>
                {keepLabel} →
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-haze">Swipe, or use the arrow keys.</p>
          </div>
        </>
      ) : (
        <div className="w-full max-w-md rounded-xl bg-sheet p-6 text-center">
          <p className="text-lg font-semibold">{done(kept, dropped)}</p>
          <button className="btn btn-go mt-4" onClick={onClose}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}
