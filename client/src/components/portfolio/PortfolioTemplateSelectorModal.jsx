import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Search,
  Sparkles,
  X,
  Eye,
  Crown,
  LayoutTemplate,
  Sun,
  Moon,
  Compass,
} from "lucide-react";
import { useBodyScrollLock } from "@/hooks";
import { portfolioThemeList } from "./themes/themeRegistry";
import PortfolioTemplateThumbnail from "./PortfolioTemplateThumbnail";

export default function PortfolioTemplateSelectorModal({
  isOpen,
  onClose,
  selectedThemeId,
  onApplyTheme,
  form,
  resume,
  projects,
  userTier = "free",
}) {
  useBodyScrollLock(isOpen);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [modeFilter, setModeFilter] = useState("signature"); // "signature", "light", "dark"
  const [cardModes, setCardModes] = useState({});
  const [draftSelection, setDraftSelection] = useState(selectedThemeId || "smartnshine");

  useEffect(() => {
    if (!isOpen) return;
    setDraftSelection(selectedThemeId || "smartnshine");
    setSearchQuery("");
    setCategoryFilter("All");
    setModeFilter("signature");
    setCardModes({});
  }, [isOpen, selectedThemeId]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const categories = useMemo(() => {
    const cats = new Set(portfolioThemeList.map((t) => t.category).filter(Boolean));
    return ["All", "☀️ Light Edition", "🌙 Dark Edition", ...Array.from(cats)];
  }, []);

  const isThemeAllowed = (theme) => {
    return userTier === "admin" || theme.allowedTiers?.includes(userTier);
  };

  const getCardIsDark = (theme) => {
    if (cardModes[theme.id] !== undefined) {
      return cardModes[theme.id];
    }
    if (modeFilter === "light") return false;
    if (modeFilter === "dark") return true;
    return theme.defaultMode === "dark";
  };

  const toggleCardMode = (themeId, currentDark) => {
    setCardModes((prev) => ({
      ...prev,
      [themeId]: !currentDark,
    }));
  };

  const filteredThemes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return portfolioThemeList.filter((theme) => {
      let matchCat = true;
      if (categoryFilter === "☀️ Light Edition") {
        matchCat = theme.defaultMode === "light";
      } else if (categoryFilter === "🌙 Dark Edition") {
        matchCat = theme.defaultMode === "dark";
      } else if (categoryFilter !== "All") {
        matchCat = theme.category === categoryFilter;
      }

      const matchSearch =
        !q ||
        theme.name?.toLowerCase().includes(q) ||
        theme.category?.toLowerCase().includes(q) ||
        theme.description?.toLowerCase().includes(q) ||
        theme.tags?.some((tag) => tag.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [searchQuery, categoryFilter]);

  const selectedThemeObj = useMemo(() => {
    return portfolioThemeList.find((t) => t.id === draftSelection) || portfolioThemeList[0];
  }, [draftSelection]);

  const handleApply = () => {
    if (draftSelection) {
      onApplyTheme(draftSelection);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-[100] flex items-center justify-center p-0 sm:p-4 md:p-6 no-print animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-950 rounded-none sm:rounded-2xl w-full max-w-7xl h-full sm:h-[95vh] max-h-none sm:max-h-[920px] overflow-hidden border-0 sm:border border-stone-200/90 dark:border-white/[0.08] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="bg-white dark:bg-zinc-950 p-3.5 sm:p-6 border-b border-stone-200 dark:border-zinc-800 shrink-0">
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 xs:gap-2.5 min-w-0">
                <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-stone-100 dark:bg-white/[0.06] flex items-center justify-center text-stone-700 dark:text-zinc-200 shrink-0">
                  <LayoutTemplate className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base xs:text-lg sm:text-2xl font-black tracking-tight text-stone-950 dark:text-white truncate">
                    Choose Portfolio Template
                  </h2>
                  <p className="text-[11px] sm:text-sm text-stone-500 dark:text-zinc-400 mt-0.5 line-clamp-1 sm:line-clamp-none">
                    Preview both Light and Dark mode portfolios live with your actual content. Zero data loss.
                  </p>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-stone-400 hover:text-stone-700 dark:hover:text-zinc-200 hover:bg-stone-100 dark:hover:bg-zinc-900 p-1.5 sm:p-2 rounded-xl transition-colors cursor-pointer shrink-0"
              title="Close modal"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6" />
            </button>
          </div>

          {/* Search, Global Mode Switcher, and Category Filters */}
          <div className="mt-3 sm:mt-5 space-y-2.5 sm:space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3">
              <div className="relative flex-1 max-w-none sm:max-w-md">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search themes by name, role, style..."
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-stone-200 dark:border-zinc-800 bg-stone-100 dark:bg-zinc-900/80 text-xs sm:text-sm text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:bg-white dark:focus:bg-zinc-900"
                />
              </div>

              {/* Global Preview Mode Segmented Control */}
              <div className="flex items-center gap-1.5 p-1 bg-stone-100 dark:bg-zinc-900 rounded-xl border border-stone-200/80 dark:border-white/5 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setModeFilter("signature");
                    setCardModes({});
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modeFilter === "signature"
                      ? "bg-white dark:bg-zinc-800 text-stone-950 dark:text-white shadow-xs"
                      : "text-stone-600 dark:text-zinc-400 hover:text-stone-950 dark:hover:text-white"
                  }`}
                  title="Show each theme's signature light or dark design"
                >
                  <Compass className="w-3.5 h-3.5 text-brand-600" />
                  <span className="hidden xs:inline">Signature</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModeFilter("light");
                    setCardModes({});
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modeFilter === "light"
                      ? "bg-white dark:bg-zinc-800 text-brand-600 dark:text-brand-400 shadow-xs"
                      : "text-stone-600 dark:text-zinc-400 hover:text-stone-950 dark:hover:text-white"
                  }`}
                  title="Force all themes to Light Mode"
                >
                  <Sun className="w-3.5 h-3.5 text-brand-500" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModeFilter("dark");
                    setCardModes({});
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    modeFilter === "dark"
                      ? "bg-white dark:bg-zinc-800 text-brand-700 dark:text-brand-400 shadow-xs"
                      : "text-stone-600 dark:text-zinc-400 hover:text-stone-950 dark:hover:text-white"
                  }`}
                  title="Force all themes to Dark Mode"
                >
                  <Moon className="w-3.5 h-3.5 text-brand-500" />
                  <span>Dark</span>
                </button>
              </div>

              <div className="hidden lg:flex items-center gap-2 shrink-0">
                <span className="text-xs text-stone-500 dark:text-zinc-400">
                  Current:
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-stone-100 dark:bg-white/[0.06] border border-stone-200 dark:border-white/10 text-[11px] sm:text-xs font-bold text-stone-700 dark:text-zinc-200">
                  <Check className="w-3.5 h-3.5" />
                  {portfolioThemeList.find((t) => t.id === selectedThemeId)?.name || "SmartNShine Editorial"}
                </span>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 sm:px-3.5 py-1 sm:py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
                    categoryFilter === cat
                      ? "bg-stone-950 dark:bg-white text-white dark:text-gray-950 shadow-sm"
                      : "bg-stone-100 hover:bg-stone-200 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-stone-600 dark:text-zinc-400 border border-stone-200/60 dark:border-white/5"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Template Cards Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-6 bg-stone-100 dark:bg-zinc-950/50">
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <p className="text-xs font-bold uppercase tracking-wider text-stone-400 dark:text-zinc-500">
              {filteredThemes.length} {filteredThemes.length === 1 ? "Template Available" : "Templates Available"}
            </p>
            <span className="text-[11px] text-stone-500 dark:text-zinc-400 hidden xs:inline">
              Tip: Click the ☀️/🌙 toggle on any card to flip its preview
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {filteredThemes.map((theme) => {
              const isCurrent = selectedThemeId === theme.id;
              const isDraft = draftSelection === theme.id;
              const allowed = isThemeAllowed(theme);
              const cardIsDark = getCardIsDark(theme);

              return (
                <div
                  key={theme.id}
                  onClick={() => {
                    if (allowed) {
                      setDraftSelection(theme.id);
                    }
                  }}
                  className={`group relative rounded-2xl transition-all duration-200 overflow-hidden flex flex-col bg-white dark:bg-zinc-900 border-2 cursor-pointer shadow-sm hover:shadow-xl ${
                    isDraft
                      ? "border-brand-500 ring-2 ring-brand-500/20 shadow-brand-500/10"
                      : isCurrent
                        ? "border-brand-500/50 hover:border-brand-500 dark:border-brand-500/40"
                        : "border-stone-200/90 dark:border-zinc-800 hover:border-stone-400 dark:hover:border-zinc-600"
                  } ${!allowed ? "opacity-70 cursor-not-allowed" : ""}`}
                >
                  {/* Top Mockup Browser Tab Bar */}
                  <div className="h-8 bg-stone-100 dark:bg-zinc-950 border-b border-stone-200 dark:border-zinc-800/80 px-3 flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-400/80" />
                      <div className="w-2.5 h-2.5 rounded-full bg-stone-100 dark:bg-white/[0.06]" />
                      <div className="w-2.5 h-2.5 rounded-full bg-stone-100 dark:bg-white/[0.06]" />
                    </div>

                    {/* Mode Tag + Quick Switcher */}
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          cardIsDark
                            ? "bg-zinc-800 text-zinc-300 border border-zinc-700"
                            : "bg-stone-100 text-stone-700 border border-stone-200 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10"
                        }`}
                      >
                        {cardIsDark ? "🌙 Dark" : "☀️ Light"}
                      </span>

                      {/* Flip Mode Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCardMode(theme.id, cardIsDark);
                        }}
                        className="p-1 rounded-md bg-white dark:bg-zinc-800 hover:bg-stone-200 dark:hover:bg-zinc-700 text-stone-700 dark:text-zinc-200 border border-stone-200 dark:border-zinc-700 transition-colors cursor-pointer"
                        title={`Switch ${theme.name} to ${cardIsDark ? "Light Mode" : "Dark Mode"}`}
                      >
                        {cardIsDark ? (
                          <Sun className="w-3 h-3 text-brand-500" />
                        ) : (
                          <Moon className="w-3 h-3 text-brand-600" />
                        )}
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      {isCurrent && (
                        <span className="bg-action text-action-fg text-[10px] font-bold px-2 py-0.5 rounded-full">
                          Active
                        </span>
                      )}
                      {!allowed && (
                        <span className="inline-flex items-center gap-1 bg-stone-100 text-stone-700 dark:text-zinc-200 text-[10px] font-bold px-2 py-0.5 rounded-full border border-stone-200 dark:bg-white/[0.06] dark:border-white/10">
                          <Crown className="w-3 h-3" /> Pro
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Scaled Live Preview Thumbnail Viewport */}
                  <div className={`relative h-48 xs:h-52 sm:h-56 w-full overflow-hidden ${
                    cardIsDark ? "bg-stone-950" : "bg-stone-100"
                  }`}>
                    <PortfolioTemplateThumbnail
                      theme={theme}
                      form={form}
                      resume={resume}
                      projects={projects}
                      isDarkMode={cardIsDark}
                    />

                    {/* Hover Selection Overlay */}
                    <div
                      className={`absolute inset-0 bg-black/50 transition-opacity duration-200 flex items-center justify-center ${
                        isDraft ? "opacity-0" : "opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-stone-950 font-bold text-xs shadow-lg transform group-hover:scale-105 transition-transform">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Click to Select</span>
                      </span>
                    </div>

                    {/* Selected Checkmark Badge */}
                    {isDraft && (
                      <div className="absolute top-3 right-3 z-10 w-7 h-7 rounded-full bg-action text-action-fg flex items-center justify-center shadow-md animate-in zoom-in-50 duration-150">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </div>
                    )}
                  </div>

                  {/* Template Meta Info Footer */}
                  <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between bg-white dark:bg-zinc-900">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <h3 className="font-black text-sm sm:text-base text-stone-950 dark:text-white leading-tight">
                          {theme.name}
                        </h3>
                        {theme.badge && (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-stone-100 dark:bg-zinc-800 text-stone-700 dark:text-zinc-300 border border-stone-200 dark:border-white/5 shrink-0">
                            {theme.badge}
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-stone-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {theme.subtitle || theme.description}
                      </p>
                    </div>

                    {/* Tags & Accent Swatches */}
                    <div className="mt-3.5 pt-3 border-t border-stone-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1">
                        {(theme.tags || [theme.category]).slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="text-[10px] font-semibold text-stone-600 dark:text-zinc-400 bg-stone-100 dark:bg-zinc-800/80 px-2 py-0.5 rounded-md"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>

                      {/* Accent color palette preview */}
                      <div className="flex items-center -space-x-1 shrink-0">
                        {(theme.accentPresets || []).slice(0, 4).map((hex) => (
                          <span
                            key={hex}
                            className="w-3.5 h-3.5 rounded-full border-2 border-white dark:border-zinc-900"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Bottom Action Footer */}
        <div className="p-3.5 sm:p-5 bg-white dark:bg-zinc-950 border-t border-stone-200 dark:border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] sm:text-xs text-stone-500 dark:text-zinc-400 text-center sm:text-left flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-600 shrink-0 hidden xs:inline-block" />
            <span>
              Applying a template updates your live preview immediately with zero data loss.
            </span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-stone-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-stone-700 dark:text-zinc-300 hover:bg-stone-100 dark:hover:bg-zinc-800 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={!draftSelection}
              className="flex-1 sm:flex-none px-5 sm:px-6 py-2.5 rounded-xl bg-action hover:bg-action-hover text-action-fg text-xs font-bold shadow-md transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              Apply "{selectedThemeObj?.name || "Template"}"
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
