import type { Source } from "./chunk";

export function planSync(
  sources: Pick<Source, "id" | "updatedAt">[],
  stored: { sourceId: string; updatedAt: string }[],
): { embed: string[]; drop: string[] } {
  const storedBywId = new Map(stored.map((s) => [s.sourceId, s.updatedAt]));
  const sourceIds = new Set(sources.map((s) => s.id));

  const embed: string[] = [];
  const drop: string[] = [];

  for (const source of sources) {
    const storedUpdatedAt = storedBywId.get(source.id);
    if (storedUpdatedAt === undefined) {
      embed.push(source.id);
    } else if (storedUpdatedAt !== source.updatedAt) {
      drop.push(source.id);
      embed.push(source.id);
    }
  }

  for (const id of storedBywId.keys()) {
    if (!sourceIds.has(id) && !drop.includes(id)) drop.push(id);
  }

  return { embed, drop };
}
