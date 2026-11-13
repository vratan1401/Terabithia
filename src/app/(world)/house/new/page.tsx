import Link from "next/link";
import { PageHeader, Panel } from "@/components/ui";
import { getProfile } from "@/lib/profile";
import type { EntryType } from "@/lib/types";
import { createEntry } from "../actions";
import { EntryForm } from "../EntryForm";

const ALLOWED: EntryType[] = ["journal", "letter", "reflection", "homework"];

export default async function NewEntryPage({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  const [{ type }, profile] = await Promise.all([searchParams, getProfile()]);
  const defaultType = ALLOWED.includes(type as EntryType) ? (type as EntryType) : "journal";

  return (
    <div>
      <Link href="/house" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the house
      </Link>
      <div className="mt-4">
        <PageHeader emoji={defaultType === "letter" ? "✉️" : "✏️"} title={defaultType === "letter" ? "A new letter" : "A fresh page"} />
      </div>
      <Panel>
        <EntryForm action={createEntry} defaultType={defaultType} submitLabel="Save" guideMode={profile.guide_mode} />
      </Panel>
    </div>
  );
}
