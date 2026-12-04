"use client";

import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import BrandLogo from "./BrandLogo";
import Modal from "./Modal";
import { switchBrand, type BrandItem } from "./Sidebar";

/** "For {brand}" on the Dashboard. Click it to pick which brand new work is made for. */
export default function BrandPicker({ label }: { label: string }) {
  const [data, setData] = useState<{ current: string | null; brands: BrandItem[] } | null>(null);
  const [open, setOpen] = useState(false);

  function show() {
    setOpen(true);
    api<{ current: string | null; brands: BrandItem[] }>("/api/brands").then(setData, () => setData({ current: null, brands: [] }));
  }

  return (
    <>
      <button onClick={show} className="group inline-flex items-center gap-1.5 rounded-full text-sm text-graphite hover:text-ink">
        {label}
        <span className="rounded-full bg-[#f1eefc] px-2 py-0.5 text-xs text-[#5b47b8] transition group-hover:bg-[#e6e0fb]">Change</span>
      </button>
      {open && (
        <Modal title="Make content for" onClose={() => setOpen(false)}>
          {!data ? (
            <p className="text-sm text-graphite">Loading</p>
          ) : (
            <ul className="-mx-2 max-h-[50vh] space-y-1 overflow-y-auto">
              {data.brands.map((b) => (
                <li key={b.id}>
                  <button
                    onClick={() => (b.id === data.current ? setOpen(false) : switchBrand(b.id))}
                    className={`flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left transition hover:bg-[#f4f2fb] ${b.id === data.current ? "bg-[#f4f2fb]" : ""}`}
                  >
                    <BrandLogo src={b.logo} name={b.name || b.website} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{b.name || b.website || "Unnamed brand"}</span>
                      <span className="block truncate text-xs text-graphite">{b.website.replace(/^https?:\/\//, "")}</span>
                    </span>
                    {b.id === data.current && <span className="text-xs text-[#5b47b8]">In use</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Link href="/brands?add=1" className="mt-4 block text-sm font-medium text-[#5b47b8] hover:underline">
            + Add a brand
          </Link>
        </Modal>
      )}
    </>
  );
}
