import Link from "next/link";
import { PageHeader, Panel } from "@/components/ui";
import { todayIST } from "@/lib/dates";
import { getProfile } from "@/lib/profile";
import { createSession } from "../../actions";
import { SessionForm } from "../../SessionForm";
import { labWords } from "@/lib/wording";

export default async function NewSessionPage() {
  const w = labWords((await getProfile()).guide_mode);
  return (
    <div>
      <Link href="/lab" className="font-pixel text-base text-ink-soft hover:text-ink">
        ← Back to the lab
      </Link>
      <div className="mt-4">
        <PageHeader emoji={w.newSessionEmoji} title={w.newSessionTitle} subtitle="Fill in what you can. You can come back after." />
      </div>
      <Panel>
        <SessionForm action={createSession} defaultDate={todayIST()} submitLabel={w.sessionCreate} words={w} />
      </Panel>
    </div>
  );
}
