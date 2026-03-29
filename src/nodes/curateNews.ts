import type { DigestState, CuratedItem } from "../types/state.js";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { z } from "zod";

const CuratedSchema = z.object({
  items: z.array(
    z.object({
      title: z.string(),
      url: z.string().url(),
      source: z.string(),
      publishedAt: z.string().nullable().optional(),
      why_it_matters: z.string(),
      score: z.number().min(0).max(100)
    })
  )
});

export async function curateNewsNode(state: DigestState): Promise<Partial<DigestState>> {
  const llm = new ChatGoogleGenerativeAI({
    apiKey: process.env.GOOGLE_STUDIO_API_KEY,
    model: "gemini-2.5-flash",
    temperature: 0.3
  });

  const trimmed = state.articles
    .filter(a => a?.title && a?.url)
    .map(a => ({
      title: a.title,
      url: a.url,
      source: a.source?.name ?? "Unknown",
      publishedAt: a.publishedAt ?? null,
      description: a.description ?? null
    }));

  const prompt = `
You are an expert hydraulic industry news curator identifying what is currently
"talk of the town" in hydraulics.

Your job:
Select the TOP 5 MOST TRENDING and IMPORTANT hydraulic content items.

Focus on:
- Hydraulic cylinder systems, maintenance, troubleshooting, reliability, and safety
- Industrial applications in manufacturing, marine, heavy equipment, and automation
- Product updates, technical guides, and process improvements
- Practical advice that engineers, technicians, and plant teams can act on

Avoid:
- Generic opinion blogs
- Marketing fluff
- Low-impact articles
- Duplicates or reprints

VERY IMPORTANT:
Pick items that feel like:
"This is what hydraulic professionals would care about right now."

For each selected item include:
{
  title,
  url,
  source,
  publishedAt,
  why_it_matters: ONE concise practical sentence explaining why hydraulic professionals should care,
  score: number from 0-100 (trend + importance combined)
}

Return STRICT JSON only:
{ "items": [...] }

Articles:
${JSON.stringify(trimmed, null, 2)}
`;

  const res = await llm.invoke(prompt);
  let raw = String(res.content ?? "").trim();
  const fence = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) raw = fence[1].trim();

  const parsed = CuratedSchema.parse(JSON.parse(raw));
  const curated: CuratedItem[] = parsed.items
    .sort((a, b) => b.score - a.score);

  return { curated };
}
