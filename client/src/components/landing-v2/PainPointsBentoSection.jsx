import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  motion,
  AnimatePresence,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { Mic, Square } from "lucide-react";
import Dashboard3DButton from "@/components/dashboard/Dashboard3DButton";

// One workflow, told as four stacked colour cards: build → tailor → publish → practise.
// Each card leads with what SmartNShine does and runs a live demo once it scrolls into view.

const EASE = [0.16, 1, 0.3, 1];

const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current";

/* ---------- Card colours: the same pastel families as the bento section below ---------- */

const palettes = {
  amber: {
    card: "bg-[#fffaf0]/80 border-amber-200/70 shadow-xl shadow-amber-100/70 dark:bg-[#21180a]/90 dark:border-amber-900/40 dark:shadow-amber-950/20",
    panel: "bg-amber-50/70 border border-amber-200/60 dark:bg-white/[0.03] dark:border-amber-900/40",
    tile: "bg-white border border-amber-200/80 dark:bg-zinc-900 dark:border-amber-800/50",
    accent: "text-amber-600 dark:text-amber-400",
    pill: "bg-amber-500",
    pillText: "text-black",
    button: "bg-amber-500 text-black hover:bg-amber-400 active:bg-amber-600",
    link: "decoration-amber-500",
    mark: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-100",
    scan: "via-amber-500",
    bar: "bg-amber-500",
  },
  blue: {
    card: "bg-[#f0f8ff]/80 border-blue-200/70 shadow-xl shadow-blue-100/70 dark:bg-[#0e1c2b]/90 dark:border-blue-900/40 dark:shadow-blue-950/20",
    panel: "bg-blue-50/70 border border-blue-200/60 dark:bg-white/[0.03] dark:border-blue-900/40",
    tile: "bg-white border border-blue-200/80 dark:bg-zinc-900 dark:border-blue-800/50",
    accent: "text-blue-600 dark:text-blue-400",
    pill: "bg-blue-600",
    pillText: "text-white",
    button: "bg-blue-600 text-white hover:bg-blue-500 active:bg-blue-700",
    link: "decoration-blue-500",
    mark: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-100",
    scan: "via-blue-500",
    bar: "bg-blue-500",
  },
  emerald: {
    card: "bg-[#f1fbf5]/80 border-emerald-200/70 shadow-xl shadow-emerald-100/70 dark:bg-[#0e2417]/90 dark:border-emerald-900/40 dark:shadow-emerald-950/20",
    panel: "bg-emerald-50/70 border border-emerald-200/60 dark:bg-white/[0.03] dark:border-emerald-900/40",
    tile: "bg-white border border-emerald-200/80 dark:bg-zinc-900 dark:border-emerald-800/50",
    accent: "text-emerald-600 dark:text-emerald-400",
    pill: "bg-emerald-600",
    pillText: "text-white",
    button: "bg-emerald-600 text-white hover:bg-emerald-500 active:bg-emerald-700",
    link: "decoration-emerald-500",
    mark: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-100",
    scan: "via-emerald-500",
    bar: "bg-emerald-500",
  },
  purple: {
    card: "bg-[#f6f1ff]/80 border-purple-200/70 shadow-xl shadow-purple-100/70 dark:bg-[#181324]/90 dark:border-purple-900/40 dark:shadow-purple-950/20",
    panel: "bg-purple-50/70 border border-purple-200/60 dark:bg-white/[0.03] dark:border-purple-900/40",
    tile: "bg-white border border-purple-200/80 dark:bg-zinc-900 dark:border-purple-800/50",
    accent: "text-purple-600 dark:text-purple-400",
    pill: "bg-purple-600",
    pillText: "text-white",
    button: "bg-purple-600 text-white hover:bg-purple-500 active:bg-purple-700",
    link: "decoration-purple-500",
    mark: "bg-purple-100 text-purple-900 dark:bg-purple-500/20 dark:text-purple-100",
    scan: "via-purple-500",
    bar: "bg-purple-500",
  },
};

/* ---------- Shared bits ---------- */

// Cycles through `count` states while the demo is on screen; stops for good once the visitor takes over.
function useAutoCycle(count, ms, active) {
  const [index, setIndex] = useState(0);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!active || manual) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), ms);
    return () => clearInterval(id);
  }, [active, manual, count, ms]);
  const choose = (i) => {
    setManual(true);
    setIndex(i);
  };
  return [index, choose];
}

function useDemoActive() {
  const ref = useRef(null);
  const inView = useInView(ref, { amount: 0.45 });
  const reduce = useReducedMotion();
  return [ref, inView && !reduce, reduce];
}

function Segmented({ options, value, onChange, palette, label, groupId }) {
  return (
    <div className="inline-flex self-start rounded-xl bg-black/[0.06] p-1 dark:bg-white/[0.07]" role="group" aria-label={label}>
      {options.map(({ key, label: text }) => {
        const active = value === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(key)}
            className={`relative rounded-lg px-3 py-1.5 text-sm cursor-pointer transition-colors ${focusRing} ${
              active ? palette.pillText : "text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
            }`}
          >
            {active && (
              <motion.span
                layoutId={`${groupId}-pill`}
                className={`absolute inset-0 rounded-lg shadow-sm ${palette.pill}`}
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className="relative">{text}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Demo 1: build ---------- */

const atsFields = [
  ["name", "Priya Sharma"],
  ["location", "Pune"],
  ["title", "Software Engineer"],
  ["dates", "2023 to present"],
  ["skills", "node.js, postgresql, redis, kafka, aws"],
];

function BuildPreview({ palette }) {
  const [ref, active, reduce] = useDemoActive();
  const views = ["recruiter", "ats"];
  const [i, choose] = useAutoCycle(2, 3800, active);
  const view = views[i];

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <Segmented
        groupId="build"
        label="Resume view"
        palette={palette}
        value={view}
        onChange={(k) => choose(views.indexOf(k))}
        options={[
          { key: "recruiter", label: "What a recruiter sees" },
          { key: "ats", label: "What the ATS reads" },
        ]}
      />

      <div className={`relative min-h-[236px] overflow-hidden rounded-xl p-5 shadow-sm ${palette.tile}`}>
        <AnimatePresence mode="wait" initial={false}>
          {view === "recruiter" ? (
            <motion.div
              key="recruiter"
              initial={reduce ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: 16 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="space-y-3 text-zinc-900 dark:text-zinc-100"
            >
              <div>
                <p className="text-lg font-semibold">Priya Sharma</p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">Backend engineer, Pune</p>
              </div>
              <div className="space-y-1 border-t border-black/10 pt-3 dark:border-white/10">
                <p className="text-sm font-semibold">Experience</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Software Engineer, Fintech startup, 2023 to now</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Moved payment reconciliation from a nightly batch to a live queue.</p>
              </div>
              <div className="space-y-1 border-t border-black/10 pt-3 dark:border-white/10">
                <p className="text-sm font-semibold">Skills</p>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">Node.js, PostgreSQL, Redis, Kafka, AWS</p>
              </div>
            </motion.div>
          ) : (
            <motion.div key="ats" initial={false} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {!reduce && (
                <motion.div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 h-12 bg-gradient-to-b from-transparent ${palette.scan} to-transparent opacity-30`}
                  initial={{ y: "-60px" }}
                  animate={{ y: "260px" }}
                  transition={{ duration: 1.1, ease: "easeInOut" }}
                />
              )}
              <dl className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)] gap-x-4 gap-y-3 font-mono text-[13px] text-zinc-800 dark:text-zinc-200">
                {atsFields.map(([k, v], n) => (
                  <motion.div
                    key={k}
                    className="contents"
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: reduce ? 0 : 0.15 + n * 0.16 }}
                  >
                    <dt className="text-zinc-500">{k}</dt>
                    <dd>
                      <span className={`-mx-1 inline-block rounded px-1 ${palette.mark}`}>{v}</span>
                    </dd>
                  </motion.div>
                ))}
              </dl>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <p className="text-sm text-slate-600 dark:text-zinc-400">
        Same resume, read two ways. Every field lands where the parser expects it.
      </p>
    </div>
  );
}

/* ---------- Demo 2: tailor ---------- */

const jdParts = [
  "Senior backend engineer. ",
  { m: "Event-driven systems" },
  ", ",
  { m: "Kafka" },
  ", ",
  { m: "owning services end to end" },
  ", ",
  { m: "mentoring juniors" },
  ".",
];

const tailoredParts = [
  { m: "Owned" },
  " the payments reconciliation service ",
  { m: "end to end" },
  ", moved it onto ",
  { m: "Kafka events" },
  ", and ",
  { m: "mentored" },
  " two new engineers through their first releases.",
];

const toWords = (parts) =>
  parts.flatMap((p) => {
    const text = typeof p === "string" ? p : p.m;
    const marked = typeof p !== "string";
    return text.split(/(\s+)/).filter(Boolean).map((w) => ({ w, marked }));
  });

const tailoredWords = toWords(tailoredParts);

function TailorPreview({ palette }) {
  const [ref, active, reduce] = useDemoActive();
  const [i, choose] = useAutoCycle(2, 4200, active);
  const tailored = i === 1;

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <div className={`rounded-xl p-4 shadow-sm ${palette.tile}`}>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Job description you pasted</p>
        <p className="mt-1 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
          {jdParts.map((p, n) =>
            typeof p === "string" ? (
              <span key={n}>{p}</span>
            ) : (
              <span
                key={n}
                className={`-mx-0.5 rounded px-0.5 transition-colors duration-500 ${tailored ? palette.mark : "bg-transparent"}`}
              >
                {p.m}
              </span>
            )
          )}
        </p>
      </div>

      <div className={`min-h-[132px] rounded-xl p-4 shadow-sm ${palette.tile}`} aria-live="polite">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{tailored ? "Tailored bullet" : "Your bullet"}</p>
        <AnimatePresence mode="wait" initial={false}>
          {tailored ? (
            <motion.p key="after" className="mt-1 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100" exit={{ opacity: 0 }}>
              {tailoredWords.map(({ w, marked }, n) => (
                <motion.span
                  key={n}
                  className={marked ? palette.mark : undefined}
                  initial={reduce ? false : { opacity: 0, y: 6, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ delay: reduce ? 0 : n * 0.025, duration: 0.3, ease: EASE }}
                  style={{ display: "inline-block", whiteSpace: "pre" }}
                >
                  {w}
                </motion.span>
              ))}
            </motion.p>
          ) : (
            <motion.p
              key="before"
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-1 text-[15px] leading-relaxed text-zinc-500 dark:text-zinc-400"
            >
              Worked on the payments backend and helped new team members.
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <motion.button
          type="button"
          whileTap={reduce ? undefined : { scale: 0.96 }}
          onClick={() => choose(tailored ? 0 : 1)}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${palette.button} ${focusRing}`}
        >
          {tailored ? "Show my original" : "Tailor to this job"}
        </motion.button>
        <span className="text-sm text-slate-600 dark:text-zinc-400">You review every change before it is saved.</span>
      </div>
    </div>
  );
}

/* ---------- Demo 3: publish ---------- */

const portfolioThemes = {
  editorial: { label: "Editorial", bg: "#f6f1e7", fg: "#1d1a16", muted: "#6b6256", accent: "#b4532a", name: "font-serif text-2xl" },
  terminal: { label: "Terminal", bg: "#0d1117", fg: "#e6edf3", muted: "#8b949e", accent: "#3fb950", name: "font-mono text-xl" },
  minimal: { label: "Minimal", bg: "#ffffff", fg: "#18181b", muted: "#71717a", accent: "#0d9488", name: "text-2xl font-semibold tracking-tight" },
};
const themeKeys = Object.keys(portfolioThemes);

function PublishPreview({ palette }) {
  const [ref, active, reduce] = useDemoActive();
  const [i, choose] = useAutoCycle(themeKeys.length, 2800, active);
  const key = themeKeys[i];
  const t = portfolioThemes[key];
  const dur = reduce ? 0 : 0.6;

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <Segmented
        groupId="publish"
        label="Portfolio theme"
        palette={palette}
        value={key}
        onChange={(k) => choose(themeKeys.indexOf(k))}
        options={themeKeys.map((k) => ({ key: k, label: portfolioThemes[k].label }))}
      />

      <motion.div
        className="space-y-4 rounded-xl p-6 shadow-lg"
        initial={false}
        animate={{ backgroundColor: t.bg, color: t.fg }}
        transition={{ duration: dur, ease: EASE }}
      >
        <motion.p className="text-sm" initial={false} animate={{ color: t.muted }} transition={{ duration: dur }}>
          smartnshine.in/u/priya-sharma
        </motion.p>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={key}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <p className={t.name}>Priya Sharma</p>
            <p className="mt-1 text-sm" style={{ color: t.muted }}>
              Backend engineer building payment systems that reconcile themselves.
            </p>
          </motion.div>
        </AnimatePresence>
        <div className="grid grid-cols-2 gap-4 text-sm">
          {[
            ["ledger-stream", "Kafka consumer for live reconciliation"],
            ["rate-guard", "Redis rate limiter for Express"],
          ].map(([name, desc]) => (
            <div key={name}>
              <motion.p className="font-semibold" initial={false} animate={{ color: t.accent }} transition={{ duration: dur }}>
                {name}
              </motion.p>
              <motion.p initial={false} animate={{ color: t.muted }} transition={{ duration: dur }}>
                {desc}
              </motion.p>
            </div>
          ))}
        </div>
      </motion.div>

      <p className="text-sm text-slate-600 dark:text-zinc-400">
        Built from your resume and GitHub. Switch the look any time; the link stays the same.
      </p>
    </div>
  );
}

/* ---------- Demo 4: practise ---------- */

const feedback = [
  { label: "Relevance", level: 0.86 },
  { label: "Technical accuracy", level: 0.78 },
  { label: "Clarity", level: 0.9 },
  { label: "Confidence", level: 0.7 },
  { label: "Role fit", level: 0.6 },
];
const bars = Array.from({ length: 32 }, (_, n) => 0.35 + ((n * 37) % 11) / 16);
const practiceStates = ["idle", "answering", "done"];

function PracticePreview({ palette }) {
  const [ref, active, reduce] = useDemoActive();
  const [i, choose] = useAutoCycle(3, 3200, active);
  const state = practiceStates[i];

  return (
    <div ref={ref} className="flex flex-col gap-4">
      <div className={`rounded-xl p-4 shadow-sm ${palette.tile}`}>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Interviewer</p>
        <p className="mt-1 text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100">
          Tell me about a time a payment was processed twice. How did you stop it happening again?
        </p>
      </div>

      <div className={`flex min-h-[176px] flex-col justify-center rounded-xl p-4 shadow-sm ${palette.tile}`} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {state === "answering" && (
            <motion.div key="wave" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
              <div className="flex h-16 items-center justify-center gap-[3px]" aria-hidden="true">
                {bars.map((h, n) => (
                  <motion.span
                    key={n}
                    className={`h-full w-1.5 origin-center rounded-full ${palette.bar}`}
                    initial={{ scaleY: reduce ? h * 0.6 : 0.15 }}
                    animate={reduce ? { scaleY: h * 0.6 } : { scaleY: [0.15, h, 0.3, h * 0.8, 0.15] }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { duration: 1.1 + (n % 5) * 0.12, repeat: Infinity, ease: "easeInOut", delay: (n % 7) * 0.05 }
                    }
                  />
                ))}
              </div>
              <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">Listening. Answer out loud, the way you would in the room.</p>
            </motion.div>
          )}
          {state === "done" && (
            <motion.dl key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-2.5 text-sm">
              {feedback.map(({ label, level }, n) => (
                <div key={label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-4">
                  <dt className="font-medium text-zinc-900 dark:text-zinc-100">{label}</dt>
                  <dd className="h-2 overflow-hidden rounded-full bg-black/[0.07] dark:bg-white/10">
                    <motion.span
                      className={`block h-full origin-left rounded-full ${palette.bar}`}
                      initial={reduce ? false : { scaleX: 0 }}
                      animate={{ scaleX: level }}
                      style={reduce ? { scaleX: level } : undefined}
                      transition={{ delay: reduce ? 0 : 0.1 + n * 0.12, duration: 0.7, ease: EASE }}
                    />
                  </dd>
                </div>
              ))}
            </motion.dl>
          )}
          {state === "idle" && (
            <motion.p key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-zinc-600 dark:text-zinc-400">
              Answer by voice. After every answer you see how it landed on five things interviewers listen for.
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <motion.button
          type="button"
          whileTap={reduce ? undefined : { scale: 0.96 }}
          onClick={() => choose((i + 1) % 3)}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${palette.button} ${focusRing}`}
        >
          {state === "answering" ? <Square className="h-4 w-4" aria-hidden="true" /> : <Mic className="h-4 w-4" aria-hidden="true" />}
          {state === "idle" ? "Start answering" : state === "answering" ? "Finish answer" : "Try again"}
        </motion.button>
      </div>
    </div>
  );
}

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
    link: { to: "/ats-analyzer", label: "Check a resume against a job" },
    palette: palettes.blue,
    Preview: TailorPreview,
  },
  {
    lead: "Publish it", title: "as a live portfolio.",
    body: "Turn the same resume and your GitHub into a hosted portfolio with its own link, ready for applications and your bio.",
    link: { to: "/portfolio/new", label: "Create your portfolio" },
    palette: palettes.emerald,
    Preview: PublishPreview,
  },
  {
    lead: "Practise the interview", title: "out loud.",
    body: "Run a mock interview by voice for the role you applied to, and see where each answer was strong and where to tighten it.",
    link: { to: "/interview/preview", label: "Try a mock interview" },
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
