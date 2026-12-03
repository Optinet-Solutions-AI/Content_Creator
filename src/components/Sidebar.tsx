"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Make",
    links: [
      { href: "/", label: "Home" },
      { href: "/library", label: "Library" },
      { href: "/brand", label: "Brand" },
    ],
  },
  {
    title: "Plan",
    links: [
      { href: "/week", label: "This week" },
      { href: "/calendar", label: "Calendar" },
      { href: "/campaigns", label: "Campaigns" },
    ],
  },
  {
    title: "Results",
    links: [{ href: "/insights", label: "Insights" }],
  },
  {
    title: "Setup",
    links: [
      { href: "/models", label: "Models" },
      { href: "/guide", label: "Guide" },
    ],
  },
];

function isActive(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  if (href === "/library") return path === "/library" || path.startsWith("/v/");
  return path === href || path.startsWith(`${href}/`);
}

/** The left menu on wide screens, a top bar on narrow ones. Hidden on the sign-in page. */
export default function Sidebar() {
  const path = usePathname();
  const [spend, setSpend] = useState<{ month: number; today: number } | null>(null);
  // Refresh on every page change, so it moves as things are made.
  useEffect(() => {
    if (path === "/login") return;
    api<{ month: number; today: number }>("/api/spend").then(setSpend, () => {});
  }, [path]);
  if (path === "/login") return null;
  const all = GROUPS.flatMap((g) => g.links);

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-line bg-sheet px-3 py-4 md:flex">
        <Link href="/" className="flex items-center gap-2 px-2 text-base font-bold tracking-tight">
          <span className="grid h-7 w-7 place-items-center rounded-md bg-ink text-sm text-white">C</span>
          Content creator
        </Link>
        <nav className="mt-6 space-y-5" aria-label="Main">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="px-2 text-xs font-medium text-graphite/80">{g.title}</p>
              <ul className="mt-1 space-y-0.5">
                {g.links.map((l) => {
                  const on = isActive(path, l.href);
                  return (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        aria-current={on ? "page" : undefined}
                        className={`block rounded-md px-2 py-1.5 text-sm font-medium ${on ? "bg-brand/10 text-brand" : "text-ink/80 hover:bg-table"}`}
                      >
                        {l.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
        {spend && (
          <Link href="/insights" className="mt-auto block rounded-md border border-line px-3 py-2.5 hover:bg-table" title="See spend on Insights">
            <span className="block text-xs text-graphite">Spent this month</span>
            <span className="block text-lg font-bold">${spend.month.toFixed(2)}</span>
            <span className="block text-xs text-graphite">${spend.today.toFixed(2)} today</span>
          </Link>
        )}
      </aside>

      <header className="flex items-center gap-4 overflow-x-auto border-b border-line bg-sheet px-4 py-3 md:hidden">
        <Link href="/" className="shrink-0 font-bold">
          Content creator
        </Link>
        {all.map((l) => (
          <Link key={l.href} href={l.href} className={`shrink-0 text-sm font-medium ${isActive(path, l.href) ? "text-brand" : "text-graphite"}`}>
            {l.label}
          </Link>
        ))}
      </header>
    </>
  );
}
