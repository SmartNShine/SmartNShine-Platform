import {useEffect, useMemo, useRef, useState} from "react";
import {Check, Sparkles} from "lucide-react";
import {useBodyScrollLock} from "@/hooks";
import {CORE_ENGINEERING_CATEGORY} from "@/data/coreEngineeringTemplates";
import {getCareerExample} from "@/data/entcResumeData";
import {getResumeExampleForLayout} from "@/data/resumeExampleLayouts";
import {getCareerDomain} from "@/utils/careerBranches";
import {getTemplatePreviewData, isResumeDataEmpty} from "./constants/demoResumeData";
import {TEMPLATE_COMPONENTS} from "./templateConfig";

const THUMBNAIL_BASE_WIDTH_PX = 793.7; // 210mm at 96dpi
const isSameTemplate = (id, otherId) =>
  id === otherId || Boolean(TEMPLATE_COMPONENTS[id] && TEMPLATE_COMPONENTS[id] === TEMPLATE_COMPONENTS[otherId]);

const TemplateThumbnail = ({TemplateComponent, resumeData}) => {
  const wrapperRef = useRef(null);
  const [scale, setScale] = useState(0.2);

  useEffect(() => {
    if (!wrapperRef.current) return;

    const updateScale = () => {
      if (!wrapperRef.current) return;
      const wrapperWidth = wrapperRef.current.clientWidth;
      if (!wrapperWidth) return;
      setScale(wrapperWidth / THUMBNAIL_BASE_WIDTH_PX);
    };

    updateScale();

    const observer = new ResizeObserver(updateScale);
    observer.observe(wrapperRef.current);

    return () => observer.disconnect();
  }, []);

  return (
    <div className="absolute inset-0 p-3">
      <div
        ref={wrapperRef}
        className="relative h-full w-full overflow-hidden rounded-md border border-stone-300 dark:border-zinc-700 bg-white shadow-[0_8px_18px_rgba(15,23,42,0.18)]"
      >
        <div
          className="pointer-events-none"
          style={{
            transform: `scale(${scale})`,
            transformOrigin: "top left",
            width: "210mm",
            height: "297mm",
          }}
        >
          <TemplateComponent resumeData={resumeData} />
        </div>
      </div>
    </div>
  );
};

const TemplateSelectorModal = ({
  isOpen,
  onClose,
  templates,
  resumeData,
  selectedTemplate,
  onApplyTemplate,
  lockedTemplateIds = [],
}) => {
  const isLocked = (id) => lockedTemplateIds.some((lockedId) => isSameTemplate(id, lockedId));
  useBodyScrollLock(isOpen);
  const [templateSearchQuery, setTemplateSearchQuery] = useState("");
  const [templateCategoryFilter, setTemplateCategoryFilter] = useState("All");
  const [templateDraftSelection, setTemplateDraftSelection] =
    useState(selectedTemplate);

  const isScratchMode = useMemo(() => isResumeDataEmpty(resumeData), [resumeData]);
  const previewResumeData = useMemo(
    () => getTemplatePreviewData(resumeData),
    [resumeData]
  );

  useEffect(() => {
    if (!isOpen) return;
    setTemplateDraftSelection(selectedTemplate);
    setTemplateSearchQuery("");
    setTemplateCategoryFilter("All");
  }, [isOpen, selectedTemplate]);

  const templateCategories = useMemo(() => {
    const categories = [...new Set(templates.map((template) => template.category))];
    return templates.some((template) => template.branches)
      ? ["All", CORE_ENGINEERING_CATEGORY, ...categories]
      : ["All", ...categories];
  }, [templates]);

  const filteredTemplateOptions = useMemo(() => {
    const query = templateSearchQuery.trim().toLowerCase();

    return templates.filter((template) => {
      const matchCategory =
        templateCategoryFilter === "All" ||
        (templateCategoryFilter === CORE_ENGINEERING_CATEGORY
          ? Boolean(template.branches)
          : template.category === templateCategoryFilter);
      const matchQuery =
        !query ||
        template.name.toLowerCase().includes(query) ||
        template.category.toLowerCase().includes(query) ||
        (template.branches && (
          CORE_ENGINEERING_CATEGORY.toLowerCase().includes(query) ||
          template.branches.some((branch) => branch.includes(query) || getCareerDomain(branch)?.name.toLowerCase().includes(query))
        ));

      return matchCategory && matchQuery;
    }).sort((a, b) =>
      Number(b.branches?.includes(resumeData?.branch) || false) -
      Number(a.branches?.includes(resumeData?.branch) || false) ||
      b.atsScore - a.atsScore
    );
  }, [templates, templateSearchQuery, templateCategoryFilter, resumeData?.branch]);

  const applyAndClose = () => {
    if (templateDraftSelection) {
      onApplyTemplate(templateDraftSelection);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/80 z-[100] flex items-center justify-center p-2 sm:p-4 no-print"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-zinc-950 rounded-none sm:rounded-xl w-full max-w-7xl h-[100dvh] sm:h-auto sm:max-h-[90vh] overflow-hidden border-0 sm:border border-stone-200 dark:border-zinc-800 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-white dark:bg-zinc-950 p-4 sm:p-6 border-b border-stone-200 dark:border-zinc-800 shrink-0">
          <div className="flex justify-between items-start gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-white">
                  Change Resume Template
                </h2>
                {isScratchMode && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 dark:bg-white/[0.06] text-stone-700 dark:text-zinc-200 border border-stone-200 dark:border-white/10">
                    <Sparkles className="w-3 h-3" /> Live Demo Preview
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-gray-400">
                {isScratchMode
                  ? "Showing realistic demo content so you can compare typography, layout and badges before editing."
                  : "Pick a style, compare quickly, and apply when ready."}
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-stone-600 dark:text-gray-400 hover:bg-stone-100 dark:hover:bg-zinc-900 p-2 rounded-lg transition-colors flex-shrink-0"
            >
              <svg
                className="w-6 h-6 sm:w-7 sm:h-7"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2">
              <input
                value={templateSearchQuery}
                onChange={(e) => setTemplateSearchQuery(e.target.value)}
                placeholder="Search templates"
                className="w-full sm:max-w-sm px-3 py-2.5 rounded-lg border border-stone-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-stone-900 dark:text-white placeholder:text-stone-500 dark:placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-stone-400 dark:focus:ring-zinc-500"
              />
              <button
                onClick={applyAndClose}
                disabled={!templateDraftSelection}
                className="px-4 py-2.5 bg-stone-900 dark:bg-white text-white dark:text-gray-900 rounded-lg font-semibold text-sm disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Apply
              </button>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {templateCategories.map((category) => (
                <button
                  key={category}
                  aria-pressed={templateCategoryFilter === category}
                  onClick={() => setTemplateCategoryFilter(category)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                    templateCategoryFilter === category
                      ? "bg-stone-900 dark:bg-white text-white dark:text-gray-900 border-stone-900 dark:border-white"
                      : "bg-white dark:bg-zinc-900 text-stone-700 dark:text-gray-300 border-stone-200 dark:border-zinc-700 hover:border-stone-400 dark:hover:border-zinc-500"
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <p className="text-xs sm:text-sm text-stone-600 dark:text-gray-400">
              Showing {filteredTemplateOptions.length} template
              {filteredTemplateOptions.length === 1 ? "" : "s"}
            </p>
            <p className="text-xs text-stone-500 dark:text-gray-500">
              Current: {templates.find((template) => isSameTemplate(template.id, selectedTemplate))?.name}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
            {filteredTemplateOptions.map((template) => {
              const isCurrent = isSameTemplate(selectedTemplate, template.id);
              const isDraft = isSameTemplate(templateDraftSelection, template.id);
              const TemplateComponent = template.component;
              const templatePreview = isScratchMode && !resumeData?.branch && template.branches
                ? getCareerExample(template.branches[0]) || previewResumeData
                : previewResumeData;
              const thumbnailData = isScratchMode
                ? getResumeExampleForLayout(template.id, templatePreview)
                : templatePreview;

              return (
                <div
                  key={template.id}
                  onClick={() => setTemplateDraftSelection(template.id)}
                  onDoubleClick={() => {
                    onApplyTemplate(template.id);
                    onClose();
                  }}
                  className={`group relative bg-white dark:bg-zinc-900 rounded-xl transition-all duration-200 overflow-hidden cursor-pointer border-2 ${
                    isDraft
                      ? "border-stone-900 dark:border-white shadow-[0_0_0_3px_rgba(17,24,39,0.15)] dark:shadow-[0_0_0_3px_rgba(255,255,255,0.15)]"
                      : "border-stone-200 dark:border-zinc-800 hover:border-stone-400 dark:hover:border-zinc-600"
                  }`}
                >
                  <div className="absolute top-2 left-2 z-10 flex items-center gap-2">
                    {isLocked(template.id) && (
                      <span className="bg-stone-100 text-stone-700 dark:bg-white/[0.06] dark:text-zinc-200 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-stone-200 dark:border-white/10">
                        Premium
                      </span>
                    )}
                    {isCurrent && (
                      <span className="bg-white/95 dark:bg-zinc-900/95 text-stone-800 dark:text-gray-100 text-[11px] font-semibold px-2.5 py-1 rounded-md border border-stone-200 dark:border-zinc-700">
                        Current
                      </span>
                    )}
                  </div>

                  <div className="absolute top-2 right-2 z-10 bg-white/95 dark:bg-zinc-900/95 px-2.5 py-1 rounded-md border border-stone-200 dark:border-zinc-700">
                    <span
                      className={`text-[11px] font-bold ${
                        template.atsScore >= 95
                          ? "text-green-500"
                          : template.atsScore >= 90
                            ? "text-brand-600"
                            : "text-brand-600"
                      }`}
                    >
                      ATS {template.atsScore}%
                    </span>
                  </div>

                  <div className="relative h-56 overflow-hidden bg-gradient-to-b from-stone-100 to-stone-200 dark:from-zinc-800 dark:to-zinc-900">
                    <TemplateThumbnail
                      TemplateComponent={TemplateComponent}
                      resumeData={thumbnailData}
                    />

                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-end justify-center pb-4">
                      <span className="text-white font-semibold text-sm">
                        Click to select
                      </span>
                    </div>
                  </div>

                  <div className="p-3 sm:p-4 border-t border-stone-200 dark:border-zinc-800">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-white leading-tight">
                        {template.name}
                      </h3>
                      {isDraft && <Check className="w-4 h-4 text-green-500" />}
                    </div>
                    <span className="inline-block text-[11px] bg-stone-100 dark:bg-zinc-900 text-stone-700 dark:text-gray-300 px-2.5 py-1 rounded-md border border-stone-200 dark:border-zinc-700">
                      {template.branches ? CORE_ENGINEERING_CATEGORY : template.category}
                    </span>
                    <p className="mt-2 text-xs text-stone-600 dark:text-gray-400">
                      {template.description || `Optimized for ${template.category.toLowerCase()} roles.`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="hidden sm:flex p-3 sm:p-4 bg-stone-100 dark:bg-zinc-900 border-t border-stone-200 dark:border-zinc-800 flex-col sm:flex-row justify-between items-center gap-3 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <div className="text-xs sm:text-sm text-stone-600 dark:text-gray-400 text-center sm:text-left">
            {isLocked(templateDraftSelection)
              ? "Premium template: you can preview and edit with it, but downloading needs a paid plan."
              : "Your content stays unchanged. Only the visual design is applied."}
          </div>
          <div className="w-full sm:w-auto flex items-center gap-2">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 sm:px-6 py-2 bg-stone-200 dark:bg-zinc-800 text-stone-700 dark:text-gray-300 rounded-lg hover:bg-stone-300 dark:hover:bg-zinc-700 transition-colors font-medium text-sm"
            >
              Close
            </button>
            <button
              onClick={applyAndClose}
              disabled={!templateDraftSelection}
              className="flex-1 sm:flex-none px-4 sm:px-6 py-2 bg-stone-900 dark:bg-white text-white dark:text-gray-900 rounded-lg hover:bg-stone-800 dark:hover:bg-gray-100 transition-colors font-semibold text-sm disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Apply Template
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TemplateSelectorModal;
