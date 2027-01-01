/** Titles and descriptions of public pages, shared by the pages and prerender-seo.mjs so the two always match. */
export const PUBLIC_PAGES = [
  {
    path: "/templates",
    title: "ATS-Friendly Resume Templates for Every Role | SmartNShine",
    description: "Compare ATS-friendly resume templates for freshers, developers, managers and academics. Pick a layout and colours, add your details and download a PDF.",
  },
  {
    path: "/tech-portfolio",
    title: "Tech Developer Portfolio Template | SmartNShine",
    description: "Live sample of the Tech theme: a dark developer portfolio website you can fill from your resume and publish at your own link.",
  },
  {
    path: "/smartnshine-portfolio",
    title: "Minimal Portfolio Website Template | SmartNShine",
    description: "Live sample of the SmartNShine Minimal theme: a clean personal portfolio website you can fill from your resume and publish at your own link.",
  },
  {
    path: "/magazine-portfolio",
    title: "Magazine Portfolio Template for Designers | SmartNShine",
    description: "Live sample of the Magazine theme: a bold editorial portfolio website for designers, writers and art directors.",
  },
  {
    path: "/careers",
    title: "Careers at SmartNShine - Join the Founding Team",
    description: "Explore job openings at SmartNShine and help build career tools for students and job seekers.",
  },
  {
    path: "/contact",
    title: "Contact Us & Support | SmartNShine",
    description: "Get in touch with the SmartNShine team for support, college partnerships or feedback.",
  },
  {
    path: "/pricing",
    title: "Pricing - Resume Builder & AI Interview Plans | SmartNShine",
    description: "Start free, buy a 21-day pass for one job hunt, or choose Pro for unlimited resumes and portfolios plus 10 AI interviews a month.",
  },
];

export const publicPage = (path) => PUBLIC_PAGES.find((page) => page.path === path);
