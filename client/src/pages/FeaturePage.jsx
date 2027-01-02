import { useState } from "react";
import { Link } from "react-router-dom";
import PropTypes from "prop-types";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, ChevronDown } from "lucide-react";
import SEO from "@/components/common/SEO";
import ResumeCheck from "@/components/resumeCheck/ResumeCheck";
import SaleBanner from "@/components/common/SaleBanner";
import Footer from "@/components/layout/Footer";
import LandingNavbar from "@/components/landing-v2/LandingNavbar";
import {
  EASE,
  focusRing,
  palette,
  BuildPreview,
  TailorPreview,
  PublishPreview,
  PracticePreview,
} from "@/components/landing-v2/workflowPreviews";
import { FEATURE_PAGES, GUIDE_PAGES, SITE, featurePage, featurePageSchema } from "@/content/featurePages";
import { useAuth } from "@/context/AuthContext";

const PREVIEWS = { BuildPreview, TailorPreview, PublishPreview, PracticePreview };

const heading = "text-3xl font-normal leading-tight tracking-tight sm:text-4xl";
const copy = "font-light leading-relaxed text-stone-600 dark:text-zinc-400";

function Reveal({ delay = 0, still = false, className, children }) {
  // The built page (see prerender-seo.mjs) has to be readable without any code running.
  const reduce = useReducedMotion() || still || import.meta.env.SSR;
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

Reveal.propTypes = { delay: PropTypes.number, still: PropTypes.bool, className: PropTypes.string, children: PropTypes.node };

/** A worked example, such as a whole resume or one answer, split into labelled parts. */
function SamplePreview({ sample, still }) {
  return (
    <figure>
      <figcaption className={`text-lg font-semibold ${palette.accent}`}>{sample.title}</figcaption>
      <dl className="mt-4 space-y-2.5">
        {sample.parts.map((part, index) => (
          <motion.div
            key={part.label}
            className={`rounded-xl p-4 sm:grid sm:grid-cols-[7.5rem_1fr] sm:gap-4 ${palette.tile}`}
            initial={still ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.35 + index * 0.12, ease: EASE }}
          >
            <dt className={`text-sm font-semibold ${palette.label}`}>{part.label}</dt>
            <dd className="mt-1 space-y-1 text-[15px] leading-relaxed text-stone-700 [overflow-wrap:anywhere] dark:text-zinc-300 sm:mt-0">
              {part.lines.map((line) => <p key={line}>{line}</p>)}
            </dd>
          </motion.div>
        ))}
      </dl>
    </figure>
  );
}

SamplePreview.propTypes = {
  sample: PropTypes.shape({ title: PropTypes.string, parts: PropTypes.array }).isRequired,
  still: PropTypes.bool,
};

/** Public page for one product or guide, so visitors and search engines can read it without signing in. */
export default function FeaturePage({ path }) {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  // Visitors who open this page directly already see its top part, so it must not fade in a second time.
  const [alreadyShown] = useState(() => import.meta.env.SSR || document.getElementById("root")?.dataset.page === path);
  const still = reduce || alreadyShown;
  const page = featurePage(path);
  const Preview = PREVIEWS[page.preview];
  const others = FEATURE_PAGES.filter((other) => other.path !== path);
  const guides = GUIDE_PAGES.filter((guide) => guide.path !== path);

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
    <div className="min-h-screen overflow-x-clip bg-[#fafaf9] font-scoutie text-stone-900 dark:bg-[#0a0a0a] dark:text-zinc-100">
      <SEO title={page.title} description={page.description} url={`${SITE}${page.path}`} structuredData={featurePageSchema(page)} />
      <SaleBanner />
      <LandingNavbar />

      <main>
        <section className="relative px-4 pb-20 pt-28 sm:px-6 sm:pb-28 sm:pt-40 lg:px-8">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-gradient-to-b from-brand-100/60 to-transparent dark:from-brand-500/10" />
          <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <motion.div
              className="min-w-0 lg:col-span-6"
              initial={still ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              <h1 className="text-4xl font-normal leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                <span className={`block font-semibold ${palette.accent}`}>{page.heading[0]}</span> {page.heading[1]}
              </h1>
              <p className={`mt-6 max-w-xl text-lg ${copy}`}>{page.intro}</p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                {!page.tool && startButton}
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
              initial={still ? false : { opacity: 0, y: 40, rotate: 1.5 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ duration: 0.8, delay: 0.12, ease: EASE }}
            >
              {page.tool === "ResumeCheck" ? <ResumeCheck /> : page.sample ? <SamplePreview sample={page.sample} still={still} /> : <Preview />}
            </motion.div>
          </div>
        </section>

        <section className="bg-white px-4 py-20 dark:bg-[#0c0d12] sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <h2 className={heading}>{page.stepsHeading}</h2>
            <ol className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {page.steps.map((step, index) => (
                <li key={step.title}>
                  <Reveal delay={index * 0.08} still={still} className={`h-full rounded-3xl border p-6 ${palette.card}`}>
                    <h3 className="text-lg font-semibold tracking-tight">{step.title}</h3>
                    <p className={`mt-2 text-[15px] ${copy}`}>{step.body}</p>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-6xl lg:columns-2 lg:gap-16">
            {page.sections.map((section) => (
              <Reveal key={section.heading} className="mb-14 break-inside-avoid last:mb-0">
                <h2 className="text-2xl font-normal leading-tight tracking-tight sm:text-3xl">{section.heading}</h2>
                {section.body.map((paragraph) => (
                  <p key={paragraph} className={`mt-4 text-base ${copy}`}>{paragraph}</p>
                ))}
                {section.list && (
                  <ul className="mt-5 space-y-3">
                    {section.list.map((item) => (
                      <li key={item} className="flex gap-3 text-base font-light leading-relaxed text-stone-700 dark:text-zinc-300">
                        <span className={`mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full ${palette.bar}`} aria-hidden="true" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                {section.links && (
                  <ul className="mt-5 space-y-3">
                    {section.links.map(({ to, label }) => (
                      <li key={to}>
                        <Link to={to} className={`rounded text-base font-medium underline decoration-2 underline-offset-4 ${palette.link} ${focusRing}`}>{label}</Link>
                      </li>
                    ))}
                  </ul>
                )}
                {section.examples && (
                  <dl className="mt-6 space-y-3">
                    {section.examples.map((example) => (
                      <div key={example.label} className={`rounded-2xl p-5 ${palette.tile}`}>
                        <dt className={`font-semibold ${palette.label}`}>{example.label}</dt>
                        <dd className="mt-1.5 text-base font-light leading-relaxed text-stone-700 dark:text-zinc-300">{example.text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </Reveal>
            ))}
          </div>
        </section>

        <section className="bg-white px-4 py-20 dark:bg-[#0c0d12] sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl">
            <h2 className={heading}>Questions people ask</h2>
            <div className="mt-8 divide-y divide-stone-200 border-y border-stone-200 dark:divide-zinc-800 dark:border-zinc-800">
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
            <div className={`mt-8 grid grid-cols-1 gap-5 ${others.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3"}`}>
              {others.map((other) => (
                <Link
                  key={other.path}
                  to={other.path}
                  className={`rounded-3xl border p-6 transition-transform duration-300 hover:-translate-y-1 motion-reduce:hover:translate-y-0 ${palette.card} ${focusRing}`}
                >
                  <span className="text-xl font-semibold">{other.name}</span>
                  <span className={`mt-2 block text-[15px] ${copy}`}>{other.summary}</span>
                </Link>
              ))}
            </div>
            <h2 className={`mt-20 ${heading}`}>Guides for your first job</h2>
            <ul className="mt-8 divide-y divide-stone-200 border-y border-stone-200 dark:divide-zinc-800 dark:border-zinc-800">
              {guides.map((guide) => (
                <li key={guide.path}>
                  <Link to={guide.path} className={`group flex items-center justify-between gap-6 rounded py-5 ${focusRing}`}>
                    <span>
                      <span className="block text-lg font-semibold">{guide.name}</span>
                      <span className={`mt-1 block text-[15px] ${copy}`}>{guide.summary}</span>
                    </span>
                    <ArrowRight className={`h-5 w-5 shrink-0 transition-transform group-hover:translate-x-1 motion-reduce:group-hover:translate-x-0 ${palette.accent}`} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

FeaturePage.propTypes = { path: PropTypes.string.isRequired };
