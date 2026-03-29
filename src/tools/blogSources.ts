import type { RawArticle } from "../types/state.js";

const DEFAULT_BLOG_SOURCES = [
  "https://www.aggressivehydraulics.com/blog/",
  "https://coastalhydraulicstx.com/blogs/",
  "https://servokinetics.com/blog/",
  "https://whyps.com/blogs",
  "https://www.rupeshydraulics.com/blog"
];

function parseSourcesFromEnv(): string[] {
  const raw = process.env.BLOG_SOURCE_URLS?.trim();
  if (!raw) return DEFAULT_BLOG_SOURCES;
  return raw
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, "\"")
    .replace(/\s+/g, " ")
    .trim();
}

function extractLinks(html: string, baseUrl: string): Array<{ url: string; text: string }> {
  const links: Array<{ url: string; text: string }> = [];
  const re = /<a\b[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gims;
  let match: RegExpExecArray | null = null;

  while ((match = re.exec(html)) !== null) {
    const href = match[1];
    const text = stripHtml(match[2] ?? "");
    if (!href || href.startsWith("#") || href.startsWith("mailto:")) continue;
    try {
      const abs = new URL(href, baseUrl).toString();
      links.push({ url: abs, text });
    } catch {
      continue;
    }
  }

  return links;
}

function looksLikeArticle(url: string, sourceUrl: string): boolean {
  try {
    const u = new URL(url);
    const s = new URL(sourceUrl);
    if (u.hostname !== s.hostname) return false;
    const p = u.pathname.toLowerCase();
    if (p === "/" || p === s.pathname.toLowerCase()) return false;
    if (/\.(jpg|jpeg|png|gif|svg|pdf|webp|mp4|mp3)$/i.test(p)) return false;
    return p.includes("blog") || p.split("/").filter(Boolean).length >= 2;
  } catch {
    return false;
  }
}

function sourceName(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "Unknown";
  }
}

async function scrapeSource(url: string): Promise<RawArticle[]> {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return [];
  const html = await res.text();

  const links = extractLinks(html, url)
    .filter(link => looksLikeArticle(link.url, url))
    .filter(link => link.text.length > 12);

  const seen = new Set<string>();
  const out: RawArticle[] = [];

  for (const link of links) {
    if (seen.has(link.url)) continue;
    seen.add(link.url);
    out.push({
      title: link.text,
      url: link.url,
      source: { name: sourceName(url) },
      description: `From ${sourceName(url)}`
    });
    if (out.length >= 10) break;
  }

  return out;
}

export async function fetchFromBlogSources(): Promise<RawArticle[]> {
  const sources = parseSourcesFromEnv();
  const batches = await Promise.all(sources.map(scrapeSource));
  const merged = batches.flat();

  const seen = new Set<string>();
  const deduped: RawArticle[] = [];
  for (const item of merged) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    deduped.push(item);
  }

  return deduped.slice(0, 40);
}
