import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import {
  focusVisibleRing,
  interactiveTransition,
  subtlePressed,
} from "@/lib/interaction-styles";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  children: ReactNode;
}

const variants: Record<ButtonVariant, string> = {
  primary:
    "border-blue-600 bg-blue-600 text-white enabled:hover:border-blue-700 enabled:hover:bg-blue-700 enabled:active:bg-blue-800",
  secondary:
    "border-slate-300 bg-white text-slate-900 enabled:hover:border-blue-300 enabled:hover:bg-blue-50 enabled:active:bg-blue-100",
  ghost:
    "border-transparent bg-transparent text-zinc-700 enabled:hover:bg-zinc-100 enabled:hover:text-zinc-950 enabled:active:bg-zinc-200",
  danger:
    "border-red-700 bg-red-700 text-white enabled:hover:border-red-800 enabled:hover:bg-red-800 enabled:active:bg-red-900",
};

export function Button({
  className,
  variant = "primary",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none",
        interactiveTransition,
        subtlePressed,
        focusVisibleRing,
        variants[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
