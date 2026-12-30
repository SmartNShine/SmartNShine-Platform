import catalog from "../data/careerDomains.generated.json" with {type: "json"};

// Generated from the single authoritative server/config/careerDomains.json.
export const CAREER_BRANCHES = catalog.domains;
export const CAREER_ROLES = CAREER_BRANCHES.flatMap((domain) => domain.roles);
export const ENTC_ROLES = CAREER_BRANCHES.find(
  (domain) => domain.id === "entc"
).roles;
export const SKILL_CATEGORIES = [
  ...new Set([
    "Professional Skills",
    ...CAREER_BRANCHES.flatMap((domain) => domain.skillCategories),
    "Frameworks",
    "Libraries",
    "Databases",
    "Cloud",
    "DevOps",
    "Tools",
    "Hardware Design",
    "Embedded Systems",
    "Other",
  ]),
];

export const getCareerDomain = (branch) =>
  CAREER_BRANCHES.find((domain) => domain.id === branch);

export function getCareerRoleSuggestions(
  branch,
  availableRoles = CAREER_ROLES
) {
  const roles = new Map(CAREER_ROLES.map((role) => [role.id, role]));
  for (const role of availableRoles) {
    const known =
      roles.get(role.id) ||
      CAREER_ROLES.find((entry) => entry.name === role.name);
    roles.set(role.id, {
      ...known,
      ...role,
      branch: role.branch || known?.branch,
    });
  }
  return [...roles.values()].filter(
    (role) => !branch || role.branch === branch
  );
}

export const getCareerSkillSuggestions = (branch) =>
  getCareerDomain(branch)?.skillCategories || [
    "Professional Skills",
    "Tools",
    "Other",
  ];
