"use client";

// Drafts for a SealedForm: unsaved changes kept as an encrypted draft in this browser, brought back
// when the form opens again; closing the tab with unsaved changes asks first. See src/lib/vault/drafts.ts.

import { useEffect, useRef, useState, type RefObject } from "react";
import { clearDraft, loadDraft, saveDraft, type DraftFields } from "@/lib/vault/drafts";
import { apply, isRedirect, same, snapshot, versionOf } from "./formFields";

const SAVE_AFTER_MS = 500;

/** `draft` = a stable id for this form (e.g. "entry:<id>"), or undefined for no drafts. */
export function useDraft(ref: RefObject<HTMLFormElement | null>, draft: string | undefined) {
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

  function saved() {
    if (draft) clearDraft(draft);
    dirty.current = false;
    setRestored(null);
    // Forms that stay on the page are reset by React after the action; take the new baseline then.
    setTimeout(() => {
      if (ref.current) baseline.current = snapshot(ref.current);
    }, 0);
  }

  /** Run the save with the draft handled around it. */
  async function saving(send: () => Promise<void>) {
    if (!draft) return send();
    // Drop the draft as the save goes out (a redirect may never come back here);
    // if saving fails, the text is still in the form and the draft is written again.
    submitting.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    clearDraft(draft);
    try {
      await send();
    } catch (e) {
      submitting.current = false;
      if (isRedirect(e)) saved();
      else void saveNow();
      throw e;
    }
    submitting.current = false;
    saved();
  }

  return { restored, settle, discard, saving };
}
