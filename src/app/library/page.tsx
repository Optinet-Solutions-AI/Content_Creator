"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { money } from "@/lib/models";
import { addDays, at, dayLabel, ymd } from "@/lib/dates";
import { PLATFORM_NAME, PLATFORMS, type Folder, type Platform, type ProjectState, type Stage } from "@/lib/types";
import { AutoPostOption } from "@/components/ComingSoon";

interface Row {
  id: string;
  title: string;
  stage: Stage;
  done: boolean;
  shots: number;
  seconds: number;
  spent: number;
  cover: string | null;
  /** The finished file, once it exists: the joined video, or the picked image. */
  video: string | null;
  kind: "video" | "image";
  brand_id: string | null;
  folder_id: string | null;
}

type Filter = "all" | "finished" | "progress";
type Kind = "all" | "video" | "image";
/** "all" shows every brand in its own section; "none" is work with no brand. */
type BrandPick = "all" | "none" | string;
/** "all" is every folder; "none" is work outside any folder. */
type FolderPick = "all" | "none" | string;

interface BrandLite {
  id: string;
  name: string;
  website: string;
}

/** Where an unfinished video is up to. It plays here only once its final clips are joined. */
const STAGE_LABEL: Record<Stage, string> = {
  breakdown: "Not finished, step 1 of 4",
  frames: "Not finished, step 2 of 4",
  draft: "Not finished, step 3 of 4",
  final: "Not finished, step 4 of 4",
};

/** The panel beside the library for one piece: see it, download it, open it, or share it to a date. */
function Panel({
  row,
  onClose,
  brands,
  folders,
  onMove,
}: {
  row: Row;
  onClose: () => void;
  brands: BrandLite[];
  folders: Folder[];
  onMove: (patch: { brand_id?: string | null; folder_id?: string | null }) => Promise<void>;
}) {
  const [brief, setBrief] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [platforms, setPlatforms] = useState<Platform[]>(["instagram"]);
  const [day, setDay] = useState(ymd(addDays(new Date(), 1)));
  const [time, setTime] = useState("10:00");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState("");
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<ProjectState>(`/api/projects/${row.id}`).then(
      (st) => setBrief(st.project.idea || st.project.summary || st.scenes[0]?.shot || ""),
      () => setBrief(""),
    );
  }, [row.id]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const save = (status: "scheduled" | "draft") =>
    run("Saving", async () => {
      if (!platforms.length) throw new Error("Pick at least one place to post.");
      await api("/api/posts", { json: { project_id: row.id, caption, platforms, scheduled_at: at(day, time), status } });
      setDone(status === "scheduled" ? `Scheduled for ${dayLabel(day)} at ${time}.` : "Saved as a draft on the calendar.");
      setSharing(false);
    });

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/40" role="dialog" aria-modal="true" aria-label={row.title} onClick={onClose}>
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-sheet shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="truncate font-semibold">{row.title}</p>
          <button onClick={onClose} className="text-sm font-medium text-graphite hover:text-ink">
            Close
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div className="grid place-items-center rounded-lg bg-ink p-2">
            {row.video && row.kind === "video" ? (
              <video src={row.video} poster={row.cover ?? undefined} controls autoPlay playsInline className="aspect-[9/16] max-h-[52vh] rounded" />
            ) : row.video || row.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={row.video ?? row.cover ?? ""} alt={row.title} className="max-h-[52vh] rounded object-contain" />
            ) : (
              <div className="grid aspect-[9/16] h-64 place-items-center text-sm text-haze">No frames yet</div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {row.video ? (
              <a className="btn btn-plain" href={`${row.video}?download`}>
                Download
              </a>
            ) : (
              <span className="btn btn-plain cursor-default opacity-50" title="Not finished yet">
                Download
              </span>
            )}
            <Link className="btn btn-plain" href={`/v/${row.id}`}>
              Open in editor
            </Link>
          </div>

          {done && (
            <p className="rounded-md bg-ok/10 px-3 py-2 text-sm text-ok">
              {done}{" "}
              <Link href="/calendar" className="font-semibold underline">
                See the calendar
              </Link>
            </p>
          )}

          {!sharing ? (
            <button className="btn btn-go w-full" disabled={!row.video} onClick={() => setSharing(true)}>
              {row.video ? "Share" : "Finish it to share it"}
            </button>
          ) : (
            <div className="space-y-4 rounded-lg border border-line p-4">
              <fieldset>
                <legend className="label">Post to</legend>
                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => {
                    const on = platforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPlatforms(on ? platforms.filter((x) => x !== p) : [...platforms, p])}
                        className={`rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40"}`}
                      >
                        {PLATFORM_NAME[p]}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="share-day">
                    Date
                  </label>
                  <input id="share-day" type="date" className="field" value={day} onChange={(e) => setDay(e.target.value)} />
                </div>
                <div>
                  <label className="label" htmlFor="share-time">
                    Time
                  </label>
                  <input id="share-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
              </div>
              <div>
                <div className="flex items-end justify-between">
                  <label className="label" htmlFor="share-caption">
                    Caption
                  </label>
                  <button
                    type="button"
                    className="mb-1 text-xs font-semibold text-brand hover:underline"
                    disabled={Boolean(busy)}
                    onClick={() =>
                      run("Writing", async () => {
                        const r = await api<{ caption: string }>("/api/posts/caption", { json: { project_id: row.id, campaign_id: null, platforms, note: "" } });
                        setCaption(r.caption);
                      })
                    }
                  >
                    {busy === "Writing" ? "Writing" : caption ? "Rewrite with AI" : "Write with AI"}
                  </button>
                </div>
                <textarea id="share-caption" rows={5} className="field" value={caption} onChange={(e) => setCaption(e.target.value)} />
              </div>
              <AutoPostOption />
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-plain" disabled={Boolean(busy)} onClick={() => save("draft")}>
                  Save as draft
                </button>
                <button className="btn btn-go" disabled={Boolean(busy)} onClick={() => save("scheduled")}>
                  {busy === "Saving" ? "Saving" : "Schedule"}
                </button>
              </div>
            </div>
          )}
          {error && <p className="text-sm text-redo">{error}</p>}

          <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
            <div>
              <label className="label" htmlFor="move-brand">
                Brand
              </label>
              <select
                id="move-brand"
                className="field"
                value={row.brand_id ?? ""}
                // A folder belongs to one brand, so moving brands takes it out of its folder.
                onChange={(e) => run("Moving", () => onMove({ brand_id: e.target.value || null, folder_id: null }))}
              >
                <option value="">No brand</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name || b.website}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="move-folder">
                Folder
              </label>
              <select id="move-folder" className="field" value={row.folder_id ?? ""} onChange={(e) => run("Moving", () => onMove({ folder_id: e.target.value || null }))}>
                <option value="">No folder</option>
                {folders
                  .filter((f) => f.brand_id === row.brand_id)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-line pt-4 text-sm">
            <p className="font-semibold">Brief</p>
            <p className="text-graphite">{brief === null ? "Loading" : brief || "No brief saved."}</p>
            <p className="pt-2 text-xs text-graphite">
              {row.kind === "image" ? `Image, ${row.shots} versions` : `Video, ${row.shots} shots, ${row.seconds}s`}, {row.video ? "finished" : "in progress"},{" "}
              {row.spent ? `${money(row.spent)} spent` : "nothing spent"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Card({ r, onOpen }: { r: Row; onOpen: () => void }) {
  return (
    <li>
      <button onClick={onOpen} className="group block w-full text-left" aria-label={`Open ${r.title}`}>
        <div className="relative aspect-[9/16] overflow-hidden rounded-md bg-ink">
          {r.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={r.cover}
              alt=""
              // Image posts are 4:5 or square, so show them whole rather than cropped to the tall card.
              className={`h-full w-full transition-opacity group-hover:opacity-85 ${r.kind === "image" ? "bg-[#e4e8ee] object-contain" : "object-cover"}`}
            />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-haze">No frames yet</div>
          )}
          {r.video && r.kind === "video" && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid h-12 w-12 place-items-center rounded-full bg-ink/70 text-lg text-white ring-2 ring-white/80 group-hover:bg-brand" aria-hidden>
                ▶
              </span>
            </span>
          )}
        </div>
        <p className="mt-2 truncate text-sm font-semibold">{r.title}</p>
        <p className="text-xs text-graphite">
          {r.kind === "image"
            ? `${r.video ? "Finished" : "Picking a version"}, ${r.shots} versions`
            : `${r.video ? "Finished" : STAGE_LABEL[r.stage]}, ${r.shots} shots, ${r.seconds}s`}
        </p>
        <p className="text-xs text-graphite">{r.spent ? `${money(r.spent)} spent` : "Nothing spent"}</p>
      </button>
    </li>
  );
}

function Grid({ rows, onOpen }: { rows: Row[]; onOpen: (r: Row) => void }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {rows.map((r) => (
        <Card key={r.id} r={r} onOpen={() => onOpen(r)} />
      ))}
    </ul>
  );
}

const chip = (on: boolean) =>
  `rounded-full border px-3 py-1 text-sm font-medium ${on ? "border-brand bg-brand/10 text-brand" : "border-line text-graphite hover:border-ink/40 hover:text-ink"}`;

export default function Library() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [brands, setBrands] = useState<BrandLite[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [brand, setBrand] = useState<BrandPick>("all");
  const [folder, setFolder] = useState<FolderPick>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Row | null>(null);
  const [naming, setNaming] = useState<{ id: string | null; name: string } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      api<Row[]>("/api/projects"),
      api<{ current: string | null; brands: BrandLite[] }>("/api/brands"),
      api<Folder[]>("/api/folders").catch(() => [] as Folder[]),
    ]).then(([projects, b, f]) => {
      setRows(projects);
      setBrands(b.brands);
      setFolders(f);
      // Opened from a brand card, else the brand in use.
      const asked = new URLSearchParams(window.location.search).get("brand");
      setBrand(asked && (asked === "all" || b.brands.some((x) => x.id === asked)) ? asked : (b.current ?? "all"));
    }, (e) => setError(e.message));
  }, []);

  const known = new Set(brands.map((b) => b.id));
  /** The brand a row is under: a deleted brand counts as none. */
  const brandOf = (r: Row) => (r.brand_id && known.has(r.brand_id) ? r.brand_id : "none");
  const brandId = brand === "all" || brand === "none" ? null : brand;
  const brandFolders = brand === "all" ? [] : folders.filter((f) => f.brand_id === brandId);
  const folderKnown = new Set(folders.map((f) => f.id));

  const inView = (rows ?? []).filter((r) => {
    if (brand !== "all" && brandOf(r) !== brand) return false;
    if (brand !== "all" && folder !== "all") {
      const f = r.folder_id && folderKnown.has(r.folder_id) ? r.folder_id : "none";
      if (f !== folder) return false;
    }
    if (kind !== "all" && r.kind !== kind) return false;
    if (filter === "finished" && !r.video) return false;
    if (filter === "progress" && r.video) return false;
    return true;
  });

  // One section per brand when looking at all of them, with videos and images apart.
  const sections: { id: string; title: string | null; rows: Row[] }[] =
    brand === "all"
      ? [...brands.map((b) => ({ id: b.id, title: b.name || b.website })), { id: "none", title: "No brand" }]
          .map((s) => ({ ...s, rows: inView.filter((r) => brandOf(r) === s.id) }))
          .filter((s) => s.rows.length)
      : [{ id: brand, title: null, rows: inView }];

  async function move(r: Row, patch: { brand_id?: string | null; folder_id?: string | null }) {
    await api(`/api/projects/${r.id}`, { method: "PATCH", json: patch });
    const next = { ...r, ...patch };
    setRows((all) => all?.map((x) => (x.id === r.id ? next : x)) ?? null);
    setOpen(next);
  }

  async function saveFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!naming?.name.trim()) return;
    setError("");
    try {
      if (naming.id) {
        const f = await api<Folder>(`/api/folders/${naming.id}`, { method: "PATCH", json: { name: naming.name } });
        setFolders((all) => all.map((x) => (x.id === f.id ? f : x)));
      } else {
        const f = await api<Folder>("/api/folders", { json: { name: naming.name, brand_id: brandId } });
        setFolders((all) => [...all, f]);
        setFolder(f.id);
      }
      setNaming(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function deleteFolder(id: string) {
    setError("");
    try {
      await api(`/api/folders/${id}`, { method: "DELETE" });
      setFolders((all) => all.filter((f) => f.id !== id));
      setRows((all) => all?.map((r) => (r.folder_id === id ? { ...r, folder_id: null } : r)) ?? null);
      setFolder("all");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const count = (k: Kind) => (rows ?? []).filter((r) => (brand === "all" || brandOf(r) === brand) && (k === "all" || r.kind === k)).length;
  const picked = brandFolders.find((f) => f.id === folder);

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[28px] font-semibold tracking-tight">Library</h1>
        {rows && rows.length > 0 && (
          <div className="flex flex-wrap gap-3">
            <div>
              <label className="label" htmlFor="lib-brand">
                Brand
              </label>
              <select
                id="lib-brand"
                className="field py-1.5"
                value={brand}
                onChange={(e) => {
                  setBrand(e.target.value);
                  setFolder("all");
                }}
              >
                <option value="all">All brands</option>
                {brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name || b.website}
                  </option>
                ))}
                <option value="none">No brand</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="lib-show">
                Show
              </label>
              <select id="lib-show" className="field py-1.5" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
                <option value="all">Finished and in progress</option>
                <option value="finished">Finished only</option>
                <option value="progress">In progress only</option>
              </select>
            </div>
          </div>
        )}
      </div>
      {error && <p className="mt-4 text-sm text-redo">{error}</p>}

      {rows && rows.length > 0 && (
        <div className="mt-4 flex gap-1 border-b border-line" role="tablist">
          {(
            [
              ["all", "All"],
              ["video", "Videos"],
              ["image", "Images"],
            ] as [Kind, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => setKind(k)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${kind === k ? "border-brand text-brand" : "border-transparent text-graphite hover:text-ink"}`}
            >
              {label} <span className="text-graphite">{count(k)}</span>
            </button>
          ))}
        </div>
      )}

      {rows && rows.length > 0 && brand !== "all" && (
        <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Folders">
          <button className={chip(folder === "all")} onClick={() => setFolder("all")}>
            All folders
          </button>
          {brandFolders.map((f) => (
            <button key={f.id} className={chip(folder === f.id)} onClick={() => setFolder(f.id)}>
              {f.name}
            </button>
          ))}
          {brandFolders.length > 0 && (
            <button className={chip(folder === "none")} onClick={() => setFolder("none")}>
              Not in a folder
            </button>
          )}
          {naming ? (
            <form onSubmit={saveFolder} className="flex items-center gap-2">
              <label className="sr-only" htmlFor="folder-name">
                Folder name
              </label>
              <input id="folder-name" autoFocus className="field w-44 py-1" value={naming.name} onChange={(e) => setNaming({ ...naming, name: e.target.value })} />
              <button className="btn btn-go py-1" disabled={!naming.name.trim()}>
                {naming.id ? "Rename" : "Create"}
              </button>
              <button type="button" className="text-sm font-medium text-graphite hover:text-ink" onClick={() => setNaming(null)}>
                Cancel
              </button>
            </form>
          ) : (
            <button className="rounded-full border border-dashed border-ink/30 px-3 py-1 text-sm font-medium text-brand hover:border-brand" onClick={() => setNaming({ id: null, name: "" })}>
              + New folder
            </button>
          )}
          {picked && !naming && (
            <span className="ml-auto flex gap-3 text-sm">
              <button className="font-medium text-graphite hover:text-ink" onClick={() => setNaming({ id: picked.id, name: picked.name })}>
                Rename folder
              </button>
              <button className="font-medium text-graphite hover:text-redo" onClick={() => deleteFolder(picked.id)}>
                Delete folder
              </button>
            </span>
          )}
        </div>
      )}

      {rows?.length === 0 && (
        <div className="mt-8 max-w-xl rounded-lg border border-dashed border-ink/30 p-8">
          <p className="text-lg font-semibold">Nothing made yet.</p>
          <p className="mt-2 text-sm text-graphite">Pick an ad you like, add your product photo, and approve each frame before any video is paid for.</p>
          <Link href="/" className="btn btn-go mt-5">
            Make the first video or image
          </Link>
        </div>
      )}
      {rows && rows.length > 0 && inView.length === 0 && (
        <p className="mt-6 text-sm text-graphite">
          {picked ? "This folder is empty. Open any piece and pick this folder to move it here." : "Nothing here with these choices."}
        </p>
      )}

      {sections.map((s, i) => {
        const videos = s.rows.filter((r) => r.kind === "video");
        const images = s.rows.filter((r) => r.kind === "image");
        return (
          <section key={s.id} className={s.title ? `mt-8 ${i ? "border-t border-line pt-6" : ""}` : "mt-2"}>
            {s.title && (
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-semibold">{s.title}</h2>
                {s.id !== "none" && (
                  <button className="text-sm font-medium text-brand hover:underline" onClick={() => setBrand(s.id)}>
                    Only this brand
                  </button>
                )}
              </div>
            )}
            {videos.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold text-graphite">
                  Videos <span className="font-normal">{videos.length}</span>
                </h3>
                <Grid rows={videos} onOpen={setOpen} />
              </div>
            )}
            {images.length > 0 && (
              <div className="mt-6">
                <h3 className="text-sm font-semibold text-graphite">
                  Images <span className="font-normal">{images.length}</span>
                </h3>
                <Grid rows={images} onOpen={setOpen} />
              </div>
            )}
          </section>
        );
      })}

      {open && <Panel row={open} brands={brands} folders={folders} onClose={() => setOpen(null)} onMove={(patch) => move(open, patch)} />}
    </div>
  );
}
