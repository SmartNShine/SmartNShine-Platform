import { Link } from "react-router-dom";
import PropTypes from "prop-types";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronDown } from "lucide-react";
import SEO from "@/components/common/SEO";
import SaleBanner from "@/components/common/SaleBanner";
import Footer from "@/components/layout/Footer";
import LandingNavbar from "@/components/landing-v2/LandingNavbar";
import {
  EASE,
  focusRing,
  palettes,
  BuildPreview,
  TailorPreview,
  PublishPreview,
  PracticePreview,
} from "@/components/landing-v2/workflowPreviews";
import { FEATURE_PAGES, SITE, featurePage, featurePageSchema } from "@/content/featurePages";
import { useAuth } from "@/context/AuthContext";

const PREVIEWS = { BuildPreview, TailorPreview, PublishPreview, PracticePreview };

const HERO_WASH = {
  amber: "from-amber-200/70 dark:from-amber-500/20",
  blue: "from-blue-200/70 dark:from-blue-500/20",
  emerald: "from-emerald-200/70 dark:from-emerald-500/20",
  purple: "from-purple-200/70 dark:from-purple-500/20",
};

const heading = "text-3xl font-normal leading-tight tracking-tight sm:text-4xl";
const copy = "font-light leading-relaxed text-slate-600 dark:text-zinc-400";

function Reveal({ delay = 0, className, children }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.6, delay, ease: EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

Reveal.propTypes = { delay: PropTypes.number, className: PropTypes.string, children: PropTypes.node };

/** Public page for one product, so visitors and search engines see what it does without signing in. */
export default function FeaturePage({ path }) {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  const page = featurePage(path);
  const palette = palettes[page.palette];
  const Preview = PREVIEWS[page.preview];

  // The tools themselves need an account. New visitors sign up and land on the tool.
  const start =
    user || page.cta.open
      ? { to: page.cta.to }
      : { to: "/register", state: { from: { pathname: page.cta.to }, message: "Create your free account to continue." } };

  const startButton = (
    <Link
      {...start}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base font-semibold shadow-lg transition active:scale-95 ${palette.button} ${focusRing}`}
    >
      {page.cta.label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-[#faf9f6] font-scoutie text-slate-900 dark:bg-[#07080c] dark:text-zinc-100">
      <SEO title={page.title} description={page.description} url={`${SITE}${page.path}`} structuredData={featurePageSchema(page)} />
      <SaleBanner />
      <LandingNavbar />

      <main>
        <section className="relative px-4 pb-20 pt-28 sm:px-6 sm:pb-28 sm:pt-40 lg:px-8">
          <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-gradient-to-b to-transparent ${HERO_WASH[page.palette]}`} />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <motion.div
              className="min-w-0 lg:col-span-6"
              initial={reduce ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              <h1 className="text-4xl font-normal leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                <span className={`block font-semibold ${palette.accent}`}>{page.heading[0]}</span> {page.heading[1]}
              </h1>
              <p className={`mt-6 max-w-xl text-lg ${copy}`}>{page.intro}</p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                {startButton}
                <Link
                  to={page.secondary.to}
                  className={`self-start rounded text-base font-semibold underline decoration-2 underline-offset-4 sm:self-auto ${palette.link} ${focusRing}`}
                >
                  {page.secondary.label}
                </Link>
              </div>
            </motion.div>
            <motion.div
              className={`min-w-0 rounded-[32px] border p-5 sm:p-8 lg:col-span-6 ${palette.card}`}
              initial={reduce ? false : { opacity: 0, y: 40, rotate: 1.5 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
            >
              <Preview palette={palette} />
            </motion.div>
          </div>
        </section>

        <section className="bg-white px-4 py-20 dark:bg-[#0c0d12] sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <h2 className={heading}>{page.stepsHeading}</h2>
            <ol className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {page.steps.map((step, index) => (
                <li key={step.title}>
                  <Reveal delay={index * 0.08} className={`h-full rounded-3xl border p-6 ${palette.card}`}>
                    <h3 className="text-lg font-semibold tracking-tight">{step.title}</h3>
                    <p className={`mt-2 text-[15px] ${copy}`}>{step.body}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-16">
            {page.sections.map((section) => (
              <Reveal key={section.heading} className="min-w-0">
                <h2 className="text-2xl font-normal leading-tight tracking-tight sm:text-3xl">{section.heading}</h2>
                {section.body.map((paragraph) => (
                  <p key={paragraph} className={`mt-4 text-base ${copy}`}>{paragraph}</p>
                ))}
                {section.list && (
                  <ul className="mt-5 space-y-3">
                    {section.list.map((item) => (
                      <li key={item} className="flex gap-3 text-base font-light leading-relaxed text-slate-700 dark:text-zinc-300">
                        <span className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${palette.bar}`} aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
              </Reveal>
            ))}
          </div>
        </section>

        <section className="bg-white px-4 py-20 dark:bg-[#0c0d12] sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <h2 className={heading}>Questions people ask</h2>
            <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200 dark:divide-zinc-800 dark:border-zinc-800">
              {page.faqs.map(({ question, answer }) => (
                <details key={question} className="group">
                  <summary className={`flex cursor-pointer list-none items-center justify-between gap-4 rounded py-5 text-lg [&::-webkit-details-marker]:hidden ${focusRing}`}>
                    <h3>{question}</h3>
                    <ChevronDown className={`h-5 w-5 shrink-0 transition-transform group-open:rotate-180 ${palette.accent}`} aria-hidden="true" />
                  </summary>
                  <p className={`pb-6 text-base ${copy}`}>{answer}</p>
                </details>
              ))}
            </div>
            <div className="mt-12">{startButton}</div>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <h2 className={heading}>What else you can do here</h2>
            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
              {FEATURE_PAGES.filter((other) => other.path !== page.path).map((other) => (
                <Link
                  key={other.path}
                  to={other.path}
                  className={`rounded-3xl border p-6 transition-transform duration-300 hover:-translate-y-1 motion-reduce:hover:translate-y-0 ${palettes[other.palette].card} ${focusRing}`}
                >
                  <span className={`text-xl font-semibold ${palettes[other.palette].accent}`}>{other.name}</span>
                  <span className={`mt-2 block text-[15px] ${copy}`}>{other.summary}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

FeaturePage.propTypes = { path: PropTypes.string.isRequired };
