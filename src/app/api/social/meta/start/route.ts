import { cookies } from "next/headers";
import { route } from "@/lib/http";
import { authUrl, metaReady, redirectUri } from "@/lib/social/meta";

/** Send the browser to Facebook to sign in and choose Pages. */
export const GET = route(async ({ req }) => {
  if (!metaReady()) {
    return Response.redirect(new URL("/brand?connect_error=" + encodeURIComponent("Connecting is not set up yet: add META_APP_ID and META_APP_SECRET on the server."), req.url), 302);
  }
  // A one-time value the callback must echo back, so nobody else can finish this sign-in.
  const state = crypto.randomUUID();
  (await cookies()).set("meta_oauth_state", state, { httpOnly: true, secure: req.url.startsWith("https:"), sameSite: "lax", path: "/", maxAge: 600 });
  return Response.redirect(authUrl(state, redirectUri(req.url)), 302);
});
