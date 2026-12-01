// Browser-side helper for calling this app's own API.

export async function api<T>(path: string, init?: { method?: string; json?: unknown; form?: FormData }): Promise<T> {
  const res = await fetch(path, {
    method: init?.method ?? (init?.json || init?.form ? "POST" : "GET"),
    headers: init?.json ? { "Content-Type": "application/json" } : undefined,
    body: init?.form ?? (init?.json ? JSON.stringify(init.json) : undefined),
  });
  if (res.status === 401) {
    // A full page load, so any stale signed-in state is dropped.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/login";
    throw new Error("Sign in to continue.");
  }
  const data = await res.json().catch(() => ({ error: `The server answered ${res.status}.` }));
  if (!res.ok) throw new Error(data.error ?? `The server answered ${res.status}.`);
  return data as T;
}

/** Run tasks a few at a time, in order. */
export async function inBatches<T>(items: T[], size: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) await fn(items[next++]);
    }),
  );
}
