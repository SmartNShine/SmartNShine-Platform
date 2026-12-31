import { Check, Circle, AlertCircle } from "lucide-react";
import { getPublishChecklist, isPublishReady } from "./editorSteps";

export default function PublishChecklist({ form }) {
  const items = getPublishChecklist(form);
  const ready = isPublishReady(form);

  return (
    <div
      className={`rounded-2xl border p-4 space-y-3 ${
        ready
          ? "border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30"
          : "border-stone-200 bg-stone-100 dark:bg-white/[0.06] dark:border-white/10"
      }`}
    >
      <div className="flex items-center gap-2">
        {ready ? (
          <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <AlertCircle className="w-4 h-4 text-brand-600 dark:text-brand-400" />
        )}
        <h3 className="text-xs sm:text-sm font-bold text-stone-900 dark:text-white">
          {ready ? "Ready to publish" : "Complete before publishing"}
        </h3>
      </div>
      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.id}
            className="flex items-start gap-2 text-xs sm:text-sm text-stone-700 dark:text-zinc-300"
          >
            {item.ok ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
            ) : (
              <Circle className="w-3.5 h-3.5 text-brand-500 mt-0.5 shrink-0" />
            )}
            <span className={item.ok ? "opacity-70 line-through" : ""}>
              {item.label}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-stone-500 dark:text-zinc-400">
        Publishing saves your latest edits first, then goes live at your public
        URL.
      </p>
    </div>
  );
}
