"use client";

import { useEffect, useState, type ComponentProps, type ElementType } from "react";
import { openValue, peekOpened } from "@/lib/vault/store";

const UNREADABLE = "🔒 (this page couldn't be opened)";

/** The readable text for a stored value: undefined while opening, null when there's none. */
export function useOpened(value: string | null | undefined): string | null | undefined {
  const v = value ?? null;
  const [opened, setOpened] = useState<{ from: string | null; text: string | null | undefined }>(() => ({
    from: v,
    text: peekOpened(v),
  }));
  const current = opened.from === v ? opened.text : peekOpened(v);

  useEffect(() => {
    if (current !== undefined) return;
    let live = true;
    openValue(v).then(
      (text) => live && setOpened({ from: v, text }),
      () => live && setOpened({ from: v, text: UNREADABLE }),
    );
    return () => {
      live = false;
    };
  }, [v, current]);

  return current;
}

/**
 * Shows an encrypted value as readable text, right here in the browser.
 * Server components pass the stored (ciphertext) value straight through.
 */
export function Sealed<T extends ElementType = "span">({
  value,
  fallback = "",
  as,
  ...props
}: { value: string | null | undefined; fallback?: string; as?: T } & Omit<ComponentProps<T>, "children">) {
  const Tag = (as ?? "span") as ElementType;
  const text = useOpened(value);
  if (text === undefined) return <Tag {...props} aria-busy="true">{"…"}</Tag>;
  return <Tag {...props}>{text || fallback}</Tag>;
}

/** Encrypted tags, opened. */
export function useOpenedList(values: string[]): string[] | undefined {
  const key = values.join("|");
  const [opened, setOpened] = useState<{ from: string; list: string[] | undefined }>(() => {
    const peeked = values.map((v) => peekOpened(v));
    return { from: key, list: peeked.every((p) => typeof p === "string") ? (peeked as string[]) : undefined };
  });
  const current = opened.from === key ? opened.list : undefined;

  useEffect(() => {
    if (current !== undefined) return;
    let live = true;
    Promise.all(values.map((v) => openValue(v).catch(() => "🔒"))).then(
      (list) => live && setOpened({ from: key, list: list.map((t) => t ?? "") }),
    );
    return () => {
      live = false;
    };
    // `key` stands for `values`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, current]);

  return current;
}
