export const row1Faqs = [
  {
    id: "01",
    q: "What makes SmartNShine ATS-optimized, and which parsers are tested?",
    a: "Most templates use a single column, and all of them use plain section names and real, selectable text. Verified on Workday, Greenhouse, Taleo, and Lever.",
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
    a: "Yes. You can design and preview a responsive portfolio website for free, with themes such as Glassmorphism, Tech 3D and Minimal. Publishing it at your own public link needs the 21-day pass or Pro.",
    tag: "Web Portfolio",
    takeaway: "✓ Free to design, paid to publish",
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
    a: "The One-Time Pass is a single payment for 21 days of full access, 150 AI requests and 1 live portfolio. Pro is a single payment for one month and unlocks unlimited AI, resumes & Q&A. Neither renews by itself.",
    tag: "Flexible Plans",
    takeaway: "✓ Pay once for 21 days or for one month of Pro",
  },
  {
    id: "08",
    q: "What payment methods are supported, and does Pro renew by itself?",
    a: "We support UPI, Net Banking, Credit/Debit cards via secure Razorpay. Pro does not renew by itself, so you are never charged again unless you buy it again.",
    tag: "Payments & Billing",
    takeaway: "✓ UPI, Cards, Net Banking & no automatic charges",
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
