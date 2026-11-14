import Link from "next/link";
import { TopBar } from "@/components/TopBar";
import { ArrowNav } from "@/components/ArrowNav";
import { createClient } from "@/lib/supabase/server";
import { prettyDate } from "@/lib/dates";

export default async function WorldLayout({ children }: { children: React.ReactNode }) {
  // If the most recent weekly backup failed, show a small, calm banner.
  const supabase = await createClient();
  const { data: lastRun } = await supabase
    .from("backup_runs")
    .select("ran_at,ok")
    .is("deleted_at", null)
    .order("ran_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return (
    <>
      <ArrowNav />
      <TopBar />
      {lastRun && !lastRun.ok && (
        <div className="bg-butter pixel-border-thin">
          <p className="max-w-5xl mx-auto px-4 py-2 font-pixel text-base">
            📮 The weekly backup on {prettyDate(lastRun.ran_at)} didn&apos;t go through.{" "}
            <Link href="/archive" className="underline underline-offset-4">
              Download a copy from the Archive
            </Link>{" "}
            to be safe.
          </p>
        </div>
      )}
      <main className="max-w-5xl mx-auto px-4 py-6 sm:py-10">{children}</main>
    </>
  );
}
