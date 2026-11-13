import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildBackup } from "@/lib/backup";

export const dynamic = "force-dynamic";

/** "Download everything": the logged-in user's data as a zip (RLS-scoped). */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not logged in" }, { status: 401 });

  const { data, filename } = await buildBackup(supabase);
  return new Response(data, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
