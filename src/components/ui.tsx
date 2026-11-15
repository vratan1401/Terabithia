// Terabithia pixel UI kit. Server-component safe (no client hooks here).
// Use these everywhere so the whole world looks consistent.
// All UI text is the pixel font (set on <body>); only real writing surfaces
// (TextArea, PaperArea, long excerpts) use `font-read`.

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

export type Tone = "paper" | "pink" | "mint" | "sky" | "butter" | "lavender" | "peach";

/** Flat fill + a text colour that stays readable on it. */
export const toneCls: Record<Tone, string> = {
  paper: "bg-paper text-ink",
  pink: "bg-pink on-dark",
  mint: "bg-mint text-ink",
  sky: "bg-sky text-ink",
  butter: "bg-butter text-ink",
  lavender: "bg-lavender text-ink",
  peach: "bg-peach text-ink",
};

/**
 * A framed pixel panel. Coloured tones get a solid title band; the body is
 * always paper so long text stays easy to read.
 */
export function Panel({
  children,
  tone = "paper",
  className,
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
  title?: ReactNode;
}) {
  const band = tone !== "paper";
  return (
    <section className={cx("pixel-border bg-paper", className)}>
      {band &&
        (title ? (
          <h2 className={cx("font-pixel text-xl px-5 py-2 border-b-4 border-ink", toneCls[tone])}>{title}</h2>
        ) : (
          <div aria-hidden className={cx("h-3 border-b-4 border-ink", toneCls[tone])} />
        ))}
      <div className="p-5">
        {!band && title && <h2 className="font-pixel text-xl mb-4">{title}</h2>}
        {children}
      </div>
    </section>
  );
}

/** Handheld-RPG style dialog box with optional speaker name and blinking ▼. */
export function DialogBox({
  speaker,
  children,
  className,
  showArrow = true,
}: {
  speaker?: string;
  children: ReactNode;
  className?: string;
  showArrow?: boolean;
}) {
  return (
    <div className={cx("pixel-border bg-paper px-5 pt-5 pb-4 relative", className)}>
      {speaker && (
        <div className="pixel-border-thin bg-butter font-pixel text-base px-2 py-0.5 absolute -top-4 left-4">
          {speaker}
        </div>
      )}
      <div className="font-pixel text-lg leading-relaxed">{children}</div>
      {showArrow && (
        <span aria-hidden className="blink font-pixel absolute right-3 bottom-1 text-pink">
          ▼
        </span>
      )}
    </div>
  );
}

export type ButtonTone = "pink" | "mint" | "sky" | "butter" | "lavender" | "paper";
const btnTone: Record<ButtonTone, string> = {
  pink: "bg-pink on-dark hover:bg-pink-deep",
  mint: "bg-mint text-ink hover:brightness-110",
  sky: "bg-sky text-ink hover:brightness-110",
  butter: "bg-butter text-ink hover:brightness-105",
  lavender: "bg-lavender text-ink hover:brightness-110",
  paper: "bg-paper text-ink hover:bg-cream",
};
const btnBase =
  "pixel-border-thin font-pixel inline-flex items-center justify-center gap-2 px-4 py-2 text-base " +
  "active:translate-y-0.5 transition-[filter,transform,background-color] cursor-pointer " +
  "disabled:opacity-60 disabled:cursor-wait disabled:active:translate-y-0";

/** Class string for a pixel button; handy for plain <a> download links. */
export function buttonClass(tone: ButtonTone = "pink", className?: string) {
  return cx(btnBase, btnTone[tone], className);
}

/** Pixel button. Pass `href` to render a link. */
export function PixelButton({
  tone = "pink",
  className,
  href,
  ...props
}: { tone?: ButtonTone; href?: string } & ComponentProps<"button">) {
  const cls = buttonClass(tone, className);
  if (href) {
    return (
      <Link href={href} className={cls}>
        {props.children}
      </Link>
    );
  }
  return <button className={cls} {...props} />;
}

/** Label + control wrapper. */
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block space-y-1.5">
      <span className="font-pixel text-base">{label}</span>
      {children}
      {hint && <span className="block font-pixel text-sm text-ink-soft">{hint}</span>}
    </label>
  );
}

const inputCls =
  "pixel-border-thin bg-paper w-full px-3 py-2 text-base placeholder:text-ink-soft/70 focus:bg-paper-hi outline-none";

export function TextInput(props: ComponentProps<"input">) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Select(props: ComponentProps<"select">) {
  return <select {...props} className={cx(inputCls, "cursor-pointer", props.className)} />;
}

/** Plain textarea for short notes. Readable font: this is the user's writing. */
export function TextArea(props: ComponentProps<"textarea">) {
  return <textarea rows={4} {...props} className={cx(inputCls, "font-read resize-y", props.className)} />;
}

/** Lined-paper textarea for real writing (letters, journal). */
export function PaperArea(props: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={14}
      {...props}
      className={cx(
        "paper-lines pixel-border-thin font-read w-full px-4 text-[17px] outline-none resize-y",
        props.className,
      )}
    />
  );
}

/** Small pill/tag. */
export function Tag({ children, tone = "lavender" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span className={cx("pixel-border-thin font-pixel text-sm px-2 py-0.5 inline-block", toneCls[tone])}>
      {children}
    </span>
  );
}

/** Page title row with emoji and optional actions on the right. */
export function PageHeader({
  emoji,
  title,
  subtitle,
  actions,
}: {
  emoji: ReactNode;
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 mb-8">
      <div>
        <h1 className="font-pixel text-3xl">
          <span aria-hidden className="mr-2">
            {emoji}
          </span>
          {title}
        </h1>
        {subtitle && <p className="font-pixel text-ink-soft mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

/** Friendly empty state. */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <DialogBox speaker="Pip" showArrow={false}>
      {children}
    </DialogBox>
  );
}
