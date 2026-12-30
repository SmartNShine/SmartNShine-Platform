import { getCareerDomain } from "../utils/careerBranches.js";
// Fictional example content is used only in template/portfolio previews.
export const ENTC_SAMPLE_RESUME = {
  branch: "entc",
  name: "Aarav Patil",
  title: "Electronics and Telecommunication Graduate",
  headline: "Electronics and Telecommunication Graduate",
  targetRole: "Electronics and Telecommunication Graduate",
  targetJobRole: "electronics-engineer",
  contact: { email: "aarav@example.com", phone: "+91 90000 00000", location: "Pune, India", linkedin: "", github: "", portfolio: "" },
  summary: "Electronics and Telecommunication graduate with academic project experience in microcontrollers, analog circuits and digital communication. Interested in embedded systems, hardware testing and wireless communication.",
  skills: [
    { category: "Electronics Fundamentals", items: ["Circuit Analysis", "Analog Electronics", "Digital Electronics"] },
    { category: "Embedded Systems", items: ["Embedded C", "STM32", "UART", "SPI", "I2C"] },
    { category: "Telecommunication", items: ["Modulation", "SNR", "Link Budget", "Antennas"] },
    { category: "Simulation Tools", items: ["MATLAB", "LTspice", "KiCad"] },
    { category: "Test & Measurement", items: ["Oscilloscope", "Multimeter", "Logic Analyzer"] },
  ],
  education: [{ institution: "Example Institute of Engineering", degree: "B.Tech", field: "Electronics and Telecommunication", startDate: "2022", endDate: "2026", bullets: ["Coursework: Analog Electronics, Digital Communication, Signals and Systems, Microcontrollers"] }],
  experience: [],
  projects: [
    { name: "Wireless Sensor Monitoring Prototype", technologies: ["Embedded C", "STM32", "Sensors", "UART"], description: "Built an academic sensor node and verified serial communication using a logic analyzer. Documented sensor calibration and power measurements.", bullets: ["Implemented sensor acquisition and serial data transmission.", "Compared measured readings with reference measurements and documented the test procedure."], link: "" },
    { name: "Digital Modulation Simulation", technologies: ["MATLAB", "PSK", "QAM", "SNR"], description: "Simulated digital modulation over a noisy channel and compared bit error rate at different signal-to-noise ratios.", bullets: ["Plotted bit error rate against SNR and explained modulation trade-offs."], link: "" },
  ],
  certifications: [],
  achievements: [],
  customSections: [],
};

// A starter contains structure only. Examples never become the student's claims.
export function createResumeStarter(branch = "") {
  if (branch !== "entc") return { name: "", branch, targetJobRole: "", summary: "", skills: (getCareerDomain(branch)?.skillCategories || []).map((category) => ({ category, items: [] })), education: [], experience: [], projects: [], certifications: [], achievements: [], customSections: [] };
  return {
    name: "", branch: "entc", targetJobRole: "", summary: "",
    skills: ENTC_SAMPLE_RESUME.skills.map(({ category }) => ({ category, items: [] })),
    education: [], experience: [], projects: [], certifications: [], achievements: [],
    customSections: [{ id: "entc-coursework", title: "Relevant Coursework & Lab Work", content: "", items: [] }],
    sectionOrder: ["layout", "personal", "summary", "education", "skills", "projects", "experience", "certifications", "achievements", "customSections"],
  };
}

// Fictional examples are confined to template previews, never saved in drafts.
export function getCareerExample(branch) {
  if (branch === "entc") return ENTC_SAMPLE_RESUME;
  const domain = getCareerDomain(branch);
  if (!domain) return null;
  return {
    name: "Alex Morgan", branch, title: domain.roles[0]?.name || "Career Professional",
    targetJobRole: domain.roles[0]?.name || "", contact: { email: "alex@example.com", location: "Pune, India" },
    summary: `Graduate with academic and practical interests in ${domain.name.toLowerCase()}, focused on careful analysis, quality and collaborative problem solving.`,
    skills: [{ category: domain.skillCategories[0], items: domain.topics.slice(0, 5) }],
    education: [{ institution: "Example Institute", degree: "Graduate", field: domain.name, startDate: "2022", endDate: "2026" }],
    experience: [], certifications: [], achievements: [],
    projects: [{ name: `${domain.name} Academic Project`, description: `Explored ${domain.topics.slice(0, 2).join(" and ").toLowerCase()} through an academic investigation.`, technologies: [], bullets: ["Documented the methodology, observations and limitations of the work."] }],
  };
}
