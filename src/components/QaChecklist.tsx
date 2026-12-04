"use client";

import { useEffect, useState } from "react";

interface Check {
  id: string;
  /** What to do. */
  todo: string;
  /** What must happen. Anything else is a bug to report. */
  expect: string;
  cost?: string;
}

const GROUPS: { title: string; checks: Check[] }[] = [
  {
    title: "Brand",
    checks: [
      {
        id: "b-read",
        todo: "Brand: type the business website and click Read website.",
        expect:
          "Within about a minute a green line says how many things you sell were found. The header logo and up to four colours fill in. What you sell shows each product or service with a photo from the site.",
        cost: "About $0.01",
      },
      {
        id: "b-voice",
        todo: "Look at Voice and Competition.",
        expect: "Words and phrases you like and What makes you different are filled from the site. The completeness bar at the top went up.",
      },
      {
        id: "b-save",
        todo: "Type a competitor and a word you never use, click Save brand, then refresh the page.",
        expect: "Both are still there, and the bottom bar says Saved with the time.",
      },
      {
        id: "b-remove",
        todo: "Hover a wrong item under What you sell and click its ×. Refresh.",
        expect: "It is gone and stays gone.",
      },
      {
        id: "b-newsite",
        todo: "Type a different website and click Read website.",
        expect: "The message says New website, so the brand was replaced. Name, products, colours and logo all change to the new business.",
        cost: "About $0.01",
      },
    ],
  },
  {
    title: "Dashboard and Create",
    checks: [
      {
        id: "h-look",
        todo: "Click Dashboard, then Create.",
        expect:
          "The Dashboard shows counts, your brands, recent work, this week's posts and spend, with no single brand on it. Create shows What are we making today? with a brand to pick first, then its products as photo tiles, angle buttons, a box, Make a video and Make an image with prices, and your recent work. A Brand setup bar shows only if the brand is incomplete.",
      },
      {
        id: "h-image",
        todo: "Pick a product, click the Offer angle, type 20% off this week, click Make an image.",
        expect: "The image screen opens and two versions are made. When both are done, a full-screen review opens by itself.",
        cost: "About $0.08",
      },
      {
        id: "h-swipe",
        todo: "In the review, Discard the first (← or swipe left) and Keep the second (→ or swipe right). Close.",
        expect: "The discarded version is gone. The kept one is marked Picked and shows under Your image.",
      },
      {
        id: "h-text",
        todo: "Open Add text, free. Headline: Golden hour. Smaller line: This week only. Bottom, White. Put it on the image.",
        expect: "A new version appears, picked, with the text spelled exactly as typed. The earlier version is still there.",
      },
      {
        id: "h-video",
        todo: "Back on Create, pick the brand and a product, click Mood, click Make a video.",
        expect:
          "Planning the video, then a storyboard of 4 to 7 shots, then step 2 Frames opens and every frame is made. When they are done, the one-by-one review opens.",
        cost: "About $0.28",
      },
      {
        id: "h-frames",
        todo: "Approve the frames (→). Redo one (←) after typing a change.",
        expect: "Approved frames get a green outline. The redone frame is made again with the change.",
        cost: "About $0.04 a redo",
      },
      {
        id: "h-kling",
        todo: "On Frames, set Draft made by to Kling 4.0 Flash and make the draft.",
        expect: "Each tile becomes a short video. This is the first real Kling 4.0 clip: if it fails, copy the red message exactly into the report.",
        cost: "About $0.30 a 3-second shot",
      },
    ],
  },
  {
    title: "Assets and posting",
    checks: [
      {
        id: "l-panel",
        todo: "Click Assets, then click any item.",
        expect: "A panel opens on the right with the preview, Download, Open in editor, Share and the brief.",
      },
      {
        id: "l-share",
        todo: "On a finished image, click Share, pick Instagram, Write with AI, then Schedule.",
        expect: "A caption is written, then Scheduled for (date) with a link to the calendar. The post is on Calendar and This week.",
        cost: "Under $0.01",
      },
      {
        id: "w-plan",
        todo: "This week: Plan this week for me. Images 1, Videos 0, pick one product, Plan the week. Keep the window open.",
        expect: "One line ticks to done, then The week is planned. The post appears on the week as Needs approval, with its image and caption.",
        cost: "About $0.05",
      },
      {
        id: "w-approve",
        todo: "Click Approve N posts.",
        expect: "Every post with a platform turns to Approved.",
      },
    ],
  },
  {
    title: "Brands, logs and keys",
    checks: [
      {
        id: "m-add",
        todo: "Brands: Add a brand with a name and website, then Read website on the Brand page that opens.",
        expect: "The side menu says Working on with the new brand. Brand fills in from its website. Create shows its products.",
        cost: "About $0.01",
      },
      {
        id: "m-switch",
        todo: "Switch back to the first brand in the side menu.",
        expect: "The page reloads with the first brand on Create and its profile. Nothing of the first brand changed.",
      },
      {
        id: "m-library",
        todo: "Assets: pick All brands, then one brand. Make a folder with + New folder, open a piece and move it into the folder.",
        expect: "All brands shows a section per brand with Videos and Images apart. The piece shows under the folder chip, and stays there after a refresh.",
      },
      {
        id: "m-delete",
        todo: "Brands: delete the brand you added.",
        expect: "It asks first. After, the brand is gone and anything made for it shows under No brand in the library.",
      },
      {
        id: "m-logs",
        todo: "Setup > Logs. Open the AI calls tab.",
        expect: "Activity shows adding and deleting that brand today. AI calls lists each frame and clip with its model and cost; failed ones show the error in red.",
      },
      {
        id: "m-keys",
        todo: "Setup > API keys: add a key for a service, then click Check on it.",
        expect: "It shows as Key ending and its last 4 characters, never the whole key. Check says The key works (fal.ai and other services have no free check).",
      },
      {
        id: "m-models",
        todo: "Models: Edit a model, change its note, Save. Then Undo edits.",
        expect: "The note changes and the model shows Edited; after Undo edits it is back to the original.",
      },
    ],
  },
  {
    title: "Everywhere else",
    checks: [
      {
        id: "e-spend",
        todo: "Look at the bottom of the side menu after making something.",
        expect: "Spent this month and today went up by about what the buttons said.",
      },
      {
        id: "e-models",
        todo: "Click Models.",
        expect: "The Kling balance box shows the trial pack (64 units) or the balance after the last clip. Kling 4.0 and Kling 4.0 Flash read Connected.",
      },
      {
        id: "e-signin",
        todo: "Open the site in a private window.",
        expect: "The Sign in screen. A wrong password shows a red message; the right one opens the Dashboard.",
      },
      {
        id: "e-phone",
        todo: "Open Dashboard and Assets on a phone.",
        expect: "The menu is a bar across the top. Nothing is cut off or needs sideways scrolling.",
      },
    ],
  },
];

const KEY = "qa-checklist-2026-12";

/** The checklist for the latest changes. Ticks are kept in this browser only. */
export default function QaChecklist() {
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      Promise.resolve().then(() => setDone(saved));
    } catch {
      // Private windows may refuse storage; the list still works, it just forgets.
    }
  }, []);
  const toggle = (id: string) =>
    setDone((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {}
      return next;
    });

  const reset = () => {
    setDone({});
    try {
      localStorage.removeItem(KEY);
    } catch {}
  };

  const all = GROUPS.flatMap((g) => g.checks);
  const count = all.filter((c) => done[c.id]).length;

  return (
    <section id="qa" className="scroll-mt-4 space-y-4 rounded-lg border border-brand/30 bg-sheet p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold tracking-tight">QA checklist</h2>
        <p className="text-sm text-graphite">
          {count} of {all.length} done
          {count > 0 && (
            <button className="ml-3 text-xs font-medium underline hover:text-ink" onClick={reset}>
              Start over
            </button>
          )}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-table" role="progressbar" aria-valuenow={count} aria-valuemin={0} aria-valuemax={all.length} aria-label="Checks done">
        <div className="h-full rounded-full bg-ok" style={{ width: `${(count / all.length) * 100}%` }} />
      </div>
      <p className="text-sm text-graphite">
        Work top to bottom; later checks use what earlier ones made. Tick a check only when everything under Expect happened. Ticks are saved in this browser.
        Items with a price spend real money.
      </p>
      {GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="mt-2 text-base font-semibold">{g.title}</h3>
          <ul className="mt-2 divide-y divide-line rounded-md border border-line">
            {g.checks.map((c) => (
              <li key={c.id}>
                <label className={`flex cursor-pointer gap-3 px-3 py-3 ${done[c.id] ? "bg-ok/5" : "hover:bg-table/60"}`}>
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[var(--color-ok)]" checked={Boolean(done[c.id])} onChange={() => toggle(c.id)} />
                  <span className="min-w-0 text-sm">
                    <span className={`block font-medium ${done[c.id] ? "text-graphite line-through" : ""}`}>{c.todo}</span>
                    <span className="mt-1 block text-graphite">
                      <span className="mr-1.5 rounded-sm bg-ok/10 px-1.5 py-px text-xs font-semibold text-ok">Expect</span>
                      {c.expect}
                    </span>
                    {c.cost && <span className="mt-1 inline-block rounded-sm bg-film/25 px-1.5 py-px text-xs font-medium">{c.cost}</span>}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
