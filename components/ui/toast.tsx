"use client";

import {
  AlertCircle,
  CheckCircle2,
  Info,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { focusVisibleRing, interactiveTransition } from "@/lib/interaction-styles";
import { cn } from "@/lib/utils";

export type ToastVariant = "success" | "info" | "warning" | "error";

type ToastInput = {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
};

type ToastState = Required<Pick<ToastInput, "title" | "variant" | "duration">> &
  Pick<ToastInput, "description"> & {
    id: string;
    open: boolean;
  };

type ToastContextValue = {
  toast: (input: ToastInput) => string;
  dismiss: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const defaultDurations: Record<ToastVariant, number> = {
  success: 4500,
  info: 4500,
  warning: 6000,
  error: 7500,
};

const toastVariants: Record<
  ToastVariant,
  {
    icon: LucideIcon;
    iconClassName: string;
    accentClassName: string;
  }
> = {
  success: {
    icon: CheckCircle2,
    iconClassName: "text-emerald-300",
    accentClassName: "bg-emerald-400",
  },
  info: {
    icon: Info,
    iconClassName: "text-sky-300",
    accentClassName: "bg-sky-400",
  },
  warning: {
    icon: TriangleAlert,
    iconClassName: "text-amber-300",
    accentClassName: "bg-amber-400",
  },
  error: {
    icon: AlertCircle,
    iconClassName: "text-red-300",
    accentClassName: "bg-red-400",
  },
};

const maxVisibleToasts = 3;
const exitDuration = 170;

function isSameToast(left: ToastState, right: ToastInput) {
  return (
    left.title === right.title &&
    left.description === right.description &&
    left.variant === (right.variant ?? "info")
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: ToastState;
  onDismiss: (id: string) => void;
}) {
  const [entered, setEntered] = useState(false);
  const variant = toastVariants[toast.variant];
  const Icon = variant.icon;
  const state = toast.open && entered ? "open" : "closed";

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setEntered(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!toast.open) {
      return;
    }

    const timer = window.setTimeout(() => onDismiss(toast.id), toast.duration);
    return () => window.clearTimeout(timer);
  }, [onDismiss, toast.duration, toast.id, toast.open]);

  return (
    <li
      role={toast.variant === "error" ? "alert" : "status"}
      aria-live={toast.variant === "error" ? "assertive" : "polite"}
      aria-atomic="true"
      data-state={state}
      className={cn(
        "pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-white shadow-[0_16px_40px_rgba(15,23,42,0.24)]",
        "translate-y-0 opacity-100 transition-[opacity,transform] duration-200 ease-out data-[state=closed]:translate-y-3 data-[state=closed]:opacity-0 data-[state=closed]:duration-150",
        "motion-reduce:translate-y-0 motion-reduce:transition-none",
      )}
    >
      <span
        className={cn("absolute inset-y-0 left-0 w-1", variant.accentClassName)}
        aria-hidden="true"
      />
      <Icon
        className={cn("mt-0.5 h-5 w-5 shrink-0", variant.iconClassName)}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-5 text-white">{toast.title}</p>
        {toast.description ? (
          <p className="mt-0.5 text-sm leading-5 text-zinc-200">{toast.description}</p>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className={cn(
          "-mr-1 inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-300 hover:bg-white/10 hover:text-white",
          interactiveTransition,
          focusVisibleRing,
        )}
        aria-label={`Fechar aviso: ${toast.title}`}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </li>
  );
}

function ToastViewport({
  toasts,
  dismiss,
}: {
  toasts: ToastState[];
  dismiss: (id: string) => void;
}) {
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[60] flex justify-center px-4 sm:bottom-6">
      <ol className="flex w-full max-w-[460px] flex-col gap-2" aria-label="Notificações">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </ol>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const nextIdRef = useRef(0);

  const dismiss = useCallback((id: string) => {
    setToasts((currentToasts) =>
      currentToasts.map((toast) => (toast.id === id ? { ...toast, open: false } : toast)),
    );

    window.setTimeout(() => {
      setToasts((currentToasts) => currentToasts.filter((toast) => toast.id !== id));
    }, exitDuration);
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const variant = input.variant ?? "info";
    const nextToast: ToastState = {
      id: `toast-${Date.now()}-${nextIdRef.current}`,
      title: input.title,
      description: input.description,
      variant,
      duration: input.duration ?? defaultDurations[variant],
      open: true,
    };

    nextIdRef.current += 1;

    setToasts((currentToasts) => {
      const dedupedToasts = currentToasts.filter(
        (currentToast) => !isSameToast(currentToast, input),
      );

      return [...dedupedToasts, nextToast].slice(-maxVisibleToasts);
    });

    return nextToast.id;
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [dismiss, toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} dismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);

  if (!context) {
    throw new Error("useToast must be used within ToastProvider.");
  }

  return context;
}
