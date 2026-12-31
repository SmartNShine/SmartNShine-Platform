import {motion, useReducedMotion} from "framer-motion";

const EASE = [0.16, 1, 0.3, 1];

/* ---------- Small pictures of each feature ---------- */

function Waveform({reduce}) {
  const bars = [30, 58, 88, 46, 100, 70, 38, 82, 54, 94, 62, 34, 76, 48, 26];
  return (
    <div aria-hidden="true" className="flex h-20 items-center gap-1.5">
      {bars.map((height, index) => (
        <motion.span
          key={index}
          className="h-full w-2 origin-center rounded-full bg-amber-500 dark:bg-amber-400"
          initial={false}
          animate={{scaleY: reduce ? height / 100 : [height / 100, (110 - height) / 100, height / 100]}}
          transition={reduce ? {duration: 0} : {duration: 1.6, repeat: Infinity, ease: "easeInOut", delay: index * 0.07}}
        />
      ))}
    </div>
  );
}

function Keywords({reduce}) {
  const words = [["React", true], ["and", false], ["Node.js", true], ["with", false], ["REST APIs", true], ["on", false], ["AWS", true]];
  return (
    <p aria-hidden="true" className="flex flex-wrap items-center gap-x-1.5 gap-y-2 text-base">
      {words.map(([word, match], index) => (
        <span key={word} className={`relative rounded-md ${match ? "px-1.5 py-0.5 font-medium text-amber-950 dark:text-amber-50" : ""}`}>
          {match && (
            <motion.span
              className="absolute inset-0 origin-left rounded-md bg-amber-300/70 dark:bg-amber-500/40"
              initial={reduce ? false : {scaleX: 0}} whileInView={{scaleX: 1}} viewport={{once: true, amount: 0.8}}
              transition={{duration: 0.45, delay: 0.25 + index * 0.12, ease: EASE}}
            />
          )}
          <span className="relative">{word}</span>
        </span>
      ))}
    </p>
  );
}

function ResumeLines({reduce}) {
  return (
    <div aria-hidden="true" className="max-w-[260px] rounded-xl bg-white p-4 shadow-lg shadow-amber-900/10 dark:bg-zinc-900">
      <div className="h-3 w-2/5 rounded-full bg-amber-500" />
      {[92, 78, 86, 60].map((width, index) => (
        <motion.div
          key={width} className="mt-2.5 h-2 origin-left rounded-full bg-amber-900/15 dark:bg-white/20" style={{width: `${width}%`}}
          initial={reduce ? false : {scaleX: 0}} whileInView={{scaleX: 1}} viewport={{once: true, amount: 0.8}}
          transition={{duration: 0.6, delay: 0.15 + index * 0.1, ease: EASE}}
        />
      ))}
    </div>
  );
}

function PortfolioTiles({reduce}) {
  const tiles = ["col-span-2 bg-emerald-500", "bg-emerald-300 dark:bg-emerald-700", "bg-amber-400 dark:bg-amber-500", "col-span-2 bg-amber-300 dark:bg-amber-500"];
  return (
    <div aria-hidden="true" className="grid h-24 max-w-[260px] grid-cols-3 gap-2">
      {tiles.map((tile, index) => (
        <motion.div
          key={tile} className={`rounded-lg ${tile}`}
          initial={reduce ? false : {opacity: 0, scale: 0.7}} whileInView={{opacity: 1, scale: 1}} viewport={{once: true, amount: 0.6}}
          transition={{type: "spring", stiffness: 220, damping: 16, delay: 0.1 + index * 0.09}}
        />
      ))}
    </div>
  );
}

const CARDS = [
  {
    key: "interviewsPerMonth", one: "AI mock interview", many: "AI mock interviews", Picture: Waveform, span: "lg:col-span-7",
    text: "Speak your answers, get follow-up questions, then read a report on what to fix.",
    tone: "bg-[#f1e9ff] border-amber-200 dark:bg-[#1c1530] dark:border-amber-900/60", number: "text-amber-800 dark:text-amber-300",
  },
  {
    key: "atsScansPerMonth", one: "job description analysis", many: "job description analyses", Picture: Keywords, span: "lg:col-span-5",
    text: "Paste a job post and see which of its keywords your resume is missing.",
    tone: "bg-[#e4f1ff] border-amber-200 dark:bg-[#0e1c2f] dark:border-amber-900/60", number: "text-amber-800 dark:text-amber-300",
  },
  {
    key: "resumesPerMonth", one: "new resume", many: "new resumes", Picture: ResumeLines, span: "lg:col-span-5",
    text: "Use any template, including the premium ones.",
    tone: "bg-[#fff3d9] border-amber-200 dark:bg-[#271c08] dark:border-amber-900/60", number: "text-amber-700 dark:text-amber-300",
  },
  {
    key: "livePortfolios", one: "live portfolio website", many: "live portfolio websites", Picture: PortfolioTiles, span: "lg:col-span-7",
    text: "Publish your projects on a link you can put on your resume.",
    tone: "bg-[#e2f9ec] border-emerald-200 dark:bg-[#0c2418] dark:border-emerald-900/60", number: "text-emerald-700 dark:text-emerald-300",
  },
];
const EXTRAS = {
  aiGenerationsPerMonth: "AI writing requests",
  resumeDownloadsPerMonth: "resume downloads",
  aiResumeExtractionsPerDay: "resume file imports",
};

/** What the offer includes, with this campaign's real limits. A feature capped at 0 isn't shown. */
export default function OfferBenefits({limits, durationDays}) {
  const reduce = useReducedMotion();
  const byKey = Object.fromEntries(limits.map((limit) => [limit.key, limit]));
  const extras = Object.entries(EXTRAS).filter(([key]) => byKey[key] && byKey[key].value !== 0)
    .map(([key, label]) => `${byKey[key].value ?? "Unlimited"} ${label}${byKey[key].per && byKey[key].value !== null ? ` a ${byKey[key].per}` : ""}`);

  return (
    <section aria-labelledby="offer-benefits" className="space-y-8">
      <div className="max-w-2xl space-y-3">
        <h2 id="offer-benefits" className="text-3xl font-normal tracking-tight sm:text-4xl">What you can do with it</h2>
        <p className="text-base text-zinc-600 dark:text-zinc-400 sm:text-lg">
          {limits.some(({per}) => per === "month")
            ? `These are the limits of this offer. Monthly ones start again each month for all ${durationDays} days.`
            : `This is what you get in total for your ${durationDays} days.`}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {CARDS.filter(({key}) => byKey[key] && byKey[key].value !== 0).map(({key, one, many, text, tone, number, span, Picture}, index) => {
          const {value, per} = byKey[key];
          return (
            <motion.article
              key={key}
              initial={reduce ? false : {opacity: 0, y: 34}} whileInView={{opacity: 1, y: 0}} viewport={{once: true, amount: 0.25}}
              transition={{duration: 0.6, delay: (index % 2) * 0.08, ease: EASE}}
              className={`flex min-w-0 flex-col justify-between gap-8 rounded-3xl border p-6 text-zinc-900 dark:text-zinc-100 sm:p-8 ${tone} ${span}`}
            >
              <Picture reduce={reduce} />
              <div>
                <h3 className="flex flex-wrap items-baseline gap-x-3 text-xl sm:text-2xl">
                  <span className={`text-6xl font-semibold leading-none tracking-tight tabular-nums sm:text-7xl ${value === null ? "!text-4xl sm:!text-5xl" : ""} ${number}`}>
                    {value ?? "Unlimited"}
                  </span>
                  <span>{value === 1 ? one : many}{per && value !== null ? ` a ${per}` : ""}</span>
                </h3>
                <p className="mt-3 max-w-md text-base leading-relaxed text-zinc-700 dark:text-zinc-300">{text}</p>
              </div>
            </motion.article>
          );
        })}
      </div>
      {extras.length > 0 && (
        <p className="text-base text-zinc-600 dark:text-zinc-400">
          Also included: {new Intl.ListFormat("en", {type: "conjunction"}).format(extras).replace("Unlimited", "unlimited")}.
        </p>
      )}
    </section>
  );
}
