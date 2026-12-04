"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import BrandLogo from "./BrandLogo";

const GROUPS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: "Make",
    links: [
      { href: "/", label: "Home" },
      { href: "/library", label: "Library" },
      { href: "/brands", label: "Brands" },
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
}

/** Switch the brand the app works on. Every page reloads its data for the new brand. */
export async function switchBrand(id: string) {
  await api(`/api/brands/${id}`, { method: "POST" });
  window.location.reload();
}

/** The brand in use, with a menu to switch. */
function BrandSwitch({ path }: { path: string }) {
  const router = useRouter();
  const [data, setData] = useState<{ current: string | null; brands: BrandItem[] } | null>(null);
  useEffect(() => {
    api<{ current: string | null; brands: BrandItem[] }>("/api/brands").then(setData, () => {});
  }, [path]);
  if (!data) return <div className="h-11" />;
  if (!data.brands.length)
    return (
      <Link href="/brands?add=1" className="block rounded-md px-2 py-2 text-sm text-graphite hover:bg-table hover:text-ink">
        + Add your first brand
      </Link>
    );
  const current = data.brands.find((b) => b.id === data.current) ?? data.brands[0];
  // A native menu laid over a quiet display of the brand in use: keyboard and screen readers get a real select.
  return (
    <div className="relative flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-table">
      <BrandLogo src={current.logo} name={current.name} size={28} />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{current.name || current.website || "Unnamed brand"}</span>
      <span className="text-xs text-graphite" aria-hidden>
        ▾
      </span>
      <label htmlFor="brand-switch" className="sr-only">
        Brand in use
      </label>
      <select
        id="brand-switch"
        className="absolute inset-0 w-full cursor-pointer opacity-0"
        value={current.id}
        onChange={(e) => (e.target.value === "+" ? router.push("/brands?add=1") : switchBrand(e.target.value))}
      >
        {data.brands.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name || b.website || "Unnamed brand"}
          </option>
        ))}
        <option value="+">New brand</option>
      </select>
    </div>
  );
}

function isActive(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  if (href === "/library") return path === "/library" || path.startsWith("/v/");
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
        <div className="mt-6">
          <BrandSwitch path={path} />
        </div>
        <nav className="mt-6 space-y-6" aria-label="Main">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="px-2 text-xs text-graphite">{g.title}</p>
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
        <div className="w-44 shrink-0">
          <BrandSwitch path={path} />
        </div>
        {all.map((l) => (
          <Link key={l.href} href={l.href} className={`shrink-0 text-sm ${isActive(path, l.href) ? "font-medium text-ink" : "text-graphite"}`}>
            {l.label}
          </Link>
        ))}
      </header>
    </>
  );
}
