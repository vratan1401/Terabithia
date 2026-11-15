// Row types mirroring supabase/migrations/0001_init.sql.

type Base = {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type Chapter = Base & {
  title: string;
  therapist_name: string | null;
  modality: string | null;
  start_date: string;
  end_date: string | null;
  notes: string | null;
};

export type Session = Base & {
  chapter_id: string | null;
  date: string;
  number: number | null;
  format: "in_person" | "online" | null;
  prep_notes: string | null;
  takeaways: string | null;
  mood_before: number | null;
  mood_after: number | null;
};

export type EntryType = "journal" | "letter" | "homework" | "reflection" | "capsule";

export type Entry = Base & {
  chapter_id: string | null;
  session_id: string | null;
  type: EntryType;
  template: string;
  title: string | null;
  body: string;
  data: Record<string, unknown>;
  to_whom: string | null;
  sealed: boolean;
  unlock_at: string | null;
  heavy: boolean;
  tags: string[];
  schema_version: number;
};

export type HomeworkStatus = "todo" | "doing" | "done" | "skipped";

export type Homework = Base & {
  session_id: string | null;
  title: string;
  instructions: string | null;
  template: string;
  status: HomeworkStatus;
  due_date: string | null;
  entry_id: string | null;
  discuss_next_session: boolean;
};

export type Anchor = Base & {
  name: string;
  emoji: string | null;
  why: string | null;
  cadence: "daily" | "weekdays" | "weekly" | "as_needed";
  source: "therapist" | "self";
  status: "active" | "paused" | "retired";
  started_at: string;
  retired_at: string | null;
  retired_reason: string | null;
};

export type AnchorResult = "done" | "partly" | "not_today";

export type AnchorLog = Base & {
  anchor_id: string;
  date: string;
  result: AnchorResult;
  note: string | null;
};

export type BringUp = Base & {
  text: string;
  resolved_in_session_id: string | null;
};

export type GuideMode = "therapist" | "self";
export type PetSpecies = "cat" | "dog";

export type Profile = Base & {
  guide_mode: GuideMode;
  character_gender: "girl" | "boy" | null;
  pet_species: PetSpecies | null;
  /** Coat key, see PET_COATS in src/lib/profile.ts */
  pet_coat: string | null;
  pet_name: string | null;
  /** Hide the game layer and show a simple menu instead. */
  plain_mode: boolean;
  /** null = new: hasn't finished or skipped Pip's welcome walk yet. */
  onboarded_at: string | null;
  /** Last IST date (YYYY-MM-DD) the world was opened. */
  last_seen_on: string | null;
};

/** Every table included in exports/backups, in a sensible reading order. */
export const EXPORT_TABLES = [
  "chapters",
  "sessions",
  "entries",
  "homework",
  "anchors",
  "anchor_logs",
  "checkins",
  "bring_up",
  "insights",
  "sightings",
  "goals",
  "tools",
  "safe_card",
  "milestones",
  "assessments",
  "profiles",
  "vaults",
] as const;
