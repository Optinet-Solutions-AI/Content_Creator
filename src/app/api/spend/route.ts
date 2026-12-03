import { route } from "@/lib/http";
import type { Job } from "@/lib/types";

/** What has been spent this month and today, for the meter in the side menu. Dates are the server's UTC days. */
export const GET = route(async ({ store, owner }) => {
  const jobs = await store.list<Job>("jobs", { owner }, "created_at");
  const today = new Date().toISOString().slice(0, 10);
  const month = today.slice(0, 7);
  let monthTotal = 0;
  let todayTotal = 0;
  for (const j of jobs) {
    if (j.status !== "succeeded") continue;
    if (j.created_at.startsWith(month)) monthTotal += Number(j.cost);
    if (j.created_at.startsWith(today)) todayTotal += Number(j.cost);
  }
  return { month: monthTotal, today: todayTotal };
});
