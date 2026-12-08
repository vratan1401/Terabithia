import type { Source } from "./chunk";
import type { Stored } from "./index-store";

export function planSync(
  sources: Pick<Source, "id" | "updatedAt">[],
  stored: Pick<Stored, "sourceId" | "updatedAt">[],
): { embed: string[]; drop: string[] } {
  const storedById = new Map(stored.map((s) => [s.sourceId, s.updatedAt]));
  const sourceIds = new Set(sources.map((s) => s.id));

  const embed: string[] = [];
  const drop: string[] = [];

  for (const source of sources) {
    const storedUpdatedAt = storedById.get(source.id);
    if (storedUpdatedAt === undefined) {
      embed.push(source.id);
    } else if (storedUpdatedAt !== source.updatedAt) {
      drop.push(source.id);
      embed.push(source.id);
    }
  }

  for (const id of storedById.keys()) {
    if (!sourceIds.has(id) && !drop.includes(id)) drop.push(id);
  }

  return { embed, drop };
}
