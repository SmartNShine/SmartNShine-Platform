import { CAREER_DOMAINS, CAREER_AI_POLICY } from "../services/career-context.service.js";

export const CAREER_BRANCHES = CAREER_DOMAINS;
export const SKILL_CATEGORIES = [...new Set(["Professional Skills", ...CAREER_DOMAINS.flatMap((domain) => domain.skillCategories), "Frameworks", "Libraries", "Databases", "Cloud", "DevOps", "Tools", "Hardware Design", "Embedded Systems", "Other"])];
// Compatibility export: context is passed as user data by AI services.
export function getResumeDomainGuidance() { return CAREER_AI_POLICY; }
