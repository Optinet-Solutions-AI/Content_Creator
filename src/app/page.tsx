"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/models";
import type { Stage } from "@/lib/types";

interface Row {
  id: string;
  title: string;
  stage: Stage;
  done: boolean;
  shots: number;
  seconds: number;
  spent: number;
  cover: string | null;
}

const STAGE_LABEL: Record<Stage, string> = {
  breakdown: "Shot list",
  frames: "Frames to approve",
  draft: "Draft to check",
  final: "Final clips",
};

export default function Videos() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Row[]>("/api/projects").then(setRows, (e) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8">
      <h1 className="text-2xl font-bold tracking-tight">Videos</h1>
      {error && <p className="mt-4 text-sm text-redo">{error}</p>}

      {rows?.length === 0 && (
        <div className="mt-8 max-w-xl rounded-lg border border-dashed border-ink/30 p-8">
          <p className="text-lg font-semibold">No videos yet.</p>
          <p className="mt-2 text-sm text-graphite">
            Pick an ad you like, add your product photo, and approve each frame before any video is paid for.
          </p>
          <Link href="/new" className="btn btn-go mt-5">
            Make the first video
          </Link>
        </div>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        {rows?.map((r) => (
          <li key={r.id}>
            <Link href={`/v/${r.id}`} className="group block">
              <div className="aspect-[9/16] overflow-hidden rounded-md bg-ink">
                {r.cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.cover} alt="" className="h-full w-full object-cover transition-opacity group-hover:opacity-85" />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-haze">No frames yet</div>
                )}
              </div>
              <p className="mt-2 truncate text-sm font-semibold">{r.title}</p>
              <p className="text-xs text-graphite">
                {r.done ? "Finished" : STAGE_LABEL[r.stage]}, {r.shots} shots, {r.seconds}s
              </p>
              <p className="text-xs text-graphite">{r.spent ? `${money(r.spent)} spent` : "Nothing spent"}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
