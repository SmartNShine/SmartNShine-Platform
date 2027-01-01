// The public page for each product. FeaturePage.jsx draws them, and prerender-seo.mjs writes the
// same words into the HTML that search engines read before any JavaScript runs.
// Plan limits mentioned here come from server/config/plans.js; keep them in step.
import { GUIDE_PAGES } from "./guidePages.js";

export { GUIDE_PAGES };

export const SITE = "https://smartnshine.in";

export const FEATURE_PAGES = [
  {
    path: "/resume-builder",
    name: "Resume builder",
    summary: "Write a resume that recruiters and hiring software can both read.",
    title: "Resume Builder for Freshers & Professionals | SmartNShine",
    description:
      "Build an ATS-friendly resume online. Start from a template, import your old resume or GitHub, improve weak bullets with AI and download a PDF. Free to start.",
    preview: "BuildPreview",
    heading: ["AI resume builder", "that hiring software can read."],
    intro:
      "Pick a template, add your experience once, and let AI help with the wording. You get a clean PDF with real, selectable text, so applicant tracking systems and people read the same thing.",
    cta: { label: "Build my resume", to: "/templates", open: true },
    secondary: { label: "Browse templates", to: "/templates" },
    stepsHeading: "How to make your resume",
    steps: [
      { title: "Choose a template", body: "Compare layouts for freshers, developers, managers and academic roles, each with its own colours. You can switch later without typing anything again." },
      { title: "Bring in what you have", body: "Upload an old PDF or Word resume, import projects from GitHub, or start from a blank page." },
      { title: "Fix the weak lines", body: "Ask AI to rewrite a bullet. You see the change first, and nothing is saved until you accept it." },
      { title: "Download the PDF", body: "Export a text-based PDF you can attach to an email, a job portal or a campus placement form." },
    ],
    sections: [
      {
        heading: "What a fresher should put on a resume",
        body: [
          "If you have no full-time job yet, your projects do the work that experience does for others. Put your degree, skills and two or three strong projects near the top, and say what you built, what you used and what happened because of it.",
          "Internships, hackathons, research, certifications and college responsibilities all count when you describe what you did, not only that you took part. One page is enough for almost every fresher.",
        ],
      },
      {
        heading: "What makes a resume ATS-friendly",
        body: ["An applicant tracking system copies the text out of your file and sorts it into fields. It copes well when your resume has:"],
        list: [
          "Normal section names such as Education, Experience, Projects and Skills",
          "Text you can select with a mouse, not a picture of text",
          "Dates and job titles written the same way throughout",
          "The skills from the job post, in the same words, wherever they are true for you",
        ],
      },
    ],
    faqs: [
      { question: "Is the SmartNShine resume builder free?", answer: "Yes, you can start free without a card. The free plan includes one resume and one PDF download a month, a set of core templates and 10 AI writing requests a month. Paid plans add more templates and downloads." },
      { question: "Can I upload my existing resume?", answer: "Yes. Upload a PDF or Word file and SmartNShine fills in the sections for you. Check the result before you download, because unusual layouts can be read incorrectly." },
      { question: "Which resume format is best for freshers in India?", answer: "A one-page, single-column resume with education, skills and projects near the top works for most campus and off-campus applications." },
      { question: "Will AI invent experience for me?", answer: "It should not, and you stay in control. AI suggests better wording for what you wrote, and you review every suggestion. Remove anything you could not explain in an interview." },
    ],
  },
  {
    path: "/ats-resume-checker",
    name: "ATS resume checker",
    summary: "Check your resume free, without an account, and see what to fix.",
    title: "Free ATS Resume Checker, No Sign-up | SmartNShine",
    description:
      "Check your resume for free without an account. See if hiring software can read it, which sections or contact details are missing, and what to fix first.",
    tool: "ResumeCheck",
    heading: ["ATS resume checker", "that needs no account."],
    intro:
      "Choose your resume and see in a few seconds whether hiring software can read it, what is missing and what to fix first. With a free account you can also compare it with a job post.",
    cta: { label: "Compare with a job post", to: "/ats-analyzer" },
    secondary: { label: "See resume templates", to: "/templates" },
    stepsHeading: "How the check works",
    steps: [
      { title: "Choose your resume", body: "A PDF or Word (DOCX) file, up to 5 MB. You don't need an account." },
      { title: "See what to fix", body: "We check 12 things, such as your contact details, section headings, dates, length and numbers in your points." },
      { title: "Fix it in the editor", body: "Make a free account and we fill in the sections from your file, so you don't type it all again." },
      { title: "Compare it with a job", body: "Paste a job description to see the required skills you have not mentioned. One comparison a month is free." },
    ],
    sections: [
      {
        heading: "What the free check looks at",
        body: ["Each check is a simple rule, and we tell you what we found and why it matters:"],
        list: [
          "The words can be read, and the file is not a scan or a picture",
          "Your email and phone number are on the page, not only in its header",
          "Education, skills and projects or experience have clear headings",
          "There are dates, and the length is right",
          "Points about your work have numbers and no vague phrases",
          "There is a link to your work, and no personal details nobody needs",
        ],
      },
      {
        heading: "What an ATS score means, and what it does not",
        body: [
          "No outside tool can see the score inside a company's hiring system. Many systems do not reject anyone by score at all. They store applications, let recruiters search them and help sort the list.",
          "That is why the free check gives you a list of fixes, not a score. When you compare your resume with a job post, the match score there is our estimate. Use it to find gaps, not as a promise.",
        ],
      },
      {
        heading: "Common reasons a good candidate gets missed",
        body: ["Most problems are small and take a few minutes to fix:"],
        list: [
          "The job post says PostgreSQL and the resume only says databases",
          "Skills are listed, but no project or job shows them being used",
          "Contact details sit inside an image or a page header",
          "The same resume was sent to very different roles",
        ],
      },
    ],
    faqs: [
      { question: "Is the ATS resume checker free?", answer: "Yes. You can check your resume without an account or a card. Comparing it with a job post needs a free account, which includes one comparison a month. The Pro plan removes that limit." },
      { question: "Do you keep my resume?", answer: "Not for the free check. We read the file once, show you the result and don't save it or send it to an AI service. If you choose to open it in the editor, it is saved to your own account." },
      { question: "Which file types can I check?", answer: "PDF and Word (DOCX) files, up to 5 MB." },
      { question: "What is a good ATS score?", answer: "There is no official pass mark, because every employer sets up its system differently. Cover the required skills you really have, then make sure your best evidence is easy to find." },
    ],
  },
  {
    path: "/portfolio-builder",
    name: "Portfolio builder",
    summary: "Turn your resume into a personal website with its own link.",
    title: "Portfolio Website Builder from Your Resume | SmartNShine",
    description:
      "Turn your resume into a portfolio website without coding. Choose a theme, add projects and publish at your own smartnshine.in link. Free to design and preview.",
    preview: "PublishPreview",
    heading: ["Portfolio website builder", "that starts from your resume."],
    intro:
      "Turn the resume you already have into a personal website. Choose a theme, adjust the words and colours, and share one link in applications, on LinkedIn and in your email signature.",
    cta: { label: "Create my portfolio", to: "/portfolio/new" },
    secondary: { label: "See a sample portfolio", to: "/tech-portfolio" },
    stepsHeading: "How to make a portfolio website",
    steps: [
      { title: "Start from a resume", body: "Your experience, projects, skills and education are filled in from a saved resume or your career profile. You can also start blank." },
      { title: "Choose a theme", body: "There are minimal, editorial, developer, corporate and playful themes, including one made for freshers." },
      { title: "Make it yours", body: "Edit the text, reorder sections, change the accent colour, and add project links and a photo." },
      { title: "Publish your link", body: "Your site goes live at smartnshine.in/u/your-name. Switch themes later and the link stays the same." },
    ],
    sections: [
      {
        heading: "What to put in a student portfolio",
        body: [
          "Two or three finished projects are better than ten half-finished ones. For each, explain the problem, your part in it and the result, then link to the code, a demo or a short video.",
          "Add a short introduction that says what kind of work you want, and one clear way to contact you. Recruiters often look on a phone, so open your own link on one before you share it.",
        ],
      },
      {
        heading: "Portfolios are not only for developers",
        body: ["A portfolio helps whenever your work is easier to show than to describe:"],
        list: [
          "Engineering students: design projects, simulations and lab work",
          "Designers and writers: case studies, campaigns and published pieces",
          "Business and marketing students: research, events and results",
          "Developers: GitHub projects, live demos and architecture notes",
        ],
      },
      {
        heading: "Sample portfolios you can open",
        body: ["Each one is a full page built with a SmartNShine theme:"],
        links: [
          { label: "Tech: a dark theme for developers", to: "/tech-portfolio" },
          { label: "Minimal: a clean theme for any field", to: "/smartnshine-portfolio" },
          { label: "Magazine: a bold theme for designers and writers", to: "/magazine-portfolio" },
        ],
      },
    ],
    faqs: [
      { question: "Is the portfolio builder free?", answer: "You can design and preview a portfolio on the free plan. Publishing it at a public link needs the 21-day pass, which includes one live portfolio, or Pro." },
      { question: "Do I need to know how to code?", answer: "No. You fill in a form and choose a theme, and SmartNShine builds and hosts the website." },
      { question: "What will my portfolio link look like?", answer: "It looks like smartnshine.in/u/your-name. You choose the last part, as long as nobody else is using it." },
      { question: "Will my portfolio show up on Google?", answer: "Published portfolios can appear in search. If you would rather share the link privately, turn off search indexing in the portfolio settings." },
    ],
  },
  {
    path: "/ai-mock-interview",
    name: "AI mock interview",
    summary: "Practise out loud and get feedback on every answer.",
    title: "AI Mock Interview Practice by Voice | SmartNShine",
    description:
      "Practise job interviews by voice with an AI interviewer. Get follow-up questions, feedback on every answer and a full report. Includes 30 free minutes.",
    preview: "PracticePreview",
    heading: ["AI mock interview", "you practise out loud."],
    intro:
      "Choose a role and talk to an AI interviewer. It asks follow-up questions based on what you said, then shows where each answer was strong and what to say better next time.",
    cta: { label: "Start a mock interview", to: "/interview" },
    secondary: { label: "See the interview screen", to: "/interview/preview" },
    stepsHeading: "How a practice interview works",
    steps: [
      { title: "Set the role", body: "Pick the job, your level and the type of interview: from your resume, from a job description, technical, behavioral or mixed." },
      { title: "Answer by voice or text", body: "Speak in English, Hindi or one of 21 other Indian languages. The language is detected for you." },
      { title: "Handle the follow-ups", body: "A vague answer gets a sharper question. Do well and the questions get harder, as they would in a real interview." },
      { title: "Study the report", body: "See your overall score, a skills breakdown, stronger sample answers and what to learn next." },
    ],
    sections: [
      {
        heading: "What the feedback covers",
        body: ["Every answer is reviewed on five things:"],
        list: [
          "Relevance: did you answer the question that was asked?",
          "Technical accuracy: is what you said correct?",
          "Clarity: could someone follow it the first time?",
          "Confidence: did you commit to your answer?",
          "Role fit: did it show you can do this job?",
        ],
      },
      {
        heading: "How to prepare for a campus placement interview",
        body: [
          "Start with your own resume, because most interviewers do. Practise explaining each project in under two minutes, including one thing that went wrong and what you changed.",
          "For behavioral questions, use Situation, Task, Action and Result. Most people skip the result, so prepare that part first. Then repeat the same interview a day later and compare the two reports.",
        ],
      },
    ],
    faqs: [
      { question: "Is the AI mock interview free?", answer: "Yes, every free account includes 30 minutes of interview practice. The Pro plan includes 10 interviews a month." },
      { question: "Can I answer in Hindi or another Indian language?", answer: "Yes. You can answer in English, Hindi, Marathi, Tamil, Telugu, Bengali, Gujarati, Kannada, Malayalam, Punjabi and more, and mix English into your answer." },
      { question: "Does it work for jobs outside software?", answer: "Yes. Enter the role you want or paste its job description, and the questions are based on that." },
      { question: "What do I need to start?", answer: "A laptop or desktop with a camera and microphone, and a quiet place to talk. You share your screen and the interview runs in full screen after a short camera check, much like a real online interview." },
    ],
  },
];

/** Everything FeaturePage.jsx draws: the products and the guides. */
export const CONTENT_PAGES = [...FEATURE_PAGES, ...GUIDE_PAGES];

export const featurePage = (path) => CONTENT_PAGES.find((page) => page.path === path);

/** What the page is and the questions it answers, in the form search engines read. */
export function featurePageSchema(page) {
  const url = `${SITE}${page.path}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": url,
        url,
        name: page.title,
        description: page.description,
        isPartOf: { "@id": `${SITE}/#website` },
        publisher: { "@id": `${SITE}/#organization` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "SmartNShine", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: page.name, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: page.faqs.map(({ question, answer }) => ({
          "@type": "Question",
          name: question,
          acceptedAnswer: { "@type": "Answer", text: answer },
        })),
      },
    ],
  };
}
