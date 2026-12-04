import "server-only";
import { connection } from "next/server";
import { loadAccount, withAccount } from "./account";
import { authed, type Store } from "./store";

interface Ctx<P> {
  store: Store;
  owner: string;
  req: Request;
  params: P;
  /** The brand picked in the side menu (a cookie), or null for the default one. */
  brandId: string | null;
}

/**
 * The brand asked for: ?brand= on the request (editing one brand from the list), else the one chosen in this browser.
 * "none" means on purpose no brand: work made without one.
 */
export function brandCookie(req: Request): string | null {
  const asked = new URL(req.url).searchParams.get("brand");
  if (asked === "none") return "none";
  if (asked && /^[0-9a-f-]{36}$/.test(asked)) return asked;
  const m = (req.headers.get("cookie") ?? "").match(/(?:^|;\s*)brand=([0-9a-f-]{36})/);
  return m ? m[1] : null;
}

/**
 * Wrap a route handler: require a signed-in user, await the route params,
 * turn a returned object into JSON and a thrown error into a 400 with its message.
 */
export function route<P = Record<string, never>>(fn: (ctx: Ctx<P>) => Promise<Response | object>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    // Always answer at request time; never bake a response in at build time.
    await connection();
    const auth = await authed();
    if (auth instanceof Response) return auth;
    try {
      const account = await loadAccount(auth.store, auth.owner);
      const out = await withAccount(account, async () => fn({ ...auth, req, params: await ctx.params, brandId: brandCookie(req) }));
      return out instanceof Response ? out : Response.json(out);
    } catch (e) {
      let message = e instanceof Error ? e.message : String(e);
      const missing = message.match(/Could not find the table 'public\.(\w+)'/);
      const column = message.match(/Could not find the '(\w+)' column of '(\w+)'/);
      if (column) {
        message = `The database is missing the "${column[1]}" column on "${column[2]}". Run the newest file in supabase/migrations in the Supabase SQL editor.`;
      }
      if (missing) {
        message = `The database has no "${missing[1]}" table yet. Run the newest file in supabase/migrations in the Supabase SQL editor.`;
      }
      console.error(new URL(req.url).pathname, message);
      return Response.json({ error: message }, { status: 400 });
    }
  };
}

export class NotFound extends Error {
  constructor(what = "That") {
    super(`${what} was not found.`);
  }
}
