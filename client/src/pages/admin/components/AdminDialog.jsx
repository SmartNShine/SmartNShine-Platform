import {useEffect, useId, useRef} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";
import useBodyScrollLock from "@/hooks/useBodyScrollLock";

const SIZES = {sm: "max-w-md", lg: "max-w-2xl"};
const FOCUSABLE = "button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), a[href]";
const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";

/**
 * A form dialog for the admin console. It renders into <body>, so the sticky page
 * header cannot cover it. The title and actions stay visible while the form scrolls.
 */
export default function AdminDialog({
  title, subtitle, size = "lg", submitLabel, busyLabel = "Saving…", busy = false, onClose, onSubmit, children,
}) {
  const titleId = useId();
  const formRef = useRef(null);
  const latest = useRef({busy, onClose});
  useBodyScrollLock(true);
  useEffect(() => {
    latest.current = {busy, onClose};
  });

  useEffect(() => {
    const previous = document.activeElement;
    formRef.current?.focus();

    const onKey = (event) => {
      if (event.key === "Escape" && !latest.current.busy) latest.current.onClose();
      if (event.key !== "Tab") return;
      const items = [...formRef.current.querySelectorAll(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === formRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
      <form ref={formRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={onSubmit}
        className={`flex max-h-[92dvh] w-full ${SIZES[size]} flex-col overflow-hidden rounded-t-2xl bg-white text-gray-900 shadow-xl outline-none dark:bg-zinc-950 dark:text-white sm:max-h-[88dvh] sm:rounded-2xl dark:sm:ring-1 dark:sm:ring-zinc-800`}>
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-gray-200 px-5 py-4 dark:border-zinc-800 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-semibold leading-snug [overflow-wrap:anywhere]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-gray-500 [overflow-wrap:anywhere] dark:text-zinc-400">{subtitle}</p>}
          </div>
          <button type="button" aria-label="Close" disabled={busy} onClick={onClose}
            className={`-mr-2 -mt-0.5 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white ${focusRing}`}>
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">{children}</div>
        <footer className="flex shrink-0 justify-end gap-2 border-t border-gray-200 px-5 py-4 dark:border-zinc-800 sm:px-6">
          <button type="button" disabled={busy} onClick={onClose}
            className={`h-10 rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-900 ${focusRing}`}>
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className={`h-10 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 ${focusRing}`}>
            {busy ? busyLabel : submitLabel}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
