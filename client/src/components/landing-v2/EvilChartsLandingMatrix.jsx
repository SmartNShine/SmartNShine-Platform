import React, { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  ShieldCheck,
  Globe,
  FileText,
  Sparkles,
  CheckCircle2,
  Rocket
} from "lucide-react";
import { useDarkMode } from "../../context/DarkModeContext";
import { useAuth } from "../../context/AuthContext";
import GlidingMotionCanvas from "./GlidingMotionCanvas";

/** The soft light on the headline; it follows the mouse. */
const headlineLight = (isDarkMode, x, y) =>
  `radial-gradient(circle 240px at ${x}px ${y}px, ${
    isDarkMode
      ? "#ffffff 0%, #f3cfba 35%, #de8a5f 65%, #d27a4e 100%"
      : "#de8a5f 0%, #bd5730 35%, #a94b28 65%, #873b20 100%"
  })`;

export default function EvilChartsLandingMatrix() {
  const { isDarkMode } = useDarkMode();
  const { user } = useAuth();
  const [activeMode, setActiveMode] = useState("resumes"); // 'resumes' | 'portfolios'
  const [isAutoCycle, setIsAutoCycle] = useState(false);

  // Ref for specular text element and animation frame
  const headlineRef = useRef(null);
  const specularSpanRef = useRef(null);
  const rafIdRef = useRef(null);

  // Automated Smooth Gliding Cycle from Resumes -> Portfolios every 10 seconds
  useEffect(() => {
    if (!isAutoCycle) return;
    const interval = setInterval(() => {
      setActiveMode((prev) => (prev === "resumes" ? "portfolios" : "resumes"));
    }, 10000);
    return () => clearInterval(interval);
  }, [isAutoCycle]);

  const headlineRectRef = useRef(null);

  // Cache headline bounding rect on resize to avoid forced reflow during mousemove
  useEffect(() => {
    const updateRect = () => {
      if (headlineRef.current) {
        headlineRectRef.current = headlineRef.current.getBoundingClientRect();
      }
    };
    window.addEventListener("resize", updateRect, { passive: true });
    return () => window.removeEventListener("resize", updateRect);
  }, []);

  // Hardware-accelerated mouse tracking without triggering forced reflow
  const handleMouseMove = (e) => {
    if (!specularSpanRef.current || !headlineRef.current) return;
    if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    rafIdRef.current = requestAnimationFrame(() => {
      if (!headlineRef.current || !specularSpanRef.current) return;
      if (!headlineRectRef.current) {
        headlineRectRef.current = headlineRef.current.getBoundingClientRect();
      }
      const rect = headlineRectRef.current;
      const x = Math.round(e.clientX - rect.left);
      const y = Math.round(e.clientY - rect.top);
      specularSpanRef.current.style.backgroundImage = headlineLight(isDarkMode, x, y);
    });
  };

  useEffect(() => {
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, []);

  return (
    <section
      className={`relative w-full font-scoutie overflow-hidden selection:bg-brand-500 selection:text-white transition-colors duration-300 ${
        isDarkMode ? "bg-black text-zinc-100" : "bg-[#ffffff] text-zinc-900"
      }`}
    >
      {/* The soft warm light: one behind the headline, one behind the resumes */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-[8%] top-[12%] h-[620px] w-[680px] rounded-full bg-brand-300/40 blur-[130px] dark:bg-brand-500/30" />
        <div className="absolute -top-[12%] right-[2%] h-[620px] w-[760px] rounded-full bg-brand-300/45 blur-[140px] dark:bg-brand-500/30" />
      </div>

      {/* 3. Left Directional Gradient Fade Mask (Desktop only — lg+) */}
      <div
        className={`hidden lg:block absolute inset-y-0 left-0 w-full lg:w-[50%] xl:w-[46%] z-20 pointer-events-none transition-colors duration-300 ${
          isDarkMode
            ? "bg-gradient-to-r from-black/50 via-black/50 via-80% to-transparent"
            : "bg-gradient-to-r from-white/60 via-white/60 via-80% to-transparent"
        }`}
      />

      {/* 4. Left Hero Content — stacked on mobile, overlaid on lg+ */}
      <div className="relative lg:absolute lg:top-0 lg:left-0 lg:bottom-0 w-full lg:w-[470px] xl:w-[520px] z-30 flex flex-col justify-between px-4 sm:px-10 lg:px-12 pt-28 sm:pt-32 lg:pt-32 pb-4 lg:pb-10 pointer-events-none">
        <div />

        {/* Center: Punchy Copy & Mode Motion Switcher */}
        <div className="pointer-events-auto mt-2 lg:my-auto py-4 sm:py-6 lg:py-8 space-y-4 sm:space-y-5 lg:space-y-6 max-w-md text-left">
          {/* Live Status & Mode Selector */}
          <div className="space-y-2">
            <div
              className={`inline-flex items-center p-1 rounded-xl text-xs transition-colors ${
                isDarkMode
                  ? "bg-white/[0.06]"
                  : "bg-zinc-200/70"
              }`}
            >
              <button
                onClick={() => {
                  setActiveMode("resumes");
                  setIsAutoCycle(false);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-normal transition-all cursor-pointer ${
                  activeMode === "resumes"
                    ? isDarkMode
                      ? "bg-zinc-800 text-white shadow-xs"
                      : "bg-white text-zinc-950 shadow-xs"
                    : isDarkMode
                    ? "text-zinc-400 hover:text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>ATS Resumes (15+)</span>
              </button>

              <button
                onClick={() => {
                  setActiveMode("portfolios");
                  setIsAutoCycle(false);
                }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-[13px] font-normal transition-all cursor-pointer ${
                  activeMode === "portfolios"
                    ? isDarkMode
                      ? "bg-zinc-800 text-white shadow-xs"
                      : "bg-white text-zinc-950 shadow-xs"
                    : isDarkMode
                    ? "text-zinc-400 hover:text-white"
                    : "text-zinc-600 hover:text-zinc-950"
                }`}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Web Portfolios (14+)</span>
              </button>
            </div>

            {isAutoCycle && (
              <div
                className={`flex items-center gap-2 text-xs font-mono font-medium ${
                  isDarkMode ? "text-emerald-400" : "text-emerald-600"
                }`}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span>Auto-gliding between Resumes ➔ Portfolios</span>
              </div>
            )}
          </div>

          {/* Interactive Specular Light Shader Headline */}
          <h1
            ref={headlineRef}
            onMouseMove={handleMouseMove}
            className={`text-2xl sm:text-4xl xl:text-[40px] font-normal tracking-tight leading-[1.18] ${
              isDarkMode ? "text-white" : "text-stone-900"
            }`}
          >
            The AI Career Platform. <br />
            <span
              ref={specularSpanRef}
              key={isDarkMode ? "dark" : "light"}
              style={{
                backgroundImage: headlineLight(isDarkMode, 180, 120),
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                transition: "background-position 0.05s ease-out",
              }}
              className="font-semibold cursor-default transition-all duration-75 select-none"
            >
              Resumes & Portfolios built to win.
            </span>
          </h1>

          {/* Value Proposition Paragraph */}
          <p
            className={`text-sm sm:text-lg leading-relaxed font-light ${
              isDarkMode ? "text-zinc-400" : "text-stone-600"
            }`}
          >
            Build ATS-proof resumes, publish professional portfolios, and prepare for opportunities across industries. Powered by AI. Built for you.
          </p>

          {/* Main actions */}
          <div className="flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-2.5 sm:gap-3 pt-1">
            <Link
              to={activeMode === "resumes" ? "/templates" : "/portfolio/new"}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl bg-action hover:bg-action-hover text-action-fg text-sm font-extrabold transition-all shadow-lg active:scale-95 cursor-pointer"
            >
              <span>{activeMode === "resumes" ? "Build Your Resume Free" : "Launch Portfolio"}</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </Link>

            <Link
              to="/ats-analyzer"
              className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4.5 sm:px-5 py-3 sm:py-3.5 rounded-xl sm:rounded-2xl text-sm font-medium transition-all active:scale-95 cursor-pointer border ${
                isDarkMode
                  ? "bg-zinc-900/90 border-white/15 text-zinc-100 hover:bg-zinc-800 hover:text-white shadow-sm"
                  : "bg-zinc-100/90 border-zinc-200 text-zinc-900 hover:bg-zinc-200 hover:text-black shadow-sm"
              }`}
            >
              <ShieldCheck className="w-4 h-4 text-brand-500" />
              <span>Check ATS Score</span>
            </Link>
          </div>

          {/* 3 Key Pillars directly from Banner */}
          <div className="grid grid-cols-3 gap-2 pt-2.5 sm:pt-3 border-t border-white/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-[13px] text-stone-500 dark:text-zinc-400">
              <Sparkles className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" />
              <span className="truncate font-light">AI-Powered</span>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-[13px] text-stone-500 dark:text-zinc-400">
              <CheckCircle2 className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" />
              <span className="truncate font-light">ATS Optimized</span>
            </div>
            <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-[13px] text-stone-500 dark:text-zinc-400">
              <Rocket className="w-3 sm:w-3.5 h-3 sm:h-3.5 text-stone-400 dark:text-zinc-500 shrink-0" />
              <span className="truncate font-light">Career Driven</span>
            </div>
          </div>
        </div>

        {/* Bottom Footer Link */}
        <div
          className={`pointer-events-auto pt-3 sm:pt-4 text-xs flex items-center justify-between ${
            isDarkMode
              ? "text-zinc-500"
              : "text-stone-500"
          }`}
        >
          <span>© {new Date().getFullYear()} SmartNShine</span>
          {user ? (
            <Link
              to="/dashboard"
              className="font-bold text-zinc-900 dark:text-zinc-200 hover:text-black dark:hover:text-white hover:underline flex items-center gap-1"
            >
              <span>Go to Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                to="/login"
                className="font-medium text-zinc-600 dark:text-zinc-400 hover:text-black dark:hover:text-white hover:underline text-xs sm:text-sm"
              >
                Sign In
              </Link>
              <span className="text-zinc-300 dark:text-zinc-700">•</span>
              <Link
                to="/register"
                className="font-bold text-brand-500 dark:text-brand-400 hover:text-brand-600 dark:hover:text-brand-300 hover:underline text-xs sm:text-sm"
              >
                Create Free Account →
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* 5. Right Side: Physical Continuous Gliding Canvas */}
      {/* On mobile: fixed-height preview below the hero text. On lg+: fills the right half behind the text overlay */}
      <div className="relative z-10 lg:pl-[470px] xl:pl-[520px] p-1.5 sm:p-4 lg:p-6 pt-0 lg:pt-20 lg:pb-14 flex items-center h-[460px] sm:h-[560px] lg:min-h-screen overflow-hidden">
        <div className="mx-auto w-full max-w-[1700px] overflow-hidden lg:[mask-composite:intersect] lg:[mask-image:linear-gradient(to_right,transparent,black_22%),linear-gradient(to_bottom,transparent_6%,black_14%)]">
          {/* The built page leaves this space empty; the display starts with the rest of the code. */}
          {import.meta.env.SSR ? (
            // Phones see the first resume here, where the display will show it, before the code loads.
            <div className="relative h-[460px] w-full overflow-hidden rounded-2xl sm:h-[580px] lg:h-[860px]">
              <img
                src="/hero-resumes/silicon-valley-480.webp"
                width="794"
                height="1123"
                alt=""
                loading="lazy"
                className="absolute -top-[39px] left-1/2 h-auto w-[316px] max-w-none -translate-x-1/2 rounded-[7px] sm:hidden"
              />
              <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black to-transparent sm:hidden" />
            </div>
          ) : (
            <GlidingMotionCanvas activeMode={activeMode} isDarkMode={isDarkMode} />
          )}
        </div>
      </div>
    </section>
  );
}
