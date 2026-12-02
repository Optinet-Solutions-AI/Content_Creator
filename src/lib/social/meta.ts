import "server-only";

// Facebook Login for Facebook Pages and the Instagram professional accounts linked to them.
// One sign-in can return many Pages; each Page, and each Instagram account on it, becomes its own
// connected account. Page tokens made from a long-lived user token do not expire.

const VERSION = () => process.env.META_GRAPH_VERSION ?? "v26.0";
const GRAPH = () => `https://graph.facebook.com/${VERSION()}`;

/** Read Pages, publish to them, publish to and read insights from the linked Instagram accounts. */
export const SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "business_management",
  "instagram_basic",
  "instagram_content_publish",
  "instagram_manage_insights",
];

export function metaReady(): boolean {
  return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export function redirectUri(requestUrl: string): string {
  return process.env.META_REDIRECT_URI ?? `${new URL(requestUrl).origin}/api/social/meta/callback`;
}

export function authUrl(state: string, redirect: string): string {
  const q = new URLSearchParams({
    client_id: process.env.META_APP_ID!,
    redirect_uri: redirect,
    state,
    response_type: "code",
  });
  // Facebook Login for Business apps sign in with a configuration (made under Configurations in the app),
  // which already lists the permissions. Plain Facebook Login apps send the permissions instead.
  if (process.env.META_CONFIG_ID) q.set("config_id", process.env.META_CONFIG_ID);
  else q.set("scope", SCOPES.join(","));
  return `https://www.facebook.com/${VERSION()}/dialog/oauth?${q}`;
}

async function graph<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await fetch(`${GRAPH()}${path}?${new URLSearchParams(params)}`);
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok || json.error) throw new Error(`Facebook said: ${json.error?.message ?? res.status}`);
  return json;
}

/** Swap the sign-in code for a long-lived user token (about 60 days). */
export async function userToken(code: string, redirect: string): Promise<string> {
  const short = await graph<{ access_token: string }>("/oauth/access_token", {
    client_id: process.env.META_APP_ID!,
    client_secret: process.env.META_APP_SECRET!,
    redirect_uri: redirect,
    code,
  });
  const long = await graph<{ access_token: string }>("/oauth/access_token", {
    grant_type: "fb_exchange_token",
    client_id: process.env.META_APP_ID!,
    client_secret: process.env.META_APP_SECRET!,
    fb_exchange_token: short.access_token,
  });
  return long.access_token;
}

export interface MetaAccount {
  platform: "facebook" | "instagram";
  external_id: string;
  name: string;
  username: string;
  picture: string;
  page_id: string | null;
  token: string;
}

interface PageRow {
  id: string;
  name: string;
  access_token: string;
  picture?: { data?: { url?: string } };
  instagram_business_account?: { id: string; username?: string; name?: string; profile_picture_url?: string };
}

/** Every Page the person chose to share, and the Instagram account linked to each. */
export async function accounts(token: string): Promise<MetaAccount[]> {
  const out: MetaAccount[] = [];
  let next: string | undefined = `${GRAPH()}/me/accounts?${new URLSearchParams({
    access_token: token,
    limit: "100",
    fields: "id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}",
  })}`;
  for (let page = 0; next && page < 10; page++) {
    const res: Response = await fetch(next);
    const json = (await res.json()) as { data?: PageRow[]; paging?: { next?: string }; error?: { message?: string } };
    if (!res.ok || json.error) throw new Error(`Facebook said: ${json.error?.message ?? res.status}`);
    for (const p of json.data ?? []) {
      out.push({ platform: "facebook", external_id: p.id, name: p.name, username: "", picture: p.picture?.data?.url ?? "", page_id: p.id, token: p.access_token });
      const ig = p.instagram_business_account;
      if (ig) {
        out.push({
          platform: "instagram",
          external_id: ig.id,
          name: ig.name ?? ig.username ?? "",
          username: ig.username ?? "",
          picture: ig.profile_picture_url ?? "",
          page_id: p.id,
          token: p.access_token,
        });
      }
    }
    next = json.paging?.next;
  }
  return out;
}
