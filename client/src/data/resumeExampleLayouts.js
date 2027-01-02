const releaseReview = {
  name: "Release Readiness Review",
  date: "2024",
  technologies: ["Grafana", "Terraform", "Incident Response"],
  bullets: [
    "Created a rollout checklist for 12 services covering monitoring, rollback ownership, and recovery time.",
    "Reviewed three staged releases and used incident notes to improve the team's handover checklist.",
  ],
};

const projectLeadership = {
  position: "Student Project Coordinator",
  title: "Student Project Coordinator",
  company: "Example Institute Project Society",
  startDate: "Sep 2025",
  endDate: "Mar 2026",
  bullets: [
    "Coordinated four student teams and kept their equipment bookings, review dates, and open actions in a shared tracker.",
    "Organized two practice presentations and summarized feedback on the teams' results and supporting evidence.",
    "Prepared handover notes covering materials, project files, and follow-up tasks for the next student committee.",
  ],
};

const communityWork = {
  id: "student-showcase",
  title: "Community Involvement",
  items: [{
    title: "Student Showcase Volunteer",
    subtitle: "Example Institute",
    date: "2026",
    bullets: [
      "Set up demonstration stations and prepared plain-language project summaries for visitors.",
      "Collected attendee feedback and grouped suggestions for the next showcase.",
    ],
  }],
};

// Sample layouts have different spacing. Fit the example without changing a user's resume.
export function getResumeExampleForLayout(templateId, example) {
  const id = templateId?.toLowerCase().replace(/[-_\s]/g, "");
  switch (id) {
    case "professionalv2":
      return {
        ...example,
        skills: example.skills.slice(0, example.projects.length === 2 ? 2 : 3),
        experience: example.experience.slice(0, 1),
        projects: example.projects.slice(0, 2).map((project, index) =>
          index === 1 ? {...project, bullets: project.bullets?.slice(0, 1)} : project
        ),
        certifications: [],
        achievements: [],
      };
    case "githubstyle":
      return {
        ...example,
        skills: example.skills.slice(0, 4),
        certifications: example.certifications.slice(0, 1),
        achievements: [],
      };
    case "nordicsplit":
      if (!example.branch) return example;
      return {
        ...example,
        density: example.projects.length === 2 ? "spacious" : "medium",
        customSections: [{
          id: "validation-reports",
          title: "Validation Reports",
          items: [
            "Recorded setup, source data, and test conditions alongside each set of measurements.",
            "Annotated the results to explain differences between observed performance and the initial estimates.",
          ],
        }],
      };
    case "latexacademic":
      if (!example.branch) return example;
      return {
        ...example,
        density: example.skills.length > 4 ? "compact" : "medium",
        customSections: [{
          id: "research-documentation",
          title: "Research Documentation",
          items: [
            "Maintained a notebook linking source records, setup notes, and repeated checks to the analysis tables.",
            "Archived the source data and documented assumptions and sources of variation alongside the final results.",
          ],
        }],
      };
    case "modern":
      return example.branch && example.branch !== "entc" ? {...example, density: "medium"} : example;
    case "impactpro":
      return example.branch === "entc" ? {...example, certifications: example.certifications.slice(0, 1)} : example;
    case "creative2":
      return example.branch && example.projects.length === 2 ? {...example, customSections: [communityWork]} : example;
    case "strategicleader":
    case "structuredphoto":
      if (example.branch) return {
        ...example,
        experience: [...example.experience, projectLeadership],
        customSections: [communityWork],
      };
      return id === "structuredphoto" ? {...example, projects: [...example.projects, releaseReview]} : {
        ...example,
        projects: [...example.projects, releaseReview],
        certifications: [
          ...example.certifications,
          {name: "Incident Leadership Workshop", issuer: "Example Engineering Academy", date: "2024"},
          {name: "Reliability Program Planning", issuer: "Example Engineering Academy", date: "2023"},
        ],
      };
    case "executive":
      return example.branch ? example : {...example, projects: [...example.projects, releaseReview]};
    default:
      return example;
  }
}
