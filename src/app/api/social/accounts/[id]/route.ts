import { logActivity } from "@/lib/activity";
import { NotFound, route } from "@/lib/http";
import { PLATFORM_NAME, type SocialAccount } from "@/lib/types";

/** Disconnect one account. Its token is deleted with it. */
export const DELETE = route<{ id: string }>(async ({ store, owner, params }) => {
  const account = await store.get<SocialAccount>("social_accounts", params.id);
  if (!account) throw new NotFound("That account");
  await store.remove("social_accounts", account.id);
  await logActivity(store, owner, "account", `Disconnected ${PLATFORM_NAME[account.platform]} account ${account.username || account.name}`);
  return { ok: true };
});
