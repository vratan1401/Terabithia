"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { normalizeTags } from "@/lib/tags";
import { clearDraft, loadDraft, saveDraft, type DraftFields } from "@/lib/vault/drafts";
import { openValue, sealValue } from "@/lib/vault/store";

type Field = HTMLInputElement | HTMLTextAreaElement;
type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const SKIP = new Set(["hidden", "submit", "button", "reset", "file", "password", "image"]);
const SAVE_AFTER_MS = 500;

/** The fields a person can change, keyed "name#n" (n counts repeats of a name, e.g. radios). */
function controls(form: HTMLFormElement): [string, Control][] {
  const seen: Record<string, number> = {};
  const out: [string, Control][] = [];
  for (const el of form.elements) {
    const ok =
      (el instanceof HTMLInputElement && !SKIP.has(el.type)) ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement;
    if (!ok || !el.name) continue;
    const n = (seen[el.name] = (seen[el.name] ?? -1) + 1);
    out.push([`${el.name}#${n}`, el]);
  }
  return out;
}

const isCheck = (el: Control): el is HTMLInputElement =>
  el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio");

function snapshot(form: HTMLFormElement): DraftFields {
  const out: DraftFields = {};
  for (const [k, el] of controls(form)) out[k] = isCheck(el) ? el.checked : el.value;
  return out;
}

function apply(form: HTMLFormElement, fields: DraftFields) {
  for (const [k, el] of controls(form)) {
    if (!(k in fields)) continue;
    if (isCheck(el)) el.checked = fields[k] === true;
    else el.value = String(fields[k]);
  }
}

function same(a: DraftFields, b: DraftFields) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** Identifies the saved version the form was opened from (to notice it changed elsewhere since a draft). */
function versionOf(form: HTMLFormElement) {
  let h = 2166136261;
  for (const el of form.querySelectorAll<Field>("[data-sealed-default]")) {
    const s = el.dataset.sealedDefault!;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h = Math.imul(h ^ 124, 16777619);
  }
  return (h >>> 0).toString(36);
}

const isRedirect = (e: unknown) =>
  typeof e === "object" && e !== null && String((e as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT");

/**
 * A <form> that encrypts its `seal()`-marked fields before calling the Server Action,
 * and opens their stored values into the fields when it appears. Fields stay disabled
 * until they've been filled, so nobody types into a half-loaded form.
 *
 * With `draft` (a stable id for this form, e.g. "entry:<id>"), unsaved changes are kept as an
 * encrypted draft in this browser, brought back when the form opens again, and closing the tab
 * with unsaved changes asks first. See src/lib/vault/drafts.ts.
 */
export function SealedForm({
  action,
  draft,
  children,
  ...props
}: { action: (fd: FormData) => Promise<void>; draft?: string } & Omit<ComponentProps<"form">, "action">) {
  const ref = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [restored, setRestored] = useState<{ at: number; stale: boolean } | null>(null);
  const baseline = useRef<DraftFields | null>(null); // the fields as saved (after opening)
  const version = useRef("");
  const dirty = useRef(false);
  const submitting = useRef(false);
  const triedRestore = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fields now show the saved version: remember it, and (once) bring back a draft over it.
  async function settle(form: HTMLFormElement) {
    baseline.current = snapshot(form);
    version.current = versionOf(form);
    dirty.current = false;
    if (!draft || triedRestore.current) return;
    triedRestore.current = true;
    const d = await loadDraft(draft);
    if (!d) return;
    const now = baseline.current;
    // Only keys that still exist, so a changed form doesn't get stray values.
    const fields = Object.fromEntries(Object.entries(d.fields).filter(([k]) => k in now));
    if (same({ ...now, ...fields }, now)) return clearDraft(draft);
    apply(form, fields);
    dirty.current = true;
    setRestored({ at: d.at, stale: d.base !== version.current });
  }

  async function saveNow() {
    const form = ref.current;
    if (!draft || !form || !baseline.current || submitting.current) return;
    const snap = snapshot(form);
    if (same(snap, baseline.current)) {
      dirty.current = false;
      clearDraft(draft);
      return;
    }
    dirty.current = true;
    await saveDraft(draft, snap, version.current);
  }

  function flush() {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    void saveNow();
  }

  // Keep a draft while typing; save straight away when the tab is hidden or closing; ask before closing.
  useEffect(() => {
    const form = ref.current;
    if (!draft || !form) return;
    const onEdit = () => {
      if (!baseline.current) return;
      dirty.current = true;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        void saveNow();
      }, SAVE_AFTER_MS);
    };
    const onHide = () => document.visibilityState === "hidden" && flush();
    const onLeave = (e: BeforeUnloadEvent) => {
      flush();
      if (dirty.current && !submitting.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    form.addEventListener("input", onEdit);
    form.addEventListener("change", onEdit);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      flush();
      form.removeEventListener("input", onEdit);
      form.removeEventListener("change", onEdit);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      window.removeEventListener("beforeunload", onLeave);
    };
    // saveNow/flush only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  function discard() {
    const form = ref.current;
    if (!form || !baseline.current || !draft) return;
    apply(form, baseline.current);
    clearDraft(draft);
    dirty.current = false;
    setRestored(null);
  }

  // Runs after every render: fills any field whose stored value is new (e.g. after a save re-renders the page).
  // No dependency list on purpose; it only sets state when something actually changed.
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    let live = true;
    const pending = [...form.querySelectorAll<Field>("[data-sealed-default]")].filter(
      (el) => el.dataset.sealedApplied !== el.dataset.sealedDefault,
    );
    if (pending.length === 0) {
      if (!ready) settle(form).finally(() => live && setReady(true));
      return () => {
        live = false;
      };
    }
    Promise.all(
      pending.map(async (el) => {
        const stored = el.dataset.sealedDefault!;
        const text =
          el.dataset.seal === "tags"
            ? (await Promise.all((JSON.parse(stored) as string[]).map((t) => openValue(t)))).join(", ")
            : ((await openValue(stored)) ?? "");
        return { el, stored, text };
      }),
    ).then(
      (done) => {
        if (!live) return;
        for (const { el, stored, text } of done) {
          // defaultValue too, so React's post-submit form reset restores the opened text, not blank.
          el.defaultValue = text;
          el.value = text;
          el.dataset.sealedApplied = stored;
        }
        return settle(form).finally(() => live && setReady(true));
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  });

  async function run(fd: FormData) {
    const form = ref.current!;
    for (const el of form.querySelectorAll<Field>("[data-seal]")) {
      const name = el.name;
      if (!name) continue;
      const raw = fd.get(name);
      if (typeof raw !== "string") continue;
      if (el.dataset.seal === "tags") {
        fd.delete(name);
        for (const t of normalizeTags(raw)) fd.append(name, await sealValue(t));
      } else {
        const text = el.dataset.seal === "raw" ? (raw.trim() ? raw : "") : raw.trim();
        fd.set(name, await sealValue(text));
      }
    }
    if (!draft) return action(fd);

    // Drop the draft as the save goes out (a redirect may never come back here);
    // if saving fails, the text is still in the form and the draft is written again.
    submitting.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    clearDraft(draft);
    try {
      await action(fd);
    } catch (e) {
      submitting.current = false;
      if (isRedirect(e)) saved();
      else void saveNow();
      throw e;
    }
    submitting.current = false;
    saved();
  }

  function saved() {
    if (draft) clearDraft(draft);
    dirty.current = false;
    setRestored(null);
    // Forms that stay on the page are reset by React after the action; take the new baseline then.
    setTimeout(() => {
      if (ref.current) baseline.current = snapshot(ref.current);
    }, 0);
  }

  return (
    <form ref={ref} action={run} {...props}>
      {restored && (
        <div role="status" className="pixel-border-thin bg-butter px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex-1 min-w-48">
            📝 Brought back what you were writing (
            {new Date(restored.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}). It isn&apos;t
            saved yet.
            {restored.stale && " This page was saved somewhere else since then, so check it before saving."}
          </span>
          <button type="button" onClick={discard} className="font-pixel text-sm underline underline-offset-4 cursor-pointer">
            Discard draft
          </button>
        </div>
      )}
      <fieldset disabled={!ready} className="contents">
        {children}
      </fieldset>
      {failed && <p className="text-pink-deep mt-2">Some of this couldn&apos;t be opened. Please reload the page.</p>}
    </form>
  );
}
