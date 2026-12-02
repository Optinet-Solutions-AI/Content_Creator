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
}): Promise<string> {
  if (!process.env.OPENAI_API_KEY) throw new Error("Writing captions needs an OpenAI key.");
  const facts = [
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
