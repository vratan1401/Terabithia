import { cosine } from "./rank";

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).filter(Boolean).length >= 4);
}

export type Theme = { label: string; quotes: { sourceId: string; text: string; date: string }[] };

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "if", "then", "so", "because",
  "of", "to", "in", "on", "at", "for", "with", "about", "as", "by",
  "is", "are", "was", "were", "be", "been", "being", "am",
  "i", "you", "he", "she", "it", "we", "they", "me", "him", "her",
  "us", "them", "my", "your", "his", "its", "our", "their",
  "this", "that", "these", "those",
  "has", "have", "had", "do", "does", "did",
  "not", "no", "yes", "all", "any", "some", "there",
  "will", "would", "can", "could", "should", "may", "might", "must",
  "still", "just", "very", "really", "than", "too", "lately", "now",
  "up", "down", "out", "off", "over", "again", "like", "get", "got",
]);

const QUOTE_CAP = 2;

type Sentence = { sourceId: string; date: string; text: string; vec: Float32Array };

type Cluster = { sum: Float32Array; centroid: Float32Array; count: number; members: Sentence[] };

function normalize(v: Float32Array): Float32Array {
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  if (norm === 0) return v;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / norm;
  return out;
}

export function themes(
  sentences: Sentence[],
  opts?: { threshold?: number; max?: number },
): Theme[] {
  const threshold = opts?.threshold ?? 0.55;
  const max = opts?.max ?? 4;

  const ordered = [...sentences].sort((a, b) => a.date.localeCompare(b.date));

  const clusters: Cluster[] = [];

  for (const sentence of ordered) {
    let best: Cluster | undefined;
    let bestScore = -Infinity;
    for (const cluster of clusters) {
      const score = cosine(sentence.vec, cluster.centroid);
      if (score >= threshold && score > bestScore) {
        best = cluster;
        bestScore = score;
      }
    }

    if (best) {
      for (let i = 0; i < best.sum.length; i++) best.sum[i] += sentence.vec[i];
      best.count += 1;
      best.centroid = normalize(best.sum.map((x) => x / best.count) as Float32Array);
      best.members.push(sentence);
    } else {
      const sum = Float32Array.from(sentence.vec);
      clusters.push({ sum, centroid: normalize(Float32Array.from(sentence.vec)), count: 1, members: [sentence] });
    }
  }

  const kept = clusters
    .filter((c) => c.members.length >= 2)
    .sort((a, b) => b.members.length - a.members.length)
    .slice(0, max);

  return kept.map((cluster) => ({
    label: labelFor(cluster.members),
    quotes: cluster.members
      .map((m) => ({ sourceId: m.sourceId, text: m.text, date: m.date, sim: cosine(m.vec, cluster.centroid) }))
      .sort((a, b) => b.sim - a.sim)
      .slice(0, QUOTE_CAP)
      .map(({ sourceId, text, date }) => ({ sourceId, text, date })),
  }));
}

function labelFor(members: Sentence[]): string {
  const counts = new Map<string, number>();
  for (const member of members) {
    const words = member.text.toLowerCase().match(/[a-z]+/g) ?? [];
    for (const word of words) {
      if (STOPWORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  let bestWord = "";
  let bestCount = -1;
  for (const [word, count] of counts) {
    if (count > bestCount) {
      bestWord = word;
      bestCount = count;
    }
  }
  return bestWord.charAt(0).toUpperCase() + bestWord.slice(1);
}
