import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Sparkles, CheckCircle2, Rocket, Globe } from "lucide-react";
import { motion } from "framer-motion";
import { useDarkMode } from "../../context/DarkModeContext";

export default function FinalCTABanner() {
  const { isDarkMode } = useDarkMode();

  return (
    <section
      id="cta"
      className={`relative py-24 sm:py-32 px-4 sm:px-6 lg:px-8 overflow-hidden transition-colors duration-300 ${
        isDarkMode ? "bg-black text-zinc-100" : "bg-[#fafaf9] text-stone-900"
      }`}
    >
      {/* The soft warm light behind the card */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 h-[520px] w-[900px] max-w-none -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-300/45 blur-[140px] dark:bg-brand-500/30" />
      </div>

      <div className="max-w-4xl mx-auto relative z-10">
        {/* Banner card */}
        <motion.div
          initial={{ opacity: 0, y: 40, scale: 0.95 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: "0px 0px -40px 0px" }}
          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
          className={`relative overflow-hidden rounded-3xl sm:rounded-[36px] p-8 sm:p-14 lg:p-16 backdrop-blur-2xl border transition-colors duration-300 text-center space-y-8 sm:space-y-10 ${
            isDarkMode
              ? "bg-zinc-950 border-transparent glow-card"
              : "bg-white border-transparent glow-card"
          }`}
        >

          {/* Headline & Subtitle */}
          <div className="space-y-4 max-w-2xl mx-auto">
            <h2
              className={`text-3xl sm:text-5xl lg:text-6xl font-normal tracking-tight leading-[1.12] ${
                isDarkMode ? "text-white" : "text-stone-900"
              }`}
            >
              The AI Career Platform. <br />
              Built to win offers.
            </h2>

            <p
              className={`text-base sm:text-lg md:text-xl font-light leading-relaxed ${
                isDarkMode ? "text-zinc-400" : "text-stone-600"
              }`}
            >
              Build ATS-proof resumes, publish professional portfolios, and prepare for opportunities across industries. Powered by AI. Built for you.
            </p>
          </div>

          {/* 3 Iconic Circular Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-2">
            {/* 1. AI-Powered */}
            <motion.div
              initial={{ opacity: 0, y: 35 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className={`p-5 rounded-2xl border text-center transition-all ${
                isDarkMode
                  ? "bg-white/[0.03] border-white/[0.08] hover:border-brand-500/30"
                  : "bg-stone-100 border-stone-200 hover:border-stone-200 dark:bg-white/[0.06] dark:border-white/10 dark:hover:border-white/20"
              }`}
            >
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-stone-100 text-stone-700 border border-stone-200 mx-auto mb-3 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
                <Sparkles className="w-5 h-5 text-brand-400" />
              </div>
              <h3
                className={`text-base font-normal ${
                  isDarkMode ? "text-white" : "text-stone-900"
                }`}
              >
                AI-Powered
              </h3>
              <p
                className={`text-sm font-light leading-relaxed mt-1.5 ${
                  isDarkMode ? "text-zinc-400" : "text-stone-600"
                }`}
              >
                Smart suggestions that make an impact.
              </p>
            </motion.div>

            {/* 2. ATS Optimized */}
            <motion.div
              initial={{ opacity: 0, y: 35 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className={`p-5 rounded-2xl border text-center transition-all ${
                isDarkMode
                  ? "bg-white/[0.03] border-white/[0.08] hover:border-brand-500/30"
                  : "bg-stone-100 border-stone-200 hover:border-stone-200 dark:bg-white/[0.06] dark:border-white/10 dark:hover:border-white/20"
              }`}
            >
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-stone-100 text-stone-700 border border-stone-200 mx-auto mb-3 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
                <CheckCircle2 className="w-5 h-5 text-brand-400" />
              </div>
              <h3
                className={`text-base font-normal ${
                  isDarkMode ? "text-white" : "text-stone-900"
                }`}
              >
                ATS Optimized
              </h3>
              <p
                className={`text-sm font-light leading-relaxed mt-1.5 ${
                  isDarkMode ? "text-zinc-400" : "text-stone-600"
                }`}
              >
                Resumes that pass filters with ease.
              </p>
            </motion.div>

            {/* 3. Career Driven */}
            <motion.div
              initial={{ opacity: 0, y: 35 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.6, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -4, transition: { duration: 0.2 } }}
              className={`p-5 rounded-2xl border text-center transition-all ${
                isDarkMode
                  ? "bg-white/[0.03] border-white/[0.08] hover:border-brand-500/30"
                  : "bg-stone-100 border-stone-200 hover:border-stone-200 dark:bg-white/[0.06] dark:border-white/10 dark:hover:border-white/20"
              }`}
            >
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-stone-100 text-stone-700 border border-stone-200 mx-auto mb-3 dark:text-zinc-200 dark:bg-white/[0.06] dark:border-white/10">
                <Rocket className="w-5 h-5 text-brand-400" />
              </div>
              <h3
                className={`text-base font-normal ${
                  isDarkMode ? "text-white" : "text-stone-900"
                }`}
              >
                Career Driven
              </h3>
              <p
                className={`text-sm font-light leading-relaxed mt-1.5 ${
                  isDarkMode ? "text-zinc-400" : "text-stone-600"
                }`}
              >
                Designed to open more opportunities.
              </p>
            </motion.div>
          </div>

          {/* Action Buttons */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.45 }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 pt-2 w-full max-w-sm sm:max-w-none mx-auto"
          >
            <Link
              to="/templates"
              className="inline-flex items-center justify-center gap-2 px-8 py-3.5 rounded-2xl bg-action hover:bg-action-hover text-action-fg text-sm font-extrabold shadow-xl transition-all active:scale-95 cursor-pointer"
            >
              <span>Build Your Resume Free</span>
              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
            </Link>

            <Link
              to="/pricing"
              className={`inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl border text-sm font-semibold transition-all active:scale-95 cursor-pointer ${
                isDarkMode
                  ? "border-white/15 text-zinc-100 hover:bg-white/10 hover:text-white"
                  : "border-stone-300 text-stone-700 hover:bg-stone-100"
              }`}
            >
              <span>View Pricing Plans</span>
            </Link>
          </motion.div>

          {/* Brand Footer Line with smartnshine.in */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-white/[0.08] dark:border-white/[0.08]">
            <div className="flex items-center gap-2 text-xs font-mono text-stone-500 dark:text-zinc-400">
              <Globe className="w-3.5 h-3.5 text-brand-400" />
              <span className="tracking-wider">smartnshine.in</span>
            </div>
            <span
              className={`text-xs ${
                isDarkMode ? "text-zinc-500" : "text-stone-400"
              }`}
            >
              Free forever · No credit card required · Instant download
            </span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
