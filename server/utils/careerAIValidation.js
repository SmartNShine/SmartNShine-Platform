const stringList = (value, field) => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
    throw new Error(`Invalid AI response: ${field} must be a text list`);
  return value
    .map((item) => item.trim().slice(0, 1500))
    .filter(Boolean)
    .slice(0, 30);
};
const score = (value, field, required = false) => {
  if (value == null && !required) return null;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < 0 ||
    value > 100
  )
    throw new Error(`Invalid AI response: ${field} must be between 0 and 100`);
  return Math.round(value);
};

export function validateCareerAnalysis(
  value,
  { hasJobDescription = true } = {},
) {
  if (!value || Array.isArray(value) || typeof value !== "object")
    throw new Error("Invalid AI analysis response");
  const result = {};
  for (const field of [
    "missing_keywords",
    "present_keywords",
    "strengths",
    "improvements",
    "missing_required_skills",
    "missing_preferred_skills",
    "qualification_gaps",
    "experience_gaps",
    "transferable_skills",
    "interview_topics",
    "learning_recommendations",
    "score_explanations",
  ])
    result[field] = stringList(value[field], field);
  result.match_score = hasJobDescription
    ? score(value.match_score, "match_score", true)
    : null;
  result.formatting_score = score(
    value.formatting_score,
    "formatting_score",
    !hasJobDescription,
  );
  result.role_readiness_score = score(
    value.role_readiness_score,
    "role_readiness_score",
  );
  result.eligible = hasJobDescription && result.match_score >= 60; // Legacy API field; never a hiring verdict.
  result.analysis_mode = hasJobDescription ? "job-match" : "general-quality";
  result.score_notice =
    "Estimated compatibility and resume quality for preparation; not an employer ATS score or hiring decision.";
  if (value.jobAnalysis !== undefined) {
    if (
      !value.jobAnalysis ||
      typeof value.jobAnalysis !== "object" ||
      Array.isArray(value.jobAnalysis)
    )
      throw new Error("Invalid AI response: jobAnalysis");
    const jd = value.jobAnalysis;
    result.jobAnalysis = Object.fromEntries(
      [
        "jobTitle",
        "industry",
        "professionalDomain",
        "experience",
        "location",
        "workConditions",
      ].map((field) => [
        field,
        typeof jd[field] === "string" ? jd[field].slice(0, 1000) : "",
      ]),
    );
    for (const field of [
      "responsibilities",
      "requiredQualifications",
      "preferredQualifications",
      "technicalSkills",
      "softSkills",
      "certifications",
      "tools",
      "industryStandards",
      "keywords",
    ])
      result.jobAnalysis[field] = stringList(jd[field], field);
  }
  return result;
}

export function validateCareerQuestions(value) {
  if (
    !value ||
    !Array.isArray(value.questions) ||
    !value.questions.length ||
    value.questions.length > 20
  )
    throw new Error("AI returned an invalid question list. Please try again.");
  for (const item of value.questions)
    if (
      !item ||
      typeof item.question !== "string" ||
      !item.question.trim() ||
      item.question.length > 2000
    )
      throw new Error(
        "AI returned an invalid preparation question. Please try again.",
      );
  return value;
}
