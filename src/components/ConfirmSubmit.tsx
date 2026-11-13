"use client";

import type { ComponentProps } from "react";
import { useFormStatus } from "react-dom";

/** Submit button that asks before submitting (used for soft deletes). */
export function ConfirmSubmit({
  message,
  className,
  children,
  disabled,
  ...props
}: { message: string } & ComponentProps<"button">) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending}
      className={
        className ??
        "font-pixel text-sm text-ink-soft hover:text-ink underline underline-offset-4 cursor-pointer disabled:cursor-wait disabled:opacity-60"
      }
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
