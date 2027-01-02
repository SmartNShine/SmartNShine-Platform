import { getCareerDomain } from "../utils/careerBranches.js";
import { getCoreEngineeringExample } from "./coreEngineeringExamples.js";

function createExampleInternship(internship) {
  // Preview layouts read either title or position for the role heading.
  return { ...internship, title: internship.position, startDate: "Jun 2025", endDate: "Aug 2025" };
}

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
  experience: [
    createExampleInternship({
      position: "Embedded and RF Test Intern",
      company: "Example Wireless Systems Lab",
      location: "Pune, India",
      bullets: [
        "Recorded current draw and radio signal strength for 12 sensor nodes across three test layouts.",
        "Reproduced intermittent serial errors on two boards and documented the measurements used to verify the fixes.",
      ],
    }),
  ],
  projects: [
    { name: "Wireless Sensor Monitoring Prototype", date: "Apr 2026", technologies: ["Embedded C", "STM32", "Sensors", "UART"], bullets: ["Built a sensor node that reported readings over UART and checked its frame timing with a logic analyzer.", "Compared 20 readings with a reference meter and documented measurement error and power draw."] },
    { name: "Digital Modulation Simulation", date: "Nov 2025", technologies: ["MATLAB", "PSK", "QAM", "SNR"], bullets: ["Simulated PSK and QAM over a noisy channel and plotted bit error rate across six signal-to-noise settings.", "Summarized the trade-off between throughput and error rate for the two modulation schemes."] },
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
  const example = getCoreEngineeringExample(branch);
  if (example) {
    const { focus, coursework, internship, secondProject, ...firstProject } = example;
    const title = `${domain.name} Graduate`;
    return {
      name: "Alex Morgan",
      branch,
      title,
      headline: title,
      targetRole: title,
      targetJobRole: domain.roles[0]?.id || "",
      contact: { email: "alex@example.com", location: "Pune, India" },
      summary: `Recent graduate with project and internship experience in ${focus}.`,
      skills: [
        { category: "Project Tools & Techniques", items: firstProject.technologies },
        { category: "Additional Tools & Methods", items: secondProject.technologies.filter((item) => !firstProject.technologies.includes(item)) },
      ],
      education: [{
        institution: "Example Institute of Engineering",
        degree: "B.Tech",
        field: domain.name,
        startDate: "2022",
        endDate: "2026",
        bullets: [`Coursework: ${coursework.join(", ")}`],
      }],
      experience: [createExampleInternship(internship)],
      projects: [
        { ...firstProject, date: "Apr 2026" },
        { ...secondProject, date: "Nov 2025" },
      ],
      certifications: [],
      achievements: [],
      sectionOrder: ["layout", "personal", "summary", "education", "skills", "experience", "projects", "certifications", "achievements"],
    };
  }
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
