import { useState, useRef, useEffect, Component } from "react";
import { Target, Eye, ArrowRight } from "lucide-react";
import {
  TEMPLATE_COMPONENTS,
  TEMPLATE_COLOR_THEMES,
} from "@/components/editor/templateConfig";
import { NameLevel } from "@/components/templates/NameHeading";

const A4_WIDTH_PX = 794; // 210mm at 96dpi
const A4_HEIGHT_PX = 1123; // 297mm at 96dpi

class ThumbnailErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.warn("Template thumbnail preview error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <div className="flex h-full w-full items-center justify-center p-8 text-center text-xs text-stone-400">
            Preview Unavailable
          </div>
        )
      );
    }
    return this.props.children;
  }
}

export function UniformTemplateThumbnail({
  TemplateComponent,
  resumeData,
  themeId,
  primaryColor,
}) {
  const frameRef = useRef(null);
  const [scale, setScale] = useState(0.35);

  useEffect(() => {
    if (!frameRef.current) return;

    const updateScale = () => {
      if (!frameRef.current) return;
      const frameWidth = frameRef.current.clientWidth;
      if (frameWidth > 0) {
        setScale(frameWidth / A4_WIDTH_PX);
      }
    };

    updateScale();

    const observer = new ResizeObserver(updateScale);
    observer.observe(frameRef.current);

    return () => observer.disconnect();
  }, []);

  const activeTheme = themeId || primaryColor;
  const enrichedData = activeTheme
    ? {
        ...resumeData,
        colorTheme: activeTheme,
        selectedTheme: activeTheme,
        themeColor: activeTheme,
      }
    : resumeData;

  return (
    <div className="absolute inset-0 p-1.5" style={{ contain: "paint layout" }}>
      <div
        ref={frameRef}
        data-nosnippet
        className="relative h-full w-full overflow-hidden rounded-xl border border-stone-200/80 dark:border-zinc-800 bg-white shadow-sm select-none"
        style={{ contain: "paint layout" }}
      >
        <div
          className="pointer-events-none select-none origin-top-left"
          style={{
            transform: `scale(${scale}) translateZ(0)`,
            transformOrigin: "top left",
            width: `${A4_WIDTH_PX}px`,
            minHeight: `${A4_HEIGHT_PX}px`,
            willChange: "transform",
            backgroundColor: "#ffffff",
          }}
        >
          <ThumbnailErrorBoundary>
            {TemplateComponent ? (
              <NameLevel.Provider value="h2">
                <TemplateComponent resumeData={enrichedData} />
              </NameLevel.Provider>
            ) : null}
          </ThumbnailErrorBoundary>
        </div>
      </div>
    </div>
  );
}

const TEMPLATE_IMAGE_MAP = {
  "silicon-valley": "/templates/tech.webp",
  siliconValley: "/templates/tech.webp",
  "latex-academic": "/templates/classic.webp",
  latexAcademic: "/templates/classic.webp",
  "nordic-split": "/templates/modern.webp",
  nordicSplit: "/templates/modern.webp",
  executive: "/templates/professional.webp",
  classic: "/templates/classic.webp",
  modern: "/templates/modern.webp",
  minimal: "/templates/minimal.webp",
  professional: "/templates/professional.webp",
  "professional-v2": "/templates/professional2.webp",
  professionalV2: "/templates/professional2.webp",
  "professional-2": "/templates/professional2.webp",
  professional2: "/templates/professional2.webp",
  tech: "/templates/tech.webp",
  "creative-2": "/templates/creative2.webp",
  creative2: "/templates/creative2.webp",
  "strategic-leader": "/templates/strategic-leader.webp",
  "strategic-leadership": "/templates/strategic-leader.webp",
  "impact-pro": "/templates/impact-pro.webp",
  "github-style": "/templates/github-style.webp",
  githubstyle: "/templates/github-style.webp",
  GitHubStyle: "/templates/github-style.webp",
  "structured-photo": "/templates/structured-photo.webp",
};

const normalizeTplId = (id) =>
  (id || "")
    .toLowerCase()
    .replace(/[-_\s]/g, "");

export default function TemplateCard({
  template,
  sampleResumeData,
  onOpenPreview,
  onUseTemplate,
}) {
  const themes =
    TEMPLATE_COLOR_THEMES[template.id] ||
    TEMPLATE_COLOR_THEMES[normalizeTplId(template.id)] ||
    [];

  const defaultThemeId = themes[0]?.id || template.colors?.[0] || "";
  const [selectedThemeId, setSelectedThemeId] = useState(defaultThemeId);

  useEffect(() => {
    const curThemes =
      TEMPLATE_COLOR_THEMES[template.id] ||
      TEMPLATE_COLOR_THEMES[normalizeTplId(template.id)] ||
      [];
    setSelectedThemeId(curThemes[0]?.id || template.colors?.[0] || "");
  }, [template.id]);

  const TemplateComponent =
    template.component ||
    TEMPLATE_COMPONENTS[template.id] ||
    TEMPLATE_COMPONENTS[normalizeTplId(template.id)];

  const [imgError, setImgError] = useState(false);
  const imageSrc = TEMPLATE_IMAGE_MAP[template.id] || template.thumbnail;

  return (
    <div
      onClick={() => onOpenPreview(template, selectedThemeId)}
      className="group relative flex flex-col justify-between bg-white dark:bg-zinc-900/90 rounded-3xl border border-stone-200/90 dark:border-white/[0.08] hover:border-brand-500/50 dark:hover:border-brand-500/50 transition-all duration-200 shadow-sm hover:shadow-xl overflow-hidden cursor-pointer active:scale-[0.99]"
      style={{ contentVisibility: "auto" }}
    >
      {/* Thumbnail view — renders the actual live inner template */}
      <div className="relative h-[380px] bg-stone-100 dark:bg-zinc-950 overflow-hidden">
        {TemplateComponent ? (
          <UniformTemplateThumbnail
            TemplateComponent={TemplateComponent}
            resumeData={sampleResumeData}
            themeId={selectedThemeId}
          />
        ) : imageSrc && !imgError ? (
          <div className="absolute inset-0 p-1.5">
            <div className="relative h-full w-full overflow-hidden rounded-xl border border-stone-200/80 dark:border-zinc-800 bg-white shadow-sm">
              <img
                src={imageSrc}
                alt={`Free ATS-Friendly ${template.name} Resume Template (${template.category || "Professional"} Format, PDF & Word Download) | SmartNShine`}
                title={`Free ATS Resume Template - ${template.name} (${template.atsScore || 98}% Pass Score)`}
                width="600"
                height="850"
                loading="lazy"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.02]"
              />
            </div>
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs text-stone-400">
            Preview Loading...
          </div>
        )}

        {/* Hidden SEO image tag for Googlebot-Image discovery */}
        {imageSrc && (
          <img
            src={imageSrc}
            alt={`${template.name} ATS Resume Template Preview`}
            className="sr-only"
            aria-hidden="true"
            loading="lazy"
          />
        )}

        {/* Hover overlay with Preview Button */}
        <div className="absolute inset-0 bg-black/45 backdrop-blur-[2px] opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2 z-20">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenPreview(template, selectedThemeId);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-stone-900 font-bold text-xs sm:text-sm shadow-xl hover:bg-stone-100 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Interactive Preview</span>
          </button>
        </div>

        {/* Category Badge */}
        <div className="absolute top-3 left-3 z-10">
          <span className="px-3 py-1 rounded-xl bg-stone-900/90 dark:bg-white/90 text-white dark:text-gray-900 text-[11px] font-bold backdrop-blur-md shadow-xs">
            {template.category}
          </span>
        </div>

        {/* ATS Score Badge */}
        <div className="absolute top-3 right-3 z-10 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-2.5 py-1 rounded-xl border border-stone-200/80 dark:border-white/10 shadow-xs flex items-center gap-1.5">
          <Target className="w-3.5 h-3.5 text-brand-600" />
          <span className="text-[11px] font-bold text-stone-500 dark:text-zinc-400">ATS</span>
          <span
            className={`text-xs font-extrabold ${
              template.atsScore >= 95
                ? "text-emerald-600 dark:text-emerald-400"
                : template.atsScore >= 90
                ? "text-brand-700 dark:text-brand-400"
                : "text-brand-600 dark:text-brand-400"
            }`}
          >
            {template.atsScore}%
          </span>
        </div>
      </div>

      {/* Card Details & Action Footer */}
      <div className="p-5 sm:p-6 space-y-3">
        <div>
          <h3 className="text-base sm:text-lg font-black text-stone-900 dark:text-white tracking-tight group-hover:text-brand-700 dark:group-hover:text-brand-400 transition-colors">
            {template.name}
          </h3>
          <p className="text-xs text-stone-500 dark:text-zinc-400 mt-1 line-clamp-2 leading-relaxed">
            {template.description}
          </p>
        </div>

        {/* Color themes swatches preview — live updates inner template on click */}
        {themes.length > 0 ? (
          <div className="flex items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold text-stone-400 dark:text-zinc-500 mr-1">
              Themes:
            </span>
            {themes.slice(0, 5).map((th) => (
              <button
                key={th.id}
                type="button"
                title={th.name}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedThemeId(th.id);
                }}
                className={`w-4 h-4 rounded-full border transition-all cursor-pointer ${
                  selectedThemeId === th.id
                    ? "ring-2 ring-brand-500 ring-offset-1 border-white dark:border-zinc-900 scale-110 shadow-xs"
                    : "border-stone-300 dark:border-zinc-700 hover:scale-105"
                }`}
                style={{ backgroundColor: th.primary }}
              />
            ))}
            {themes.length > 5 && (
              <span className="text-[10px] text-stone-400 dark:text-zinc-500 font-medium">
                +{themes.length - 5}
              </span>
            )}
          </div>
        ) : template.colors && template.colors.length > 0 ? (
          <div className="flex items-center gap-1.5 pt-1">
            <span className="text-[11px] font-semibold text-stone-400 dark:text-zinc-500 mr-1">
              Themes:
            </span>
            {template.colors.map((c, i) => (
              <span
                key={i}
                className="w-3.5 h-3.5 rounded-full border border-stone-300 dark:border-zinc-700 shadow-2xs shrink-0"
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        ) : null}

        {/* Quick CTA Button */}
        <div className="pt-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onUseTemplate(template.id, selectedThemeId);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-stone-100 dark:bg-zinc-800 hover:bg-action hover:text-action-fg dark:hover:bg-action dark:hover:text-action-fg text-stone-800 dark:text-zinc-200 text-xs sm:text-sm font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
          >
            <span>Use Template</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
