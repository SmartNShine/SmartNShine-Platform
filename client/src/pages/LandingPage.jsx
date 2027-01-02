import { useEffect, lazy } from "react";
import SEO from "../components/common/SEO";
import SaleBanner from "../components/common/SaleBanner";
import LandingNavbar from "../components/landing-v2/LandingNavbar";
import EvilChartsLandingMatrix from "../components/landing-v2/EvilChartsLandingMatrix";
import CompanyLogoMarquee from "../components/landing-v2/CompanyLogoMarquee";
import FAQSchema from "../components/common/FAQSchema";
import { SYSTEM_FAQS } from "../components/landing-v2/faqData";

// Lazy-load below-the-fold sections
const AIInterviewShowcase = lazy(() => import("../components/landing-v2/AIInterviewShowcase"));
const PainPointsBentoSection = lazy(() => import("../components/landing-v2/PainPointsBentoSection"));
const PlayfulColorfulBento = lazy(() => import("../components/landing-v2/PlayfulColorfulBento"));
const ScrollablePortfoliosSection = lazy(() => import("../components/landing-v2/ScrollablePortfoliosSection"));
const HowItWorksSection = lazy(() => import("../components/landing-v2/HowItWorksSection"));
const ScrollSplitCardsSection = lazy(() => import("../components/landing-v2/ScrollSplitCardsSection"));
const TestimonialsHomeSection = lazy(() => import("../components/home/TestimonialsHomeSection"));
const PricingSection = lazy(() => import("../components/landing-v2/PricingSection"));
const FAQSection = lazy(() => import("../components/landing-v2/FAQSection"));
const FinalCTABanner = lazy(() => import("../components/landing-v2/FinalCTABanner"));
const Footer = lazy(() => import("../components/layout/Footer"));

import SmoothLandingSection from "../components/landing-v2/SmoothLandingSection";

export default function LandingPage() {
  useEffect(() => {
    const chunkLoaders = [
      () => import("../components/landing-v2/AIInterviewShowcase"),
      () => import("../components/landing-v2/PainPointsBentoSection"),
      () => import("../components/landing-v2/PlayfulColorfulBento"),
      () => import("../components/landing-v2/ScrollablePortfoliosSection"),
      () => import("../components/landing-v2/HowItWorksSection"),
      () => import("../components/landing-v2/ScrollSplitCardsSection"),
      () => import("../components/home/TestimonialsHomeSection"),
      () => import("../components/landing-v2/PricingSection"),
      () => import("../components/landing-v2/FAQSection"),
      () => import("../components/landing-v2/FinalCTABanner"),
      () => import("../components/layout/Footer"),
    ];

    // Fetch the lower sections one by one after the page has loaded, so they are ready when the visitor scrolls.
    let timer;
    const loadNext = () => {
      const load = chunkLoaders.shift();
      if (!load) return;
      load().catch(() => {}).finally(() => {
        timer = setTimeout(loadNext, 150);
      });
    };
    const start = () => {
      timer = setTimeout(loadNext, 1500);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      chunkLoaders.length = 0;
      clearTimeout(timer);
      window.removeEventListener("load", start);
    };
  }, []);

  return (
    <>
      <SEO
        title="SmartNShine: AI Resume Builder, Portfolio & Mock Interviews"
        description="SmartNShine helps students and job seekers build an ATS-friendly resume, check it against a job, publish a portfolio website and practise interviews with AI."
        keywords="SmartNShine, AI resume builder, ATS resume checker, portfolio website builder, AI mock interview, resume builder for freshers"
        url="https://smartnshine.in/"
      />
      <FAQSchema faqs={SYSTEM_FAQS} />

      <SaleBanner blendIntoPage />

      {/* 0. Sleek Floating Glassmorphic Top Navbar (Above the fold - Instant) */}
      <LandingNavbar />

      {/* 1. Hero Section Matrix (Above the fold - Instant) */}
      <EvilChartsLandingMatrix />
      <CompanyLogoMarquee />

      {/* 2. AI Interview — the flagship product */}
      <SmoothLandingSection minHeight={1600}>
        <AIInterviewShowcase />
      </SmoothLandingSection>

      {/* 3. One workflow: build, tailor, publish, practise */}
      <SmoothLandingSection minHeight={850}>
        <PainPointsBentoSection />
      </SmoothLandingSection>

      {/* 3. Colorful Bento Grid — Platform Capabilities */}
      <SmoothLandingSection minHeight={850}>
        <PlayfulColorfulBento />
      </SmoothLandingSection>

      {/* 4. Live Scrollable Web Portfolios Showcase */}
      <SmoothLandingSection minHeight={750}>
        <ScrollablePortfoliosSection />
      </SmoothLandingSection>

      {/* 5. How It Works — 3-step visual flow */}
      <SmoothLandingSection minHeight={600}>
        <HowItWorksSection />
      </SmoothLandingSection>

      {/* 6. Interactive Scroll-Split Cards: 1 Web Portfolio ➔ 3 ATS Resumes */}
      <SmoothLandingSection minHeight={850}>
        <ScrollSplitCardsSection />
      </SmoothLandingSection>

      {/* 7. Testimonials — Real Social Proof */}
      <SmoothLandingSection minHeight={650}>
        <TestimonialsHomeSection />
      </SmoothLandingSection>

      {/* 8. Pricing — Real Tiers with Live Data */}
      <SmoothLandingSection minHeight={800} id="pricing">
        <PricingSection />
      </SmoothLandingSection>

      {/* 9. FAQ Accordion */}
      <SmoothLandingSection minHeight={650} id="faq">
        <FAQSection />
      </SmoothLandingSection>

      {/* 10. Final CTA Banner */}
      <SmoothLandingSection minHeight={450}>
        <FinalCTABanner />
      </SmoothLandingSection>

      {/* 11. Global Footer */}
      <SmoothLandingSection minHeight={350}>
        <Footer />
      </SmoothLandingSection>
    </>
  );
}
