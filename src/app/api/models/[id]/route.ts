import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import type { ModelRow } from "@/lib/models";

/** Remove an added model, or undo the edits to a built-in one. */
export const DELETE = route<{ id: string }>(async ({ store, owner, params }) => {
  const rows = await store.list<ModelRow>("ai_models", { owner, model_id: params.id }, "created_at");
  for (const r of rows) await store.remove("ai_models", r.id);
  if (rows[0]) await logActivity(store, owner, "settings", `${params.id.startsWith("custom-") ? "Removed" : "Reset"} the model ${rows[0].name || params.id}`);
  return { ok: true };
});
