import type { DigestState } from "../types/state.js";
import { fetchFromBlogSources } from "../tools/blogSources.js";

export async function fetchNewsNode(_state: DigestState): Promise<Partial<DigestState>> {
  const articles = await fetchFromBlogSources();

  return { articles };
}
