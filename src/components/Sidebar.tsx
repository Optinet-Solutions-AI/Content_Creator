"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "",
    links: [
      { href: "/", label: "Dashboard" },
      { href: "/brands", label: "Brands" },
      { href: "/assets", label: "Assets" },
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
      { href: "/keys", label: "API keys" },
      { href: "/logs", label: "Logs" },
      { href: "/guide", label: "Guide" },
    ],
  },
];

export interface BrandItem {
  id: string;
  name: string;
  website: string;
  logo: string | null;
  colors: string[];
  items: number;
  videos: number;
  images: number;
  updated_at?: string;
}

/** Switch the brand the app works on. Every page reloads its data for the new brand. */
export async function switchBrand(id: string) {
  await api(`/api/brands/${id}`, { method: "POST" });
  window.location.reload();
}

function isActive(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  if (href === "/create") return path === "/create";
  if (href === "/assets") return path === "/assets" || path === "/library" || path.startsWith("/v/");
  if (href === "/brands") return path === "/brand" || path.startsWith("/brands");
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
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto border-r border-line bg-sheet px-4 py-6 md:flex">
        <Link href="/" className="px-2 text-[15px] font-semibold tracking-tight">
          Content creator
        </Link>
        <Link href="/create" className="btn btn-glow mt-6 justify-center py-2.5">
          + Create
        </Link>
        <nav className="mt-6 space-y-6" aria-label="Main">
          {GROUPS.map((g) => (
            <div key={g.title || "main"}>
              {g.title && <p className="px-2 text-xs text-graphite">{g.title}</p>}
              <ul className="mt-1 space-y-0.5">
                {g.links.map((l) => {
                  const on = isActive(path, l.href);
                  return (
                    <li key={l.href}>
                      <Link
                        href={l.href}
                        aria-current={on ? "page" : undefined}
                        className={`block rounded-md px-2 py-1.5 text-sm ${on ? "bg-table font-medium text-ink" : "text-ink/70 hover:text-ink"}`}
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
          <Link href="/insights" className="mt-auto block rounded-md px-2 py-2 hover:bg-table" title="See spend on Insights">
            <span className="block text-xs text-graphite">Spent this month</span>
            <span className="mt-0.5 block text-lg font-medium tabular-nums">${spend.month.toFixed(2)}</span>
            <span className="block text-xs text-graphite tabular-nums">${spend.today.toFixed(2)} today</span>
          </Link>
        )}
      </aside>

      <header className="flex items-center gap-4 overflow-x-auto border-b border-line bg-sheet px-4 py-3 md:hidden">
        <Link href="/create" className="btn btn-glow shrink-0 px-3 py-1.5 text-sm">
          + Create
        </Link>
        {all.map((l) => (
          <Link key={l.href} href={l.href} className={`shrink-0 text-sm ${isActive(path, l.href) ? "font-medium text-ink" : "text-graphite"}`}>
            {l.label}
          </Link>
        ))}
      </header>
    </>
  );
}
