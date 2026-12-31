import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import Dashboard3DButton from "@/components/dashboard/Dashboard3DButton";
import {
  EASE,
  focusRing,
  palettes,
  BuildPreview,
  TailorPreview,
  PublishPreview,
  PracticePreview,
} from "./workflowPreviews";

// One workflow, told as four stacked colour cards: build → tailor → publish → practise.
// Each card leads with what SmartNShine does and runs a live demo once it scrolls into view.

/* ---------- Section ---------- */

const steps = [
  {
    lead: "Build a resume", title: "every ATS can read.",
    body: "Pick a template, write or import your experience, and export a clean PDF that parsers and people both understand.",
    link: { to: "/templates", label: "Browse templates" },
    palette: palettes.amber,
    Preview: BuildPreview,
  },
  {
    lead: "Tailor it to the job", title: "in one pass.",
    body: "Paste a job description. SmartNShine rewrites your bullets around what that team is hiring for, and shows you every edit.",
    link: { to: "/ats-resume-checker", label: "Check a resume against a job" },
    palette: palettes.blue,
    Preview: TailorPreview,
  },
  {
    lead: "Publish it", title: "as a live portfolio.",
    body: "Turn the same resume and your GitHub into a hosted portfolio with its own link, ready for applications and your bio.",
    link: { to: "/portfolio-builder", label: "Create your portfolio" },
    palette: palettes.emerald,
    Preview: PublishPreview,
  },
  {
    lead: "Practise the interview", title: "out loud.",
    body: "Run a mock interview by voice for the role you applied to, and see where each answer was strong and where to tighten it.",
    link: { to: "/ai-mock-interview", label: "Try a mock interview" },
    palette: palettes.purple,
    Preview: PracticePreview,
  },
];

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return desktop;
}

function StepCard({ step, index, total, progress, stacking }) {
  const { lead, title, body, link, palette, Preview } = step;
  // Cards underneath shrink back and dim as the next one slides over them.
  const start = index / total;
  const scale = useTransform(progress, [start, 1], [1, 1 - (total - 1 - index) * 0.045]);
  const dim = useTransform(progress, [start, 1], [0, (total - 1 - index) * 0.05]);

  return (
    <li className="lg:sticky" style={{ top: `${112 + index * 26}px`, zIndex: 10 + index }}>
      <motion.article
        style={stacking ? { scale, transformOrigin: "50% 0%" } : undefined}
        className={`relative grid grid-cols-1 gap-8 overflow-hidden rounded-[32px] border p-6 backdrop-blur-xl sm:p-9 lg:min-h-[440px] lg:grid-cols-12 lg:gap-10 ${palette.card}`}
      >
        <div className="relative flex flex-col lg:col-span-5">
          <h3 className="text-2xl font-normal leading-snug tracking-tight sm:text-3xl" style={{ overflowWrap: "break-word", minWidth: 0 }}>
            <span className={`block ${palette.accent}`}>{lead}</span>
            <span className="text-slate-900 dark:text-white">{title}</span>
          </h3>
          <p className="mt-3 text-sm font-light leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-[15px]">{body}</p>
          <Link
            to={link.to}
            className={`mt-6 self-start rounded text-sm font-semibold text-slate-900 underline decoration-2 underline-offset-4 transition-colors hover:decoration-zinc-950 dark:text-white dark:hover:decoration-white lg:mt-auto ${palette.link} ${focusRing}`}
          >
            {link.label}
          </Link>
        </div>
        <div className={`relative rounded-2xl p-5 sm:p-6 lg:col-span-7 ${palette.panel}`}>
          <Preview palette={palette} />
        </div>
        {stacking && (
          <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[32px] bg-black" style={{ opacity: dim }} />
        )}
      </motion.article>
    </li>
  );
}

export default function PainPointsBentoSection() {
  const listRef = useRef(null);
  const reduce = useReducedMotion();
  const desktop = useIsDesktop();
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start start", "end end"] });
  const stacking = desktop && !reduce;

  return (
    <section
      id="workflow"
      aria-labelledby="workflow-heading"
      className="relative overflow-x-clip bg-[#faf9f6] px-4 py-24 font-scoutie text-slate-900 dark:bg-[#07080c] dark:text-zinc-100 sm:px-6 sm:py-32 lg:px-8"
    >
      <div className="relative mx-auto max-w-6xl">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 35 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease: EASE }}
          className="mx-auto max-w-3xl space-y-4 text-center"
        >
          <h2 id="workflow-heading" className="text-3xl font-normal leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
            From blank page to interview, <span className="font-light text-slate-400 dark:text-zinc-500">in one place.</span>
          </h2>
          <p className="text-base font-light leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-lg">
            Write your experience once. Every step after it builds on the last.
          </p>
        </motion.div>

        <ol ref={listRef} className="relative mt-14 space-y-8 pb-8">
          {steps.map((step, i) => (
            <StepCard key={step.title} step={step} index={i} total={steps.length} progress={scrollYProgress} stacking={stacking} />
          ))}
        </ol>

        <div className="mt-8 flex flex-col items-start justify-between gap-6 border-t border-zinc-200 pt-10 dark:border-zinc-800 sm:flex-row sm:items-center">
          <div>
            <p className="text-xl font-semibold tracking-tight">Start with your resume. It is free.</p>
            <p className="mt-1 text-base text-zinc-600 dark:text-zinc-400">No card needed to build, check your ATS score and export a PDF.</p>
          </div>
          <Dashboard3DButton to="/register" variant="landing" size="lg" className="shrink-0">
            Create a free account
          </Dashboard3DButton>
        </div>
      </div>
    </section>
  );
}
