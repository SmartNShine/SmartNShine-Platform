export const row1Faqs = [
  {
    id: "01",
    q: "What makes SmartNShine ATS-optimized, and which parsers are tested?",
    a: "Every template is engineered with single-column, parser-compliant hierarchies without complex multi-layer floats or text boxes. Verified on Workday, Greenhouse, Taleo, and Lever.",
    tag: "ATS Optimization",
    takeaway: "✓ Tested on Workday, Greenhouse & Taleo",
  },
  {
    id: "02",
    q: "How does the AI bullet enhancement and STAR rewriter work?",
    a: "SmartNShine uses state-of-the-art OpenAI GPT-5.4 to transform raw bullets into quantified STAR achievements with verified action verbs and recruiter-tested impact metrics.",
    tag: "AI Bullet Engine",
    takeaway: "✓ OpenAI GPT-5.4 STAR rewriter",
  },
  {
    id: "03",
    q: "What is the One Master Profile, and how does it sync?",
    a: "Your central career database holding your experience, projects, training, research and skills. Sync updates across multiple role-tailored resumes and portfolios in 1 click.",
    tag: "Master Profile",
    takeaway: "✓ 1 Master Profile powers all resumes",
  },
  {
    id: "04",
    q: "Can I deploy a live professional portfolio from my resume?",
    a: "Yes! Instantly deploy a live, responsive portfolio website with custom themes (Glassmorphism, Tech 3D, Minimal) and your own shareable public URL slug.",
    tag: "Web Portfolio",
    takeaway: "✓ 1-click live deploy with custom slug",
  },
  {
    id: "05",
    q: "How does the Career Q&A Studio and interview prep work?",
    a: "It benchmarks your target role and resume to generate relevant behavioral, situational, and salary negotiation mock prompts with expert calibrated answers.",
    tag: "Interview Studio",
    takeaway: "✓ Role-specific mock interview prep",
  },
];

export const row2Faqs = [
  {
    id: "06",
    q: "Is SmartNShine free to use, and what is included in the Free plan?",
    a: "Yes. The free tier gives you 3 ATS-certified templates, 10 AI bullet rewrites per month, basic ATS match score diagnostics, and clean PDF exports with zero card required.",
    tag: "Free Access",
    takeaway: "✓ Free tier with no credit card required",
  },
  {
    id: "07",
    q: "What is the difference between the One-Time Pass and Pro Unlimited?",
    a: "One-Time Pass (₹49) gives 21 days full access, 150 AI requests, and 1 portfolio without recurring fees. Pro (₹199/mo) unlocks unlimited AI, resumes & Q&A.",
    tag: "Flexible Plans",
    takeaway: "✓ ₹49 One-Time Pass or ₹199/mo Pro",
  },
  {
    id: "08",
    q: "What payment methods are supported, and can I cancel anytime?",
    a: "We support UPI, Net Banking, Credit/Debit cards via secure Razorpay. Cancel recurring subscriptions with 1 click anytime directly from your dashboard.",
    tag: "Payments & Billing",
    takeaway: "✓ UPI, Cards, Net Banking & 1-click cancel",
  },
  {
    id: "09",
    q: "Is my resume data safe, encrypted, and strictly private?",
    a: "Absolutely. We use bank-grade encryption. Your career data is never shared or sold to third-party recruiters, and you can export or delete your profile anytime.",
    tag: "Privacy & Security",
    takeaway: "✓ Bank-grade encryption • 100% private",
  },
  {
    id: "10",
    q: "How are resumes exported, and is the text selectable?",
    a: "All exports produce true vector PDFs where text remains crisp, selectable, and fully searchable, so applicant tracking systems can read them.",
    tag: "Vector PDF",
    takeaway: "✓ Machine-readable selectable vector PDF",
  },
];

// Unified structured array for Schema.org SEO integration
export const SYSTEM_FAQS = [...row1Faqs, ...row2Faqs].map((item) => ({
  question: item.q,
  answer: item.a,
}));
