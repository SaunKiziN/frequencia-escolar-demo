"use client";

import { X } from "lucide-react";
import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  focusVisibleRing,
  interactiveTransition,
  subtlePressed,
} from "@/lib/interaction-styles";
import { cn } from "@/lib/utils";

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  variant?: "modal" | "drawer";
  panelClassName?: string;
  overlayClassName?: string;
  keepMounted?: boolean;
  closeLabel?: string;
}

function getFocusableElements(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(focusableSelector)).filter(
    (element) => element.tabIndex >= 0 && !element.matches(":disabled") &&
      !element.closest('[aria-hidden="true"], [inert]') && element.getClientRects().length > 0 &&
      getComputedStyle(element).visibility === "visible",
  );
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  variant = "modal",
  panelClassName,
  overlayClassName,
  keepMounted = false,
  closeLabel = "Fechar",
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onOpenChangeRef = useRef(onOpenChange);

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    const focusTimer = window.setTimeout(() => {
      if (!panel) {
        return;
      }

      const focusable = getFocusableElements(panel);
      const preferredTarget = focusable.find((element) => element.hasAttribute("data-autofocus"));
      (preferredTarget ?? focusable[0] ?? panel).focus({ preventScroll: variant === "drawer" });
    }, 0);

    function handleEscape(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        onOpenChangeRef.current(false);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = previousOverflow;
      const previous = previousFocusRef.current;
      if (previous?.isConnected && !previous.matches(":disabled") && previous.getClientRects().length > 0) {
        previous.focus({ preventScroll: true });
      } else if (document.activeElement === document.body) {
        document.getElementById("conteudo-principal")?.focus({ preventScroll: true });
      }
    };
  }, [open, variant]);

  function handlePanelKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) {
      return;
    }

    const focusableElements = getFocusableElements(panelRef.current);

    if (focusableElements.length === 0) {
      event.preventDefault();
      return;
    }

    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    if (!focusableElements.includes(document.activeElement as HTMLElement)) {
      event.preventDefault();
      (event.shiftKey ? lastElement : firstElement).focus();
      return;
    }

    if (event.shiftKey && document.activeElement === firstElement) {
      event.preventDefault();
      lastElement.focus();
    }

    if (!event.shiftKey && document.activeElement === lastElement) {
      event.preventDefault();
      firstElement.focus();
    }
  }

  if ((!open && variant !== "drawer" && !keepMounted) || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-50 flex bg-zinc-950/45",
        variant === "drawer" ? "items-stretch justify-start" : "items-center justify-center p-4",
        overlayClassName,
      )}
      data-open={open}
      inert={!open}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onOpenChange(false);
        }
      }}
    >
      <div
        ref={panelRef}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
        className={cn(
          "flex max-h-[calc(100vh-2rem)] w-full flex-col bg-white shadow-xl outline-none",
          variant === "drawer"
            ? "h-full max-h-none max-w-[min(20rem,calc(100%-1rem))] rounded-r-lg"
            : "max-w-lg rounded-lg border border-zinc-200",
          panelClassName,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 p-5">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h2 id={titleId} className="text-xl font-bold text-zinc-950">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-2 text-sm leading-6 text-zinc-700">
                {description}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className={cn(
              "inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-300 text-zinc-700 hover:border-zinc-400 hover:bg-zinc-100 hover:text-zinc-950 active:bg-zinc-200",
              interactiveTransition,
              subtlePressed,
              focusVisibleRing,
            )}
            aria-label={closeLabel}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>

        {footer ? (
          <div className="flex flex-col-reverse gap-2 border-t border-zinc-200 p-5 sm:flex-row sm:justify-end">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
