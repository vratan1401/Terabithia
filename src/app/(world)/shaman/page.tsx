import { PageHeader } from "@/components/ui";
import { getProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { todayIST } from "@/lib/dates";
import { prepWindow } from "@/lib/ai/chunk";
import { shamanWords } from "@/lib/wording/shaman";
import { MindSearch } from "./MindSearch";

export default async function ShamanPage() {
  const supabase = await createClient();
  const [profile, sessionRes] = await Promise.all([
    getProfile(),
    supabase.from("sessions").select("date").is("deleted_at", null).order("date", { ascending: false }).limit(1),
  ]);

  const today = todayIST();
  const latestSession = (sessionRes.data?.[0] as { date: string } | undefined)?.date ?? null;
  const startDate = prepWindow(latestSession, profile.guide_mode, today);
  const w = shamanWords(profile.guide_mode);

  return (
    <div className="space-y-10">
      <PageHeader emoji="🧘" title={w.title} subtitle={w.subtitle} />
      <MindSearch startDate={startDate} mode={profile.guide_mode} />
    </div>
  );
}
