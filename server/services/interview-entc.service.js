// The same role context is used by generation, adaptive turns, grading and reports.
export const ENTC_ONTOLOGIES = {
  entc: {
    title: "Electronics and Telecommunication — Fundamentals",
    branch: "entc",
    aliases: ["entc", "e&tc", "electronics", "electronics engineer", "electronics and telecommunication", "electronics & telecommunication", "electronics and telecommunication engineer", "electronics and telecommunication fundamentals"],
    coreCategories: [
      "Circuit Theory & Network Analysis", "Analog Electronics & Amplifiers",
      "Digital Electronics & Logic Design", "Signals, Systems & Sampling",
      "Microcontrollers & Interfacing", "Analog & Digital Communication",
      "Electronic Measurements & Instruments", "Hardware Project Troubleshooting",
    ],
    technicalKeywords: ["Ohm's Law", "Kirchhoff's Laws", "Thevenin Equivalent", "Diodes", "BJT", "MOSFET", "Op-Amp", "Flip-Flops", "ADC", "DAC", "Nyquist Sampling", "Modulation", "Microcontrollers", "Oscilloscope"],
    domainContext: "Assess electronics and telecommunication fundamentals: circuits, analog and digital electronics, signals, microcontrollers, communications and lab measurements. Use circuit or lab scenarios suited to the candidate's level.",
  },
  "embedded-systems": {
    title: "Embedded Systems Engineer",
    branch: "entc",
    aliases: ["embedded", "embedded systems", "embedded systems engineer", "embedded engineer", "firmware engineer", "firmware developer", "embedded-systems-engineer"],
    coreCategories: [
      "Embedded C & Memory Management", "Microcontrollers, Registers & GPIO",
      "Interrupts, Timers & Concurrency", "UART, SPI & I2C Interfacing",
      "Sensors, ADC & Signal Acquisition", "RTOS Tasks & Scheduling",
      "Power, Timing & Resource Constraints", "Firmware & Hardware Debugging",
    ],
    technicalKeywords: ["Embedded C", "volatile", "Pointers", "Memory-Mapped I/O", "GPIO", "Interrupts", "Timers", "UART", "SPI", "I2C", "ADC", "RTOS", "FreeRTOS", "JTAG", "Logic Analyzer"],
    domainContext: "Assess embedded firmware and its hardware interfaces: C, microcontroller peripherals, interrupts, timing, memory, serial buses, sensors and RTOS basics. Practical trade-offs include power consumption, execution time and memory limits.",
  },
  telecommunication: {
    title: "Telecommunication Engineer",
    branch: "entc",
    aliases: ["telecommunication", "telecommunications", "telecom", "telecommunication engineer", "telecommunications engineer", "communication engineer", "rf engineer"],
    coreCategories: [
      "Signals, Sampling & Bandwidth", "Analog & Digital Modulation",
      "Multiplexing & Multiple Access", "Noise, SNR & Bit Error Rate",
      "Antennas, Propagation & RF Fundamentals", "Link Budgets & Transmission Loss",
      "Wireless & Cellular Communication", "Communication System Testing & Troubleshooting",
    ],
    technicalKeywords: ["Sampling", "Bandwidth", "AM", "FM", "PSK", "QAM", "OFDM", "Multiplexing", "SNR", "Bit Error Rate", "Antenna Gain", "Impedance Matching", "Link Budget", "dB", "dBm", "RF", "Spectrum Analyzer"],
    domainContext: "Assess telecommunication engineering: signals, modulation, multiplexing, noise, antennas, RF, wireless links and link budgets. Practical trade-offs include bandwidth, range, transmit power, noise and bit error rate.",
  },
};

const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function getEntcOntology(role) {
  const normalized = normalize(role);
  if (!normalized) return null;
  // Exact aliases first: a branch title containing "telecommunication" is the fundamentals track.
  const entries = Object.entries(ENTC_ONTOLOGIES);
  const exact = entries.find(([key, value]) => [key, value.title, ...value.aliases].some((alias) => normalize(alias) === normalized));
  if (exact) return exact[1];
  // Specific job titles take precedence over the broad branch name.
  if (/embedded|firmware/.test(normalized)) return ENTC_ONTOLOGIES["embedded-systems"];
  if (/electronics/.test(normalized)) return ENTC_ONTOLOGIES.entc;
  if (/telecom|communicationengineer|rfengineer/.test(normalized)) return ENTC_ONTOLOGIES.telecommunication;
  return null;
}

export function getInterviewRoleGuidance(role, experienceLevel = "mid") {
  const ontology = getEntcOntology(role);
  if (!ontology) return "";
  return `ENGINEERING DOMAIN: ${ontology.title}
${ontology.domainContext}
Respect the selected interview format: behavioral and situational people questions stay about decisions, teamwork and outcomes; do not turn them into technical examinations.
For technical questions, evaluate circuit/signal reasoning, implementation, measurements and fault diagnosis as relevant to the question. Check calculations, physical units and assumptions when they are asked for; accept valid alternative designs and terminology. Do not require web frameworks, databases, deployments or software system scaling unless the candidate's work or job description makes them relevant.
${["fresher", "junior"].includes(experienceLevel) ? "This is an early-career candidate: accept academic projects, lab experiments, simulations and internships as evidence. Do not require employment, production systems or senior-level design experience." : "Calibrate design depth and practical evidence to the candidate's stated experience."}
Recommendations must address demonstrated gaps in this engineering domain; never invent skills or project results.`;
}
