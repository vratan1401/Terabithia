"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { normalizeTags } from "@/lib/tags";
import { openValue, sealValue } from "@/lib/vault/store";
import type { Field } from "./formFields";
import { useDraft } from "./useDraft";

/**
 * A <form> that encrypts its `seal()`-marked fields before calling the Server Action,
 * and opens their stored values into the fields when it appears. Fields stay disabled
 * until they've been filled, so nobody types into a half-loaded form.
 *
 * With `draft` (a stable id for this form, e.g. "entry:<id>"), unsaved changes are kept as an
 * encrypted draft in this browser, brought back when the form opens again, and closing the tab
 * with unsaved changes asks first. See useDraft.ts and src/lib/vault/drafts.ts.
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
  const drafts = useDraft(ref, draft);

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
      if (!ready) drafts.settle(form).finally(() => live && setReady(true));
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
        return drafts.settle(form).finally(() => live && setReady(true));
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
    return drafts.saving(() => action(fd));
  }

  const restored = drafts.restored;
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
          <button type="button" onClick={drafts.discard} className="font-pixel text-sm underline underline-offset-4 cursor-pointer">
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
