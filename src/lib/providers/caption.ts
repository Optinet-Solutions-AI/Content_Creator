import "server-only";

export const CAPTION_COST = 0.002;

/** One caption for a post, written by OpenAI from what we know about the video and campaign. */
export async function writeCaption(input: {
  title: string;
  product_name: string;
  product_notes: string;
  summary: string;
  goal: string;
  platforms: string[];
  note: string;
  /** The brand profile as a few lines, from brandBrief. */
  brand?: string;
}): Promise<string> {
  if (!process.env.OPENAI_API_KEY) throw new Error("Writing captions needs an OpenAI key.");
  const facts = [
    input.brand,
    input.title && `Video: ${input.title}.`,
    input.product_name && `Product: ${input.product_name}.`,
    input.product_notes && `About the product: ${input.product_notes}`,
    input.summary && `What the video shows: ${input.summary}`,
    input.goal && `Campaign goal: ${input.goal}`,
    input.note && `Extra instructions: ${input.note}`,
  ]
    .filter(Boolean)
    .join("\n");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_CAPTION_MODEL ?? "gpt-5.4-mini",
      messages: [
        {
          role: "user",
          content:
            `Write one caption for a short vertical video ad posted on ${input.platforms.join(", ") || "Instagram"}.\n${facts}\n\n` +
            "Rules: a hook in the first line; two or three short lines in total; a clear call to action; then 3 to 6 relevant hashtags on the last line. " +
            "At most two emoji. Under 300 characters before the hashtags. Return only the caption.",
        },
      ],
    }),
  });
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI could not write the caption: ${json.error?.message ?? res.status}`);
  return (json.choices?.[0]?.message?.content ?? "").trim();
}

export const QUALITY_COST = 0.003;

/**
 * A second opinion on a post before it is approved: a score out of 10 and short notes.
 * Judges the caption against the brand and the video, and the post's timing and platforms.
 */
export async function checkQuality(input: {
  caption: string;
  platforms: string[];
  when: string;
  brand: string;
  video: string;
  goal: string;
}): Promise<{ score: number; notes: string }> {
  if (!process.env.OPENAI_API_KEY) throw new Error("The quality check needs an OpenAI key.");
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_CAPTION_MODEL ?? "gpt-5.4-mini",
      messages: [
        {
          role: "user",
          content:
            "You review social media posts for a small business before they go out. Score this post from 0 to 10 and give at most three short, specific fixes.\n" +
            "Check: does the caption hook in the first line, match the brand's tone, describe the product correctly, have a clear call to action, suit each platform, and avoid spelling mistakes or false claims? " +
            "A score of 8 or more means ready to approve.\n\n" +
            [input.brand, input.goal && `Campaign goal: ${input.goal}`, input.video && `The video: ${input.video}`, `Platforms: ${input.platforms.join(", ") || "none picked"}`, `Goes out: ${input.when}`]
              .filter(Boolean)
              .join("\n") +
            `\n\nCaption:\n${input.caption || "(empty)"}`,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "quality",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["score", "notes"],
            properties: { score: { type: "number" }, notes: { type: "array", items: { type: "string" } } },
          },
        },
      },
    }),
  });
  const json = (await res.json()) as { choices?: { message?: { content?: string } }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(`OpenAI could not check the post: ${json.error?.message ?? res.status}`);
  const out = JSON.parse(json.choices?.[0]?.message?.content ?? "{}") as { score?: number; notes?: string[] };
  const score = Math.max(0, Math.min(10, Math.round((out.score ?? 0) * 10) / 10));
  return { score, notes: (out.notes ?? []).slice(0, 3).join("\n") };
}
