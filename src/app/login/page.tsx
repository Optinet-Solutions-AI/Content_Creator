"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useState } from "react";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export default function Login() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!url || !key) {
    return (
      <p className="mx-auto max-w-md px-5 py-12 text-sm text-graphite">
        Sign-in is off because Supabase is not connected. The app is running on local files, so there is nothing to sign in to.
      </p>
    );
  }

  async function signIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(e.currentTarget);
    const supabase = createBrowserClient(url!, key!);
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });
    if (error) {
      setError(error.message);
      setBusy(false);
    } else {
      // A full page load, so the server sees the new session cookie.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/";
    }
  }

  return (
    <form onSubmit={signIn} className="mx-auto w-full max-w-sm space-y-4 px-5 py-12">
      <h1 className="text-[28px] font-semibold tracking-tight">Sign in</h1>
      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <input id="email" name="email" type="email" required autoComplete="email" className="field" />
      </div>
      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="field" />
      </div>
      {error && <p className="text-sm text-redo">{error}</p>}
      <button className="btn btn-go w-full" disabled={busy}>
        {busy ? "Signing in" : "Sign in"}
      </button>
      <p className="text-xs text-graphite">Accounts are created in the Supabase dashboard, under Authentication.</p>
    </form>
  );
}
