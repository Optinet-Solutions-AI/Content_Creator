"use client";

import { useEffect, useRef } from "react";

/** A centred dialog over a soft blurred backdrop. Escape or a click outside closes it; focus starts inside. */
export default function Modal({
  title,
  onClose,
  children,
  width = 460,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      before?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="fadein fixed inset-0 z-50 grid place-items-center bg-[#2a2440]/25 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="pop w-full rounded-3xl bg-white p-7 shadow-[0_30px_80px_-20px_rgba(80,60,140,0.35)]"
        style={{ maxWidth: width }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <button onClick={onClose} className="-mt-1 -mr-2 grid h-8 w-8 place-items-center rounded-full text-graphite hover:bg-table hover:text-ink" aria-label="Close">
            ×
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
