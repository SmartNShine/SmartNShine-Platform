import {Component, useEffect, useMemo, useRef, useState} from "react";
import {createPortal} from "react-dom";
import {MotionConfig} from "framer-motion";
import {Palette} from "lucide-react";
import {ENTC_SAMPLE_RESUME} from "@/data/entcResumeData";
import adaptPortfolioData from "./themes/adaptPortfolioData";

const SAMPLE_PROJECT_IMAGE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="700" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#e5e7eb"/><rect x="110" y="100" width="780" height="500" rx="24" fill="#fff"/><rect x="110" y="100" width="180" height="500" rx="24" fill="#172554"/><rect x="330" y="150" width="270" height="26" rx="8" fill="#1e293b"/><rect x="330" y="210" width="230" height="140" rx="16" fill="#dbeafe"/><rect x="600" y="210" width="240" height="140" rx="16" fill="#e0e7ff"/><path d="M350 520L450 460L530 480L630 400L730 420L820 370" fill="none" stroke="#3b82f6" stroke-width="12" stroke-linecap="round"/></svg>')}`;

// Example content belongs only to the preview, never to the created draft.
const SAMPLE_PORTFOLIO = {
  title: "Alex Morgan",
  professionalTitle: "Designer & Developer",
  tagline: "Thoughtful design. Meaningful digital experiences.",
  about:
    "I design and build thoughtful digital products, turning complex ideas into simple, useful experiences.",
  location: "Pune, India",
  contact: {email: "alex@example.com"},
  skills: [
    {category: "Development", items: ["React", "JavaScript", "Node.js"]},
    {category: "Design", items: ["UI Design", "Figma", "Design Systems"]},
  ],
  projects: [
    {
      title: "Studio Dashboard",
      shortDescription: "A workspace for creative teams.",
      technologies: ["React", "Node.js"],
      featured: true,
      image: SAMPLE_PROJECT_IMAGE,
    },
    {
      title: "Design System",
      shortDescription: "Accessible components for the modern web.",
      technologies: ["Figma", "CSS"],
      image: SAMPLE_PROJECT_IMAGE,
    },
  ],
};

const PREVIEW_DOCUMENT =
  "<!doctype html><html><head></head><body><div id='preview'></div></body></html>";
const PREVIEW_WIDTH = 1280;
const PREVIEW_HEIGHT = 820;

class ThumbnailErrorBoundary extends Component {
  state = {hasError: false};

  static getDerivedStateFromError() {
    return {hasError: true};
  }

  componentDidCatch(error) {
    console.warn("Portfolio thumbnail could not render:", error);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

export default function PortfolioTemplateThumbnail({
  theme,
  form,
  resume,
  projects,
  isDarkMode,
}) {
  const wrapperRef = useRef(null);
  const [scale, setScale] = useState(0.25);
  const [visible, setVisible] = useState(false);
  const [previewRoot, setPreviewRoot] = useState(null);
  const shouldBeDark = isDarkMode ?? theme.defaultMode === "dark";
  const ThemeComponent = theme.component;

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const resize = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width)
        setScale(entry.contentRect.width / PREVIEW_WIDTH);
    });
    resize.observe(wrapper);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {rootMargin: "200px"}
    );
    observer.observe(wrapper);
    return () => {
      resize.disconnect();
      observer.disconnect();
    };
  }, []);

  const {previewPortfolio, previewResume, previewData} = useMemo(() => {
    const showExample =
      !resume && !form?.about && !form?.skills?.length && !projects?.length;
    const exampleResume =
      showExample && theme.id === "entc" ? ENTC_SAMPLE_RESUME : resume;
    const examplePortfolio = showExample
      ? theme.id === "entc"
        ? {
            title: ENTC_SAMPLE_RESUME.name,
            professionalTitle: ENTC_SAMPLE_RESUME.title,
          }
        : SAMPLE_PORTFOLIO
      : {};
    const portfolio = {
      ...examplePortfolio,
      ...form,
      themeId: theme.id,
      themeAccent: form?.themeAccent || theme.accentPresets?.[0],
    };
    return {
      previewPortfolio: portfolio,
      previewResume: exampleResume,
      previewData: adaptPortfolioData({
        portfolio,
        resume: exampleResume,
        projects,
        mode: "preview",
      }),
    };
  }, [form, resume, projects, theme]);

  useEffect(() => {
    if (!previewRoot) return;
    previewRoot.ownerDocument.documentElement.classList.toggle(
      "dark",
      shouldBeDark
    );
    previewRoot.ownerDocument.documentElement.style.colorScheme = shouldBeDark
      ? "dark"
      : "light";
  }, [previewRoot, shouldBeDark]);

  const initializePreview = (event) => {
    const previewDocument = event.currentTarget.contentDocument;
    // A separate document gives every thumbnail its own desktop viewport and
    // color mode, even when the surrounding dashboard uses dark mode.
    document
      .querySelectorAll('style, link[rel="stylesheet"]')
      .forEach((style) => {
        previewDocument.head.appendChild(style.cloneNode(true));
      });
    const style = previewDocument.createElement("style");
    style.textContent = `
      html, body { margin: 0; overflow: hidden; }
      *, *::before, *::after { animation: none !important; transition: none !important; }
      [style*="opacity: 0;"] { opacity: 1 !important; }
      #hero-kinetic-zone [style*="opacity"] { opacity: 1 !important; transform: none !important; }
    `;
    previewDocument.head.appendChild(style);
    setPreviewRoot(previewDocument.getElementById("preview"));
  };

  const fallback = (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-100 text-stone-900 dark:bg-zinc-900 dark:text-white">
      <Palette className="h-8 w-8 text-emerald-500" />
      <span className="text-sm font-bold">{theme.name}</span>
      <span className="text-xs">{theme.category}</span>
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      role="img"
      aria-label={`${theme.name} template preview`}
      className="absolute inset-0 overflow-hidden select-none pointer-events-none"
    >
      {fallback}
      {visible && ThemeComponent && (
        <ThumbnailErrorBoundary fallback={fallback}>
          <iframe
            title={`${theme.name} preview`}
            aria-hidden="true"
            tabIndex={-1}
            srcDoc={PREVIEW_DOCUMENT}
            onLoad={initializePreview}
            className="absolute left-0 top-0 border-0 origin-top-left"
            style={{
              width: PREVIEW_WIDTH,
              height: PREVIEW_HEIGHT,
              transform: `scale(${scale})`,
            }}
          />
          {previewRoot &&
            createPortal(
              <MotionConfig reducedMotion="always">
                <div
                  data-portfolio-theme={theme.id}
                  data-color-mode={shouldBeDark ? "dark" : "light"}
                  className={
                    shouldBeDark ? "dark portfolio-dark" : "portfolio-light"
                  }
                  style={{
                    "--pt-accent": previewPortfolio.themeAccent,
                    "--pt-accent-dim": `${previewPortfolio.themeAccent}30`,
                  }}
                  inert=""
                >
                  <ThemeComponent
                    data={previewData}
                    portfolio={previewPortfolio}
                    resume={previewResume}
                    projects={projects}
                    mode="preview"
                    isDarkMode={shouldBeDark}
                    accentColor={previewPortfolio.themeAccent}
                  />
                </div>
              </MotionConfig>,
              previewRoot
            )}
        </ThumbnailErrorBoundary>
      )}
    </div>
  );
}
