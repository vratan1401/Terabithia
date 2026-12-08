import type { Source } from "./chunk";
import type { Stored } from "./index-store";

export function planSync(
  // `chunkCount` is how many chunks this source should currently have stored. Comparing it
  // against how many are actually stored catches a source left partially indexed by an
  // interrupted sync (cancelled effect, an embed call that errored mid-source), which an
  // `updatedAt`-only comparison would otherwise call "unchanged" forever.
  sources: (Pick<Source, "id" | "updatedAt"> & { chunkCount: number })[],
  stored: Pick<Stored, "sourceId" | "updatedAt">[],
): { embed: string[]; drop: string[] } {
  const storedUpdatedAtById = new Map(stored.map((s) => [s.sourceId, s.updatedAt]));
  const storedCountById = new Map<string, number>();
  for (const s of stored) {
    storedCountById.set(s.sourceId, (storedCountById.get(s.sourceId) ?? 0) + 1);
  }
  const sourceIds = new Set(sources.map((s) => s.id));

  const embed: string[] = [];
  const drop: string[] = [];

  for (const source of sources) {
    const storedUpdatedAt = storedUpdatedAtById.get(source.id);
    const storedCount = storedCountById.get(source.id) ?? 0;
    if (storedUpdatedAt === undefined) {
      embed.push(source.id);
    } else if (storedUpdatedAt !== source.updatedAt || storedCount !== source.chunkCount) {
      drop.push(source.id);
      embed.push(source.id);
    }
  }

  for (const id of storedUpdatedAtById.keys()) {
    if (!sourceIds.has(id) && !drop.includes(id)) drop.push(id);
  }

  return { embed, drop };
}
