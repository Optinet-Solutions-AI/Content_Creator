import { cookies } from "next/headers";
import { logActivity } from "@/lib/activity";
import { route } from "@/lib/http";
import { encrypt } from "@/lib/social/crypto";
import { accounts, redirectUri, userToken } from "@/lib/social/meta";
import type { SocialAccount } from "@/lib/types";

/** Facebook sends the person back here. Save every Page and Instagram account they shared. */
export const GET = route(async ({ store, owner, req }) => {
  const url = new URL(req.url);
  const back = (q: string) => Response.redirect(new URL(`/brand?${q}#accounts`, req.url), 302);
  const jar = await cookies();
  const expected = jar.get("meta_oauth_state")?.value;
  jar.delete("meta_oauth_state");

  if (url.searchParams.get("error")) {
    return back("connect_error=" + encodeURIComponent(url.searchParams.get("error_description") ?? "Facebook sign-in was cancelled."));
  }
  if (!expected || url.searchParams.get("state") !== expected) {
    return back("connect_error=" + encodeURIComponent("The sign-in expired or did not start here. Try Connect again."));
  }
  const code = url.searchParams.get("code");
  if (!code) return back("connect_error=" + encodeURIComponent("Facebook did not send a sign-in code. Try again."));

  try {
    const token = await userToken(code, redirectUri(req.url));
    const found = await accounts(token);
    if (!found.length) {
      return back("connect_error=" + encodeURIComponent("No Facebook Pages were shared. Connect again and tick the Pages to use."));
    }
    const existing = await store.list<SocialAccount>("social_accounts", { owner }, "connected_at");
    for (const a of found) {
      const row = {
        name: a.name,
        username: a.username,
        picture: a.picture,
        page_id: a.page_id,
        token_enc: encrypt(a.token),
        status: "connected" as const,
        connected_at: new Date().toISOString(),
      };
      const same = existing.find((e) => e.platform === a.platform && e.external_id === a.external_id);
      if (same) await store.update<SocialAccount>("social_accounts", same.id, row);
      else await store.insert<SocialAccount>("social_accounts", { id: crypto.randomUUID(), owner, platform: a.platform, external_id: a.external_id, ...row });
    }
    const pages = found.filter((a) => a.platform === "facebook").length;
    const ig = found.length - pages;
    await logActivity(store, owner, "account", `Connected ${pages} Facebook ${pages === 1 ? "Page" : "Pages"} and ${ig} Instagram ${ig === 1 ? "account" : "accounts"}`);
    return back(`connected=${found.length}`);
  } catch (e) {
    return back("connect_error=" + encodeURIComponent(e instanceof Error ? e.message : String(e)));
  }
});
