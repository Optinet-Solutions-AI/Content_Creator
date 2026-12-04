"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import Modal from "./Modal";

/** Add a brand by name, with its website if it has one. The same window everywhere a brand can be added. */
export default function AddBrandModal({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string, brand: { name: string; website: string }) => void | Promise<void> }) {
  const [name, setName] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { id } = await api<{ id: string }>("/api/brands", { json: { name, website } });
      await onAdded(id, { name: name.trim(), website: website.trim() });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Modal title="Add a brand" onClose={onClose}>
      <form onSubmit={add} className="space-y-4">
        <div>
          <label className="label" htmlFor="nb-name">
            Name
          </label>
          <input id="nb-name" className="field rounded-xl" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="nb-site">
            Website <span className="font-normal text-graphite">optional</span>
          </label>
          <input id="nb-site" className="field rounded-xl" inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} />
          <p className="mt-1.5 text-xs text-graphite">With a website, its profile can read products, colours and voice from it. Without one, fill them in by hand or leave them empty.</p>
        </div>
        {error && <p className="text-sm text-redo">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn rounded-full px-4 text-graphite hover:text-ink" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-glow px-5" disabled={busy || !name.trim()}>
            {busy ? "Adding" : "Add brand"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
