"use client";
import { useFormStatus } from "react-dom";
import type { ButtonHTMLAttributes } from "react";

/** A form's submit button that answers at once: while the server action runs it is disabled and says `pending`. */
export function PendingButton({ pending: pendingLabel, children, disabled, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { pending: string }) {
  const { pending } = useFormStatus();
  return <button {...props} disabled={disabled || pending} aria-busy={pending}>{pending ? pendingLabel : children}</button>;
}
