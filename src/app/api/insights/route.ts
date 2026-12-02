import { route } from "@/lib/http";
import { IMAGE_MODELS, VIDEO_MODELS } from "@/lib/models";
import type { Campaign, Insights, Job, Post, Project } from "@/lib/types";


const STEP_NAME: Record<string, string> = {
  analysis: "Reading videos",
  frame: "Frames",
  draft: "Draft clips",
  final: "Final clips",
  join: "Joining",
};

function modelName(id: string): string {
  return VIDEO_MODELS.find((m) => m.id === id)?.name ?? IMAGE_MODELS.find((m) => m.id === id)?.name ?? (id === "openai" ? "OpenAI" : id === "gemini" ? "Google" : id === "built-in" ? "Built in" : id);
}

export const GET = route(async ({ store, owner }): Promise<Insights> => {
  const [jobs, projects, posts, campaigns] = await Promise.all([
    store.list<Job>("jobs", { owner }, "created_at"),
    store.list<Project>("projects", { owner }, "created_at"),
    store.list<Post>("posts", { owner }, "scheduled_at").catch(() => [] as Post[]),
    store.list<Campaign>("campaigns", { owner }, "starts_on").catch(() => [] as Campaign[]),
  ]);
  const paid = jobs.filter((j) => j.status === "succeeded");

  const today = new Date();
  const daily = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - 29 + i));
    const day = d.toISOString().slice(0, 10);
    return { day, amount: paid.filter((j) => j.created_at.slice(0, 10) === day).reduce((n, j) => n + Number(j.cost), 0) };
  });

  const group = (key: (j: Job) => string) => {
    const m = new Map<string, { amount: number; count: number }>();
    for (const j of paid) {
      const k = key(j);
      const g = m.get(k) ?? { amount: 0, count: 0 };
      g.amount += Number(j.cost);
      g.count += 1;
      m.set(k, g);
    }
    return [...m.entries()].map(([k, v]) => ({ k, ...v })).sort((a, b) => b.amount - a.amount || b.count - a.count);
  };

  const now = Date.now();
  const week = now + 7 * 86400000;
  const platforms = new Map<string, number>();
  for (const p of posts) if (p.status !== "skipped") for (const pl of p.platforms) platforms.set(pl, (platforms.get(pl) ?? 0) + 1);

  return {
    daily,
    spent30: daily.reduce((n, d) => n + d.amount, 0),
    spentAll: paid.reduce((n, j) => n + Number(j.cost), 0),
    byStep: group((j) => STEP_NAME[j.kind] ?? j.kind).map(({ k, amount, count }) => ({ step: k, amount, count })),
    byModel: group((j) => modelName(j.model)).map(({ k, amount, count }) => ({ model: k, amount, count })),
    videos: { started: projects.length, finished: projects.filter((p) => p.final_path).length },
    posts: {
      draft: posts.filter((p) => p.status === "draft").length,
      scheduled: posts.filter((p) => p.status === "scheduled").length,
      posted: posts.filter((p) => p.status === "posted").length,
      skipped: posts.filter((p) => p.status === "skipped").length,
      nextWeek: posts.filter((p) => p.status === "scheduled" && Date.parse(p.scheduled_at) >= now && Date.parse(p.scheduled_at) < week).length,
    },
    byPlatform: [...platforms.entries()].map(([platform, n]) => ({ platform, posts: n })).sort((a, b) => b.posts - a.posts),
    byCampaign: campaigns
      .map((c) => ({
        name: c.name,
        color: c.color,
        posts: posts.filter((p) => p.campaign_id === c.id && p.status !== "skipped").length,
        posted: posts.filter((p) => p.campaign_id === c.id && p.status === "posted").length,
      }))
      .sort((a, b) => b.posts - a.posts),
  };
});
