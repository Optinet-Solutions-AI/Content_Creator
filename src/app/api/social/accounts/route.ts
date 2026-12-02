import { route } from "@/lib/http";
import type { SocialAccount, SocialAccountView } from "@/lib/types";

/** The connected accounts, without their tokens. */
export const GET = route(async ({ store, owner }): Promise<SocialAccountView[]> => {
  const rows = await store.list<SocialAccount>("social_accounts", { owner }, "connected_at");
  return rows.map((r) => ({
    id: r.id,
    platform: r.platform,
    external_id: r.external_id,
    name: r.name,
    username: r.username,
    picture: r.picture,
    page_id: r.page_id,
    status: r.status,
    connected_at: r.connected_at,
  }));
});
