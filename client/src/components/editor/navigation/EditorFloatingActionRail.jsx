import { Eye, EyeOff, Save, Download, ArrowUp, Loader2, Check } from "lucide-react";

export default function EditorFloatingActionRail({
  showPreview,
  togglePreview,
  guardedHandleSave,
  saving,
  autoSaving,
  hasUnsavedChanges,
  handleDownloadPDF,
  isSubscriptionExpired,
  showScrollTop,
}) {
  return (
    <div className="hidden lg:block fixed right-5 top-1/2 -translate-y-1/2 z-50 no-print">
      <div className="bg-white dark:bg-zinc-900 border border-stone-200 dark:border-zinc-700 rounded-2xl shadow-lg p-1.5 flex flex-col gap-0.5">
        {/* Preview Toggle */}
        <button
          onClick={togglePreview}
          className={`group relative w-9 h-9 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
            showPreview
              ? "bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-400"
              : "text-stone-500 dark:text-gray-400 hover:bg-stone-100 dark:hover:bg-zinc-800"
          }`}
          title={showPreview ? "Hide preview" : "Show preview"}
        >
          {showPreview ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-stone-900 dark:bg-white text-white dark:text-gray-900 text-xs font-medium rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            {showPreview ? "Hide preview" : "Show preview"}
          </span>
        </button>

        <div className="h-px bg-stone-200 dark:bg-zinc-700 mx-1.5 my-0.5" />

        {/* Save */}
        <button
          onClick={guardedHandleSave}
          disabled={saving || autoSaving}
          className={`group relative w-9 h-9 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
            saving || autoSaving
              ? "text-stone-300 dark:text-gray-600 cursor-not-allowed"
              : hasUnsavedChanges
                ? "text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-900/20"
                : "text-stone-500 dark:text-gray-400 hover:bg-stone-100 dark:hover:bg-zinc-800"
          }`}
        >
          {hasUnsavedChanges && !saving && !autoSaving && (
            <span className="absolute top-1 right-1 w-2 h-2 bg-brand-500 rounded-full" />
          )}
          {saving || autoSaving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : hasUnsavedChanges ? (
            <Save className="w-4 h-4" />
          ) : (
            <Check className="w-4 h-4 text-emerald-500" />
          )}
          <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-stone-900 dark:bg-white text-white dark:text-gray-900 text-xs font-medium rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            {saving || autoSaving
              ? "Saving…"
              : hasUnsavedChanges
                ? "Save changes"
                : "All changes saved"}
          </span>
        </button>

        {/* Export PDF */}
        <button
          onClick={handleDownloadPDF}
          disabled={Boolean(typeof isSubscriptionExpired === "function" ? isSubscriptionExpired() : isSubscriptionExpired)}
          className={`group relative w-9 h-9 flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
            isSubscriptionExpired
              ? "text-stone-300 dark:text-gray-600 cursor-not-allowed"
              : "text-stone-500 dark:text-gray-400 hover:bg-green-50 dark:hover:bg-green-900/20 hover:text-green-600 dark:text-green-400"
          }`}
        >
          <Download className="w-4 h-4" />
          <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-stone-900 dark:bg-white text-white dark:text-gray-900 text-xs font-medium rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            {isSubscriptionExpired ? "Subscription required" : "Export as PDF"}
          </span>
        </button>

        {/* Scroll to Top */}
        {showScrollTop && (
          <>
            <div className="h-px bg-stone-200 dark:bg-zinc-700 mx-1.5 my-0.5" />
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="group relative w-9 h-9 flex items-center justify-center rounded-xl text-stone-500 dark:text-gray-400 hover:bg-stone-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              title="Back to top"
            >
              <ArrowUp className="w-4 h-4" />
              <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-stone-900 dark:bg-white text-white dark:text-gray-900 text-xs font-medium rounded-lg shadow-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                Back to top
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
