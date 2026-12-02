import { route } from "@/lib/http";

/**
 * What is left on the Kling account. Kling has no "current balance" call, so this reads two free endpoints:
 * - /account/billing/balance lists each charge with the balance after it; the newest one is the balance now.
 * - /account/costs lists prepaid resource packs with their remaining quantity (Kling notes up to 12 h delay).
 * Kling asks for at most one request per second, so the two calls run one after the other.
 */
export const GET = route(async () => {
  const key = process.env.KLING_API_KEY;
  if (!key) return { connected: false };
  const base = process.env.KLING_BASE_URL ?? "https://api-singapore.klingai.com";
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  const end = Date.now();
  const start = end - 90 * 86_400_000;

  type Charge = { deduction_time: string; balance_after_deduction: number; currency: string; cash_type?: string };
  let latest: Charge | null = null;
  let cursor = "";
  for (let page = 0; page < 5; page++) {
    const res = await fetch(`${base}/account/billing/balance`, {
      method: "POST",
      headers,
      body: JSON.stringify(cursor ? { cursor } : { start_time: start, end_time: end, limit: 500 }),
      signal: AbortSignal.timeout(15000),
    });
    const json = (await res.json().catch(() => ({}))) as { code?: number; message?: string; data?: { result?: { detail?: Charge[] }; next_cursor?: string; has_more?: boolean } };
    if (!res.ok || json.code !== 0) throw new Error(`Kling would not give the balance: ${json.message ?? res.status}`);
    for (const c of json.data?.result?.detail ?? []) {
      if (c.cash_type && c.cash_type !== "balance") continue;
      if (!latest || Number(c.deduction_time) > Number(latest.deduction_time)) latest = c;
    }
    if (!json.data?.has_more || !json.data.next_cursor) break;
    cursor = json.data.next_cursor;
    await new Promise((r) => setTimeout(r, 1100));
  }

  await new Promise((r) => setTimeout(r, 1100));
  type Pack = { resource_pack_name: string; total_quantity: number; remaining_quantity: number; status: string; invalid_time: number };
  const res = await fetch(`${base}/account/costs?start_time=${start}&end_time=${end}`, { headers, signal: AbortSignal.timeout(15000) });
  const json = (await res.json().catch(() => ({}))) as { code?: number; data?: { resource_pack_subscribe_infos?: Pack[] } };
  const packs = (json.data?.resource_pack_subscribe_infos ?? [])
    .filter((p) => p.status === "online")
    .map((p) => ({ name: p.resource_pack_name, remaining: p.remaining_quantity, total: p.total_quantity, expires: p.invalid_time }));

  return {
    connected: true,
    balance: latest ? { amount: latest.balance_after_deduction, currency: latest.currency, asOf: Number(latest.deduction_time) } : null,
    packs,
  };
});
