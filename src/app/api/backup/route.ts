import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createServiceClient } from "@/lib/supabase/server";
import { buildBackup } from "@/lib/backup";
import { prettyDate, todayIST } from "@/lib/dates";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Weekly backup, triggered by Vercel Cron (see vercel.json).
 * Exports the account whose email is BACKUP_TO_EMAIL and emails it the zip.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const to = process.env.BACKUP_TO_EMAIL?.trim().toLowerCase();
  const from = process.env.BACKUP_FROM_EMAIL || "onboarding@resend.dev";
  const resendKey = process.env.RESEND_API_KEY;
  if (!to || !resendKey) {
    return NextResponse.json({ error: "BACKUP_TO_EMAIL / RESEND_API_KEY not set" }, { status: 500 });
  }

  const supabase = createServiceClient();

  // Find the user to back up (the account that logs in with BACKUP_TO_EMAIL).
  let userId: string | undefined;
  for (let page = 1; !userId; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return NextResponse.json({ error: "Could not list users" }, { status: 500 });
    userId = data.users.find((u) => u.email?.toLowerCase() === to)?.id;
    if (data.users.length < 200) break;
  }
  if (!userId) return NextResponse.json({ error: "No account for BACKUP_TO_EMAIL" }, { status: 500 });

  try {
    const { data, filename, counts } = await buildBackup(supabase, userId);
    const summary = [
      `${counts.entries} pages`,
      `${counts.sessions} sessions`,
      `${counts.homework} homework`,
      `${counts.anchors} anchors`,
      `${counts.anchor_logs} anchor check-ins`,
    ].join(" · ");

    const resend = new Resend(resendKey);
    const { error } = await resend.emails.send({
      from,
      to,
      subject: `🌳 Your Terabithia backup for the week of ${prettyDate(todayIST())}`,
      text:
        `Hi! Here's this week's Terabithia backup.\n\n${summary}\n\n` +
        `Your writing inside it stays locked: it opens only with your unlock phrase or recovery key.\n` +
        `For a readable copy, use Archive → Download everything in Terabithia. 🌱\n\n– Pip`,
      attachments: [{ filename, content: Buffer.from(data as ArrayBuffer) }],
    });
    if (error) throw new Error(`Resend: ${error.message}`);

    await supabase.from("backup_runs").insert({ user_id: userId, ok: true, detail: summary });
    return NextResponse.json({ ok: true });
  } catch (e) {
    const detail = e instanceof Error ? e.message : String(e);
    await supabase.from("backup_runs").insert({ user_id: userId, ok: false, detail: detail.slice(0, 500) });
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
