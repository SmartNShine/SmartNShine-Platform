import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence, useInView, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, UserRound } from "lucide-react";
import { InterviewerOrb } from "@/components/interview/InterviewerOrb";
import { INTERVIEWER_VOICES, INTERVIEW_LANGUAGES } from "@/components/interview/constants";

// Flagship section: the AI interview, explained as one tabbed explorer.
// One white stage, one amber accent, a dense visual per tab. Every capability named here exists.

const EASE = [0.16, 1, 0.3, 1];
const TAB_MS = 5200;
const focusRing =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500";

const interviewer = INTERVIEWER_VOICES.shubh;
const indianLanguages = INTERVIEW_LANGUAGES.filter((l) => !["unknown", "en-IN"].includes(l.code));

// Shared surfaces inside the stage
const surface = "rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900";
const muted = "text-slate-500 dark:text-zinc-400";
const strong = "text-slate-900 dark:text-white";

function reveal(reduce, delay = 0, from = { opacity: 0, y: 8 }) {
  return reduce
    ? { initial: false, animate: { opacity: 1, y: 0, x: 0 } }
    : { initial: from, animate: { opacity: 1, y: 0, x: 0 }, transition: { delay, duration: 0.35, ease: EASE } };
}

function Words({ text, reduce, start = 0, step = 0.03, className = "" }) {
  return (
    <span className={className}>
      {text.split(" ").map((w, n) => (
        <motion.span
          key={n}
          className="inline-block whitespace-pre"
          initial={reduce ? false : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce ? 0 : start + n * step, duration: 0.2 }}
        >
          {w + " "}
        </motion.span>
      ))}
    </span>
  );
}

function Bars({ items, reduce, start = 0 }) {
  return (
    <dl className="space-y-2.5 text-sm">
      {items.map(({ label, level }, n) => (
        <div key={label} className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] items-center gap-3">
          <dt className="text-slate-700 dark:text-zinc-300">{label}</dt>
          <dd className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
            <motion.span
              className="block h-full origin-left rounded-full bg-amber-500"
              initial={reduce ? false : { scaleX: 0 }}
              animate={{ scaleX: level }}
              style={reduce ? { scaleX: level } : undefined}
              transition={{ delay: reduce ? 0 : start + n * 0.08, duration: 0.6, ease: EASE }}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------------- Tab visuals ---------------- */

const INTERVIEW_TYPES = ["Resume-based", "Job description", "Technical", "Behavioral", "Mixed"];
const LEVELS = ["Fresher", "Junior", "Mid", "Senior", "Lead"];

function SetupVisual({ reduce }) {
  return (
    <div className={`${surface} space-y-5 p-5`}>
      <motion.div {...reveal(reduce, 0)}>
        <p className={`text-sm ${muted}`}>Role</p>
        <p className={`mt-1 rounded-xl border border-slate-200 px-3 py-2 text-[15px] dark:border-zinc-700 ${strong}`}>
          <Words text="Backend engineer" reduce={reduce} start={0.1} step={0.12} />
        </p>
      </motion.div>
      <motion.div {...reveal(reduce, 0.25)}>
        <p className={`text-sm ${muted}`}>Interview type</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {INTERVIEW_TYPES.map((t, n) => (
            <motion.span
              key={t}
              {...reveal(reduce, 0.3 + n * 0.06)}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                n === 0
                  ? "border-amber-500 bg-amber-500 font-medium text-black"
                  : "border-slate-200 text-slate-700 dark:border-zinc-700 dark:text-zinc-300"
              }`}
            >
              {t}
            </motion.span>
          ))}
        </div>
      </motion.div>
      <motion.div {...reveal(reduce, 0.7)} className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div>
          <p className={`text-sm ${muted}`}>Level</p>
          <div className="mt-2 flex rounded-xl border border-slate-200 p-1 text-[13px] dark:border-zinc-700">
            {LEVELS.map((l, n) => (
              <span
                key={l}
                className={`flex-1 rounded-lg px-1 py-1 text-center ${n === 2 ? "bg-slate-900 text-white dark:bg-white dark:text-black" : muted}`}
              >
                {l}
              </span>
            ))}
          </div>
        </div>
        <div>
          <p className={`text-sm ${muted}`}>Answer language</p>
          <p className={`mt-2 flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-zinc-700 ${strong}`}>
            Auto-detect <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </p>
        </div>
      </motion.div>
    </div>
  );
}

const QUESTION = "Tell me about a time a payment was processed twice. How did you stop it happening again?";
const ANSWER = "Ek webhook retry do baar chala, toh maine har charge par idempotency key lagayi aur ledger write se pehle check kiya.";
const WAVE = Array.from({ length: 30 }, (_, n) => 0.3 + ((n * 29) % 13) / 17);

function AskAnswerVisual({ reduce }) {
  const [listening, setListening] = useState(reduce);
  useEffect(() => {
    if (reduce) return undefined;
    const id = setTimeout(() => setListening(true), 1700);
    return () => clearTimeout(id);
  }, [reduce]);
  return (
    <div className="space-y-3">
      <div className={`${surface} flex gap-4 p-4`}>
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-slate-900">
          <InterviewerOrb size={48} state={listening ? "listening" : "speaking"} label={`${interviewer.name}, the AI interviewer`} />
        </span>
        <div className="min-w-0">
          <p className="text-sm">
            <span className={`font-semibold ${strong}`}>{interviewer.name}</span>
            <span className={muted}>, {interviewer.title}</span>
          </p>
          <p className={`mt-1 text-[15px] leading-relaxed ${strong}`}>
            <Words text={QUESTION} reduce={reduce} step={0.035} />
          </p>
        </div>
      </div>

      <div className={`${surface} min-h-[150px] p-4`}>
        {listening ? (
          <motion.div {...reveal(reduce, 0)} className="space-y-3">
            <div className="flex h-10 items-center gap-[3px]" aria-hidden="true">
              {WAVE.map((h, n) => (
                <motion.span
                  key={n}
                  className="h-full w-1 origin-center rounded-full bg-amber-500"
                  initial={{ scaleY: reduce ? h * 0.6 : 0.15 }}
                  animate={reduce ? { scaleY: h * 0.6 } : { scaleY: [0.15, h, 0.35, h * 0.85, 0.15] }}
                  transition={
                    reduce ? { duration: 0 } : { duration: 0.9 + (n % 6) * 0.1, repeat: Infinity, ease: "easeInOut", delay: (n % 8) * 0.04 }
                  }
                />
              ))}
            </div>
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1">Hindi and English detected</span>
            </p>
            <p className={`text-[15px] leading-relaxed ${strong}`}>
              <Words text={ANSWER} reduce={reduce} start={0.1} step={0.06} />
            </p>
          </motion.div>
        ) : (
          <p className={`text-sm ${muted}`}>Your mic opens after a short think time.</p>
        )}
      </div>
    </div>
  );
}

const THREAD = [
  { text: "How did you handle the failed payments?", me: false },
  { text: "We added retries.", me: true },
  { text: "Retries can charge a customer twice. How did you prevent that?", me: false, follow: true },
  { text: "An idempotency key on each charge, checked before the ledger write.", me: true },
  { text: "And if that check itself times out?", me: false, follow: true },
];

function FollowUpVisual({ reduce }) {
  return (
    <div className="space-y-2.5">
      {THREAD.map((l, n) => (
        <motion.div
          key={n}
          {...reveal(reduce, n * 0.45, { opacity: 0, y: 10 })}
          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
            l.me ? "ml-auto bg-slate-900 text-white dark:bg-white dark:text-black" : `${surface} ${strong}`
          }`}
        >
          {l.follow && <span className="mb-0.5 block text-xs font-medium text-amber-700 dark:text-amber-400">Follow-up</span>}
          {l.text}
        </motion.div>
      ))}
    </div>
  );
}

const SCORES = [
  { label: "Relevance", level: 0.88 },
  { label: "Technical accuracy", level: 0.8 },
  { label: "Clarity", level: 0.9 },
  { label: "Confidence", level: 0.72 },
  { label: "Role fit", level: 0.66 },
];
const STAR = [
  ["Situation", "Webhook retries double-charged customers", true],
  ["Task", "Stop duplicates without losing payments", true],
  ["Action", "Idempotency key before each ledger write", true],
  ["Result", "Missing: say what changed after the fix", false],
];

function FeedbackVisual({ reduce }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className={`${surface} p-4`}>
        <p className={`mb-3 text-sm ${muted}`}>This answer</p>
        <Bars items={SCORES} reduce={reduce} />
      </div>
      <div className={`${surface} space-y-2.5 p-4`}>
        <p className={`text-sm ${muted}`}>STAR breakdown</p>
        {STAR.map(([k, v, ok], n) => (
          <motion.div key={k} {...reveal(reduce, 0.3 + n * 0.15, { opacity: 0, x: -6 })} className="text-sm">
            <span className={`font-medium ${ok ? "text-amber-700 dark:text-amber-400" : "text-rose-600 dark:text-rose-400"}`}>{k}</span>
            <p className={ok ? "text-slate-700 dark:text-zinc-300" : "text-rose-700 dark:text-rose-300"}>{v}</p>
          </motion.div>
        ))}
      </div>
      <motion.div {...reveal(reduce, 1)} className={`${surface} p-4 sm:col-span-2`}>
        <p className={`text-sm ${muted}`}>Missed keywords</p>
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          {["retry budget", "dead-letter queue", "reconciliation job"].map((k) => (
            <span key={k} className="rounded-full bg-amber-500/15 px-3 py-1 text-amber-900 dark:text-amber-200">
              {k}
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

const AXES = ["Technical depth", "Trade-offs", "Evidence", "Problem solving", "Communication"];
const AXIS_VALUES = [0.82, 0.58, 0.7, 0.86, 0.74];

function ReportVisual({ reduce }) {
  const R = 70;
  const pt = (i, rad) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / AXES.length;
    return [100 + Math.cos(a) * rad, 95 + Math.sin(a) * rad];
  };
  const ring = (f) => AXES.map((_, i) => pt(i, R * f).join(",")).join(" ");
  const shape = AXIS_VALUES.map((v, i) => pt(i, R * v).join(",")).join(" ");
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className={`${surface} flex items-center justify-center p-3`}>
        <svg viewBox="-30 6 260 180" className="w-full max-w-[320px] overflow-visible" role="img" aria-label="Sample skills radar from an interview report">
          {[0.33, 0.66, 1].map((f) => (
            <polygon key={f} points={ring(f)} fill="none" className="stroke-slate-200 dark:stroke-zinc-700" strokeWidth="1" />
          ))}
          {AXES.map((_, i) => {
            const [x, y] = pt(i, R);
            return <line key={i} x1="100" y1="95" x2={x} y2={y} className="stroke-slate-200 dark:stroke-zinc-700" strokeWidth="1" />;
          })}
          <motion.polygon
            points={shape}
            className="fill-amber-500/25 stroke-amber-500"
            strokeWidth="2"
            style={{ transformOrigin: "100px 95px" }}
            initial={reduce ? false : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.8, ease: EASE }}
          />
          {AXES.map((label, i) => {
            const [x, y] = pt(i, R + 18);
            return (
              <text key={label} x={x} y={y} textAnchor="middle" dominantBaseline="middle" className="fill-slate-600 text-[13px] dark:fill-zinc-300">
                {label}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="space-y-3 text-sm">
        <motion.div {...reveal(reduce, 0.3)} className={`${surface} p-4`}>
          <p className={muted}>Hiring recommendation</p>
          <p className="mt-0.5 text-lg font-semibold text-emerald-700 dark:text-emerald-400">Hire</p>
        </motion.div>
        <motion.div {...reveal(reduce, 0.5)} className={`${surface} p-4`}>
          <p className={muted}>Fix on your resume</p>
          <p className={`mt-0.5 ${strong}`}>Add the scale of the payments system you owned</p>
        </motion.div>
        <motion.div {...reveal(reduce, 0.7)} className={`${surface} p-4`}>
          <p className={muted}>Study next</p>
          <p className={`mt-0.5 ${strong}`}>Distributed locks, retry budgets</p>
        </motion.div>
      </div>
    </div>
  );
}

const CHECKS = ["Face in frame", "Eyes on screen", "No phone in view", "No tab switching", "Stayed in full screen"];

function ProctorVisual({ reduce }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-2xl bg-slate-900">
        <UserRound className="h-24 w-24 text-white/15" strokeWidth={1} aria-hidden="true" />
        <motion.span
          aria-hidden="true"
          className="absolute h-32 w-28 rounded-2xl border-2 border-amber-400"
          initial={reduce ? false : { opacity: 0, scale: 1.25 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: EASE }}
        />
        {!reduce && (
          <motion.span
            aria-hidden="true"
            className="absolute inset-x-0 h-12 bg-gradient-to-b from-transparent via-amber-400/25 to-transparent"
            initial={{ y: "-60px" }}
            animate={{ y: "260px" }}
            transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.4 }}
          />
        )}
        <span className="absolute left-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-xs text-white">Camera and screen checked</span>
      </div>
      <div className={`${surface} p-4`}>
        <ul className="space-y-2.5">
          {CHECKS.map((c, n) => (
            <motion.li
              key={c}
              {...reveal(reduce, 0.2 + n * 0.15, { opacity: 0, x: -6 })}
              className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-zinc-300"
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-black">
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              </span>
              {c}
            </motion.li>
          ))}
        </ul>
        <motion.div {...reveal(reduce, 1.1)} className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm dark:border-zinc-800">
          <span className={muted}>Integrity score</span>
          <span className={`text-lg font-semibold ${strong}`}>100</span>
        </motion.div>
      </div>
    </div>
  );
}

const TABS = [
  {
    key: "setup",
    label: "Set up",
    title: "Set it up in a minute.",
    body: "Choose the role and the kind of interview: built from your resume, from a job description, technical, behavioral or a mix. Pick your level from fresher to lead.",
    Visual: SetupVisual,
  },
  {
    key: "ask",
    label: "Ask and answer",
    title: "Answer out loud, in your language.",
    body: `${interviewer.name}, your AI interviewer, asks by voice. Answer by voice or text in English or any of ${indianLanguages.length} Indian languages, and the language is detected for you.`,
    Visual: AskAnswerVisual,
  },
  {
    key: "follow",
    label: "Follow-ups",
    title: "It follows up like a real interviewer.",
    body: "A vague answer gets a sharper follow-up, and the questions get harder as you do well. There is no fixed script to memorise.",
    Visual: FollowUpVisual,
  },
  {
    key: "feedback",
    label: "Feedback",
    title: "Feedback on every answer.",
    body: "Each answer is scored on five things and broken into Situation, Task, Action and Result, with the keywords you missed and a stronger sample answer.",
    Visual: FeedbackVisual,
  },
  {
    key: "report",
    label: "Report",
    title: "A report you can act on.",
    body: "An overall score, a hiring recommendation, a skills radar, fixes for your resume and a study plan for what to learn next.",
    Visual: ReportVisual,
  },
  {
    key: "proctor",
    label: "Proctoring",
    title: "Proctored, so the score means something.",
    body: "Camera and screen checks flag phones, looking away, tab switches and leaving full screen. Colleges can assign interviews to whole batches.",
    Visual: ProctorVisual,
  },
];

export default function AIInterviewShowcase() {
  const reduce = useReducedMotion();
  const stageRef = useRef(null);
  const inView = useInView(stageRef, { amount: 0.4 });
  const [tab, setTab] = useState(0);
  const [manual, setManual] = useState(false);
  const autoplay = inView && !manual && !reduce;
  const current = TABS[tab];
  const Visual = current.Visual;

  useEffect(() => {
    if (!autoplay) return undefined;
    const id = setTimeout(() => setTab((t) => (t + 1) % TABS.length), TAB_MS);
    return () => clearTimeout(id);
  }, [autoplay, tab]);

  const choose = (i) => {
    setManual(true);
    setTab(i);
  };

  return (
    <section
      id="ai-interview"
      aria-labelledby="ai-interview-heading"
      className="relative overflow-x-clip bg-[#faf9f6] px-4 py-24 font-scoutie text-slate-900 dark:bg-[#07080c] dark:text-zinc-100 sm:px-8 sm:py-28 lg:px-14"
    >
      <div className="mx-auto max-w-6xl space-y-12">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 35 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.7, ease: EASE }}
          className="mx-auto max-w-3xl space-y-4 text-center"
        >
          <h2 id="ai-interview-heading" className="text-3xl font-normal leading-tight tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
            Rehearse the interview <span className="font-light text-slate-400 dark:text-zinc-500">before the one that counts.</span>
          </h2>
          <p className="text-base font-light leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-lg">
            An AI interviewer that asks, listens, follows up and scores every answer.
          </p>
        </motion.div>

        <div ref={stageRef}>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="tablist" aria-label="How the AI interview works">
            <div className="flex min-w-max gap-1 sm:grid sm:min-w-0 sm:grid-cols-6">
              {TABS.map((t, i) => {
                const active = i === tab;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    id={`ai-tab-${t.key}`}
                    aria-selected={active}
                    aria-controls="ai-tab-panel"
                    onClick={() => choose(i)}
                    className={`group px-3 pb-3 pt-1 text-left cursor-pointer ${focusRing}`}
                  >
                    <span
                      className={`block text-sm transition-colors ${
                        active
                          ? "font-medium text-slate-900 dark:text-white"
                          : "text-slate-500 group-hover:text-slate-800 dark:text-zinc-500 dark:group-hover:text-zinc-200"
                      }`}
                    >
                      {t.label}
                    </span>
                    <span className="mt-2 block h-[3px] overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-800">
                      {active && (
                        <motion.span
                          key={`${t.key}-${autoplay}`}
                          className="block h-full origin-left rounded-full bg-amber-500"
                          initial={{ scaleX: autoplay ? 0 : 1 }}
                          animate={{ scaleX: 1 }}
                          transition={{ duration: autoplay ? TAB_MS / 1000 : 0, ease: "linear" }}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            id="ai-tab-panel"
            role="tabpanel"
            aria-labelledby={`ai-tab-${current.key}`}
            className="mt-4 grid grid-cols-1 gap-8 rounded-[32px] border border-slate-200 bg-white p-6 shadow-[0_30px_80px_-40px_rgba(15,23,42,0.25)] dark:border-zinc-800 dark:bg-zinc-950 sm:p-9 lg:grid-cols-12 lg:gap-10"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`text-${current.key}`}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.3, ease: EASE }}
                className="flex flex-col justify-center lg:col-span-5"
              >
                <h3 className="text-2xl font-normal leading-snug tracking-tight text-slate-900 dark:text-white sm:text-3xl">{current.title}</h3>
                <p className="mt-4 text-base font-light leading-relaxed text-slate-600 dark:text-zinc-400">{current.body}</p>
              </motion.div>
            </AnimatePresence>
            <div className="flex items-center rounded-3xl bg-slate-50 p-4 dark:bg-zinc-900/50 sm:p-5 lg:col-span-7 lg:min-h-[470px]">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`visual-${current.key}`}
                  initial={reduce ? false : { opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.25, ease: EASE }}
                  className="w-full"
                >
                  <Visual reduce={reduce} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="flex justify-center">
          <Link
            to="/interview"
            className={`inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 px-6 py-3.5 text-sm font-extrabold text-black shadow-lg shadow-amber-500/25 transition-colors hover:from-amber-300 hover:to-yellow-400 ${focusRing}`}
          >
            Start a mock interview
          </Link>
        </div>
      </div>
    </section>
  );
}
