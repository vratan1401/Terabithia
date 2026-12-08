// Offline retrieval-quality harness: embeds the fake fixture with the same model the app
// uses, ranks the eval queries against it, and reports recall@3 / MRR. Run with `npm run eval:ai`.
import { env, pipeline } from "@huggingface/transformers";
import { describe, expect, it } from "vitest";
import { chunk, type Source } from "../chunk";
import { cosine } from "../rank";
import { fixture } from "./fixture";
import { queries } from "./queries";

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = "public/models/";

type Extractor = (
  texts: string[],
  options: { pooling: "mean"; normalize: boolean },
) => Promise<{ tolist(): number[][] }>;

async function embedAll(texts: string[]): Promise<Float32Array[]> {
  const extract = (await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
    dtype: "q8",
  })) as unknown as Extractor;
  const vecs: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const batch = texts.slice(i, i + 16);
    const output = await extract(batch, { pooling: "mean", normalize: true });
    for (const v of output.tolist()) vecs.push(new Float32Array(v));
  }
  return vecs;
}

type Item = { sourceId: string; n: number; text: string; vec: Float32Array };

async function buildIndex(maxChars?: number): Promise<Item[]> {
  const chunks: { sourceId: string; n: number; text: string }[] = [];
  for (const entry of fixture) {
    const source: Source = { kind: "entry", id: entry.id, updatedAt: "", date: "", heavy: false, text: entry.text };
    for (const c of maxChars === undefined ? chunk(source) : chunk(source, maxChars)) chunks.push(c);
  }
  const vecs = await embedAll(chunks.map((c) => c.text));
  return chunks.map((c, i) => ({ ...c, vec: vecs[i] }));
}

function topK(queryVec: Float32Array, items: Item[], k: number): string[] {
  const bestBySource = new Map<string, number>();
  for (const item of items) {
    const score = cosine(queryVec, item.vec);
    const existing = bestBySource.get(item.sourceId);
    if (existing === undefined || score > existing) bestBySource.set(item.sourceId, score);
  }
  return Array.from(bestBySource.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, k)
    .map(([id]) => id);
}

async function measure(items: Item[]): Promise<{ recallAt3: number; mrr: number }> {
  const queryVecs = await embedAll(queries.map((q) => q.q));
  let hits = 0;
  let reciprocalSum = 0;
  queries.forEach((query, i) => {
    const ranked = topK(queryVecs[i], items, 5);
    const top3 = ranked.slice(0, 3);
    if (query.expect.some((id) => top3.includes(id))) hits++;
    const rank = ranked.findIndex((id) => query.expect.includes(id));
    if (rank !== -1) reciprocalSum += 1 / (rank + 1);
  });
  return { recallAt3: hits / queries.length, mrr: reciprocalSum / queries.length };
}

describe("mind index retrieval quality", () => {
  it(
    "meets recall@3 >= 0.8 on the fake fixture",
    async () => {
      const items = await buildIndex();
      const { recallAt3, mrr } = await measure(items);
      console.log(`recall@3 = ${recallAt3.toFixed(3)}, MRR = ${mrr.toFixed(3)}`);
      expect(recallAt3).toBeGreaterThanOrEqual(0.8);
    },
    120_000,
  );
});
