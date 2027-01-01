/** One plain column with ordinary headings, so it suits every branch. */
export const FIRST_TEMPLATE = "minimal";

export const EMPTY_ANSWERS = {
  name: "", email: "", phone: "", location: "", targetJobRole: "",
  institution: "", degree: "", field: "", endDate: "", gpa: "", skills: "",
  projectName: "", projectTools: "", projectPoints: "",
};

const list = (text, separator) => text.split(separator).map((item) => item.replace(/^[\s•*-]+/, "").trim()).filter(Boolean);

/** Turns the answers into a resume. Education, skills and projects come first, as a fresher's should. */
export function buildFirstResume(answers) {
  const a = Object.fromEntries(Object.entries({...EMPTY_ANSWERS, ...answers}).map(([key, value]) => [key, String(value).trim()]));
  const skills = list(a.skills, /[,\n]/);
  const technologies = list(a.projectTools, /[,\n]/);
  const bullets = list(a.projectPoints, "\n");
  const hasEducation = a.institution || a.degree || a.field || a.endDate || a.gpa;
  const hasProject = a.projectName || technologies.length || bullets.length;
  return {
    startedFrom: "guided",
    resumeTitle: a.targetJobRole ? `${a.targetJobRole} resume` : "My resume",
    templateId: FIRST_TEMPLATE,
    name: a.name,
    contact: {email: a.email, phone: a.phone, location: a.location},
    targetJobRole: a.targetJobRole,
    summary: "",
    education: hasEducation
      ? [{institution: a.institution, degree: a.degree, field: a.field, startDate: "", endDate: a.endDate, gpa: a.gpa, bullets: []}]
      : [],
    skills: skills.length ? [{category: "Skills", items: skills}] : [],
    projects: hasProject ? [{name: a.projectName || "My project", description: "", technologies, bullets}] : [],
    experience: [], certifications: [], achievements: [], customSections: [],
    sectionOrder: ["layout", "personal", "summary", "education", "skills", "projects", "experience", "certifications", "achievements", "customSections"],
  };
}
