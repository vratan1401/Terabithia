// Reading and writing a form's fields as plain values (for drafts). Pure DOM helpers, no React.

import type { DraftFields } from "@/lib/vault/drafts";

export type Field = HTMLInputElement | HTMLTextAreaElement;
type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const SKIP = new Set(["hidden", "submit", "button", "reset", "file", "password", "image"]);

/** The fields a person can change, keyed "name#n" (n counts repeats of a name, e.g. radios). */
export function controls(form: HTMLFormElement): [string, Control][] {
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

export function snapshot(form: HTMLFormElement): DraftFields {
  const out: DraftFields = {};
  for (const [k, el] of controls(form)) out[k] = isCheck(el) ? el.checked : el.value;
  return out;
}

export function apply(form: HTMLFormElement, fields: DraftFields) {
  for (const [k, el] of controls(form)) {
    if (!(k in fields)) continue;
    if (isCheck(el)) el.checked = fields[k] === true;
    else el.value = String(fields[k]);
  }
}

export function same(a: DraftFields, b: DraftFields) {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

/** Identifies the saved version the form was opened from (to notice it changed elsewhere since a draft). */
export function versionOf(form: HTMLFormElement) {
  let h = 2166136261;
  for (const el of form.querySelectorAll<Field>("[data-sealed-default]")) {
    const s = el.dataset.sealedDefault!;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h = Math.imul(h ^ 124, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Next.js signals a redirect from a Server Action by throwing this. */
export const isRedirect = (e: unknown) =>
  typeof e === "object" && e !== null && String((e as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT");
