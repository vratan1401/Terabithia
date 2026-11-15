"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { normalizeTags } from "@/lib/tags";
import { openValue, sealValue } from "@/lib/vault/store";

/**
 * Marks an input whose value is encrypted in the browser before it's sent.
 * - "text": trimmed at the edges (titles, short fields)
 * - "raw": kept exactly, except whitespace-only becomes empty (long writing)
 * - "tags": comma list → normalised → each tag encrypted on its own
 */
export function seal(kind: "text" | "raw" | "tags" = "text", stored?: string | string[] | null) {
  const attrs: Record<string, string> = { "data-seal": kind };
  if (stored != null && stored !== "" && !(Array.isArray(stored) && stored.length === 0)) {
    attrs["data-sealed-default"] = Array.isArray(stored) ? JSON.stringify(stored) : stored;
  }
  return attrs;
}

type Field = HTMLInputElement | HTMLTextAreaElement;

/**
 * A <form> that encrypts its `seal()`-marked fields before calling the Server Action,
 * and opens their stored values into the fields when it appears. Fields stay disabled
 * until they've been filled, so nobody types into a half-loaded form.
 */
export function SealedForm({
  action,
  children,
  ...props
}: { action: (fd: FormData) => Promise<void> } & Omit<ComponentProps<"form">, "action">) {
  const ref = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Runs after every render: fills any field whose stored value is new (e.g. after a save re-renders the page).
  // No dependency list on purpose; it only sets state when something actually changed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    let live = true;
    const pending = [...form.querySelectorAll<Field>("[data-sealed-default]")].filter(
      (el) => el.dataset.sealedApplied !== el.dataset.sealedDefault,
    );
    if (pending.length === 0) {
      if (!ready) setReady(true);
      return;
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
        setReady(true);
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
    await action(fd);
  }

  return (
    <form ref={ref} action={run} {...props}>
      <fieldset disabled={!ready} className="contents">
        {children}
      </fieldset>
      {failed && <p className="text-pink-deep mt-2">Some of this couldn&apos;t be opened. Please reload the page.</p>}
    </form>
  );
}
