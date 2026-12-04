import "server-only";
import type { Store } from "./store";
import type { Activity } from "./types";

/**
 * Record something that happened, for Insights and the post's Activity tab.
 * Never fails the action it describes: a missing table or a write error is only logged.
 */
export async function logActivity(
  store: Store,
  owner: string,
  kind: string,
  text: string,
  refs: { project_id?: string | null; post_id?: string | null; brand_id?: string | null } = {},
): Promise<void> {
  try {
    await store.insert<Activity>("activity", {
      id: crypto.randomUUID(),
      owner,
      at: new Date().toISOString(),
      kind,
      text,
      project_id: refs.project_id ?? null,
      post_id: refs.post_id ?? null,
      // Sent only when known, so logging works before the brand_id column exists.
      ...(refs.brand_id ? { brand_id: refs.brand_id } : {}),
    });
  } catch (e) {
    console.error("activity not recorded:", e instanceof Error ? e.message : e);
  }
}
