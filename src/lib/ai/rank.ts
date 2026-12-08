export function cosine(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return dot;
}

export type Hit = { sourceId: string; n: number; text: string; score: number };

export function search(
  query: { text: string; vec: Float32Array },
  items: { sourceId: string; n: number; text: string; vec: Float32Array }[],
  k = 5,
): Hit[] {
  const keywords = query.text
    .split(/\W+/)
    .filter((w) => w.length >= 3)
    .map((w) => w.toLowerCase());

  const bestBySource = new Map<string, Hit>();

  for (const item of items) {
    let score = cosine(query.vec, item.vec);
    const lowerText = item.text.toLowerCase();
    if (keywords.some((w) => lowerText.includes(w))) score += 0.1;

    const existing = bestBySource.get(item.sourceId);
    if (!existing || score > existing.score) {
      bestBySource.set(item.sourceId, { sourceId: item.sourceId, n: item.n, text: item.text, score });
    }
  }

  return Array.from(bestBySource.values())
    .filter((hit) => hit.score >= 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}
