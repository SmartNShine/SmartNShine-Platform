import { Link } from "react-router-dom";
import {
  ArrowLeft,
  RotateCcw,
  LayoutTemplate,
  Save,
  Download,
  Eye,
  EyeOff,
  RefreshCw,
} from "lucide-react";
import { DarkModeToggle } from "@/components/common";
import Logo from "@/components/common/Logo";

export default function EditorHeader({
  onGoBack,
  hasUnsavedChanges,
  saving,
  autoSaving,
  onResetOrder,
  onShowTemplateSelector,
  onSave,
  onExport,
  isExportLocked,
  showPreview,
  onTogglePreview,
}) {
  return (
    <header className="sticky top-0 z-40 w-full max-w-full shrink-0 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xl border-b border-stone-200/80 dark:border-white/[0.08] px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 transition-all no-print">
      {/* Left branding & back */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-3 shrink-0">
        <button
          onClick={onGoBack}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs sm:text-sm font-semibold transition-all shadow-2xs active:scale-95 cursor-pointer"
          aria-label="Go back"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back</span>
        </button>

        <div className="h-4 sm:h-5 w-[1px] bg-stone-200 dark:bg-white/10 hidden xs:block" />

        <Link to="/dashboard" className="flex items-center gap-2 group">
          <Logo
            className="h-7 w-7 object-contain group-hover:scale-105 transition-transform duration-200 shrink-0"
            alt="SmartNShine Logo"
          />
          <span className="font-extrabold text-sm sm:text-base tracking-tight text-zinc-950 dark:text-white hidden md:inline">
            SmartNShine
          </span>
          <span className="text-stone-300 dark:text-zinc-700 text-xs hidden md:inline">/</span>
          <span className="text-[11px] sm:text-xs font-semibold text-stone-700 dark:text-zinc-200 bg-stone-100 dark:bg-white/[0.06] border border-stone-200 dark:border-white/10 px-2 sm:px-2.5 py-0.5 rounded-lg whitespace-nowrap">
            Resume Studio
          </span>
        </Link>

        {/* Unsaved / Auto-saving badge (Desktop only) */}
        {hasUnsavedChanges && !saving && !autoSaving && (
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10">
            ● Unsaved Changes
          </span>
        )}
        {(saving || autoSaving) && (
          <span className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:bg-white/[0.06] dark:border-white/10">
            <RefreshCw className="w-3 h-3 animate-spin" />
            <span>Saving...</span>
          </span>
        )}
      </div>

      {/* Right controls toolbar */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
        <DarkModeToggle />

        {/* Reset Order Button (Desktop only) */}
        <button
          onClick={onResetOrder}
          className="hidden 2xl:inline-flex items-center gap-1.5 px-2.5 py-2 border border-stone-200 dark:border-white/10 rounded-xl bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-300 text-xs font-semibold hover:border-brand-500 hover:text-brand-700 transition-all cursor-pointer"
          title="Reset section order to default"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Order</span>
        </button>

        {/* Template Selector Button */}
        <button
          onClick={onShowTemplateSelector}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 border border-stone-200 dark:border-white/10 rounded-xl bg-white dark:bg-zinc-900 text-stone-800 dark:text-zinc-200 text-xs font-bold hover:bg-brand-50 dark:hover:bg-zinc-800 transition-all cursor-pointer shadow-2xs"
          title="Change template design"
          aria-label="Change resume template"
        >
          <LayoutTemplate className="w-3.5 h-3.5 text-brand-600" />
          <span className="hidden sm:inline">Templates</span>
        </button>

        {/* Live Preview Toggle (Desktop only — mobile has MobileActionBar) */}
        <button
          onClick={onTogglePreview}
          className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-2xs ${
            showPreview
              ? "border-stone-200 bg-stone-100 text-stone-700 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10"
              : "border-stone-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-300"
          }`}
          title={showPreview ? "Hide Live Preview" : "Show Live Preview"}
        >
          {showPreview ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>{showPreview ? "Hide preview" : "Show preview"}</span>
        </button>

        {/* Save Button */}
        <button
          onClick={onSave}
          disabled={saving || autoSaving}
          className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-stone-900 bg-stone-900 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 focus:outline-none focus:ring-2 focus:ring-stone-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white dark:bg-white dark:text-black dark:hover:bg-gray-100 dark:focus:ring-offset-zinc-950 sm:text-sm"
        >
          {saving || autoSaving ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">{saving ? "Saving..." : "Save"}</span>
        </button>

        {/* Export PDF Button (Desktop only — mobile has MobileActionBar) */}
        <button
          onClick={onExport}
          disabled={isExportLocked}
          className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-action bg-action px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-action-fg shadow-sm transition-colors hover:bg-action-hover focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:focus:ring-offset-zinc-950 sm:text-sm"
          title="Download PDF resume"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export PDF</span>
        </button>
      </div>
    </header>
  );
}
