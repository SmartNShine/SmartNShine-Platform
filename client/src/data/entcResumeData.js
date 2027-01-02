import { getCareerDomain } from "../utils/careerBranches.js";
import { createCareerPreview } from "./careerPreviewExamples.js";
import { getCoreEngineeringExample } from "./coreEngineeringExamples.js";
import { coreEngineeringPractice } from "./coreEngineeringPractice.js";

function createExampleInternship(internship) {
  // Preview layouts read either title or position for the role heading.
  return { ...internship, title: internship.position, startDate: "Jun 2025", endDate: "Aug 2025" };
}

function withEngineeringPractice(resume) {
  const practice = coreEngineeringPractice[resume.branch];
  const tools = new Set(resume.skills.flatMap(({items}) => items));
  const labSkills = [...practice.tools, "Test Documentation", "Data Analysis"].filter((item) => !tools.has(item));
  return {
    ...resume,
    skills: [...resume.skills, {category: "Lab & Reporting", items: labSkills}],
    education: resume.education.map((entry) => ({...entry, gpa: "8.4 / 10"})),
    experience: [
      ...resume.experience,
      {
        title: practice.role,
        position: practice.role,
        company: "Example Institute of Engineering",
        startDate: "Aug 2024",
        endDate: "May 2025",
        bullets: practice.lab,
      },
    ],
    projects: [
      ...resume.projects,
      {name: practice.project, technologies: practice.tools, date: "Mar 2025", bullets: practice.results},
    ],
    certifications: practice.training.map((name) => ({name, issuer: "Example Institute of Engineering", date: "2025"})),
    achievements: [practice.achievement],
  };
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
  if (branch === "entc") return withEngineeringPractice(ENTC_SAMPLE_RESUME);
  const domain = getCareerDomain(branch);
  if (!domain) return null;
  const example = getCoreEngineeringExample(branch);
  if (example) {
    const { focus, coursework, internship, secondProject, ...firstProject } = example;
    const title = `${domain.name} Graduate`;
    return withEngineeringPractice({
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
    });
  }
  return createCareerPreview(domain);
}
