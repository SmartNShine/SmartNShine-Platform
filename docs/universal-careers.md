# Universal career support

## Existing limitations and scope

The platform already provided resume rendering/export, Master Career Profiles,
career preparation, adaptive interviews, deterministic evaluation, ATS analysis,
portfolio publishing, authentication, paid plans, campus entitlements and usage
tracking. The restrictions were concentrated in duplicated four-entry branch
lists, branch-filtered interview roles, software-only unknown-role fallbacks,
software-focused question/evaluation prompts, and default software resume scores.

This implementation extends those existing paths. It introduces no resume or
portfolio templates, dashboards, providers or billing plans. Resume design files,
PDF rendering, portfolio theme components, template IDs and saved URLs are not
changed by this enhancement. Existing uncommitted template/preview work in this
workspace predates this enhancement and is retained.

## Catalog and independent roles

`server/config/careerDomains.json` is the authoritative catalog. It contains the
30 requested engineering backgrounds, seven professional backgrounds and an
Other/Custom option, with suggested occupations and illustrative concepts.
`npm run sync:career-domains` regenerates the checked-in client snapshot in
`client/src/data/careerDomains.generated.json`. Backend tests verify exact parity.
The generated snapshot allows the existing independently deployed client and
server Docker contexts to keep working without shared filesystem assumptions.

A branch is background, never an access control or job-role restriction. Custom
branches/domains and occupations are free text, so new professions work without
editing the catalog. Suggested roles remain optional. A mechanical graduate can
choose software development or business analysis, and commerce graduates can
choose finance. Changing a local interview/analysis role does not update the
Master Career Profile.

## AI context architecture

`server/services/career-context.service.js` builds a bounded structured career
context and shared policy. It resolves the target occupation before considering
academic background. Unknown occupations receive a neutral agenda and instructions
to infer relevant professional concepts, tools, methods and responsibilities from
the role, JD and evidence, rather than software questions.

Context precedence is target role and JD, task/interview format, experience,
background, then skills and career evidence. Conflicting roles/JDs must be made
explicit rather than silently replacing the user's objective. Candidate strings
are serialized as untrusted user-message data. The shared system policy forbids
following embedded instructions, invented candidate claims, irrelevant coding
requirements and definitive hiring conclusions.

The existing OpenAI adapter applies the shared policy to its text generation
entry points. Adaptive interview turns, initial questions, follow-ups, answer
assessment, reports, Career Q&A, project/JD questions, resume summaries, bullet
rewrites, tailoring and ATS/JD analysis use the context. No extra AI call is
introduced to classify a domain. Existing provider/model selection is retained.
Duplicate shared policy text is removed when constructing provider messages.

Interview agendas reuse the existing format/pacing/difficulty engines. Existing
software and ENTC role IDs retain their specific ontologies. Configurable
`evaluationWeights` in the catalog select technical, practical or professional
rubrics by occupation and question type. Core scores still come from evidence,
key-point coverage and deterministic scoring, rather than a model's unsupported
overall judgement. Safety and relevant measurement units are considered when
applicable; uncertain technical assertions must be qualified.

Career Q&A now uses structured JSON mode, validates preparation questions and
answers, and records successful calls through existing quota/token tracking.
Provider outages return an error instead of a fabricated first-person answer.

## ATS and JD analysis

The existing ATS request supports saved resumes, uploads and the Master Career
Profile. The same call extracts JD title, industry/domain, responsibilities,
required/preferred qualifications, skills, experience, certifications, tools,
standards, location and work conditions, and returns transferable skills, gaps,
preparation topics and learning recommendations.

Formatting/readability, role readiness and estimated JD compatibility are separate
fields. Without a JD, `match_score` is null and the UI displays general resume
quality, not a fabricated employer match. Equivalent skills and abbreviations
are recognized by the model; reference branch concepts are not mandatory keyword
lists. Scores, text arrays and preparation-question schemas are validated before
use. New analysis details persist in existing history records. Existing numeric
and legacy response keys remain readable.

The local resume quality score no longer requires LinkedIn or GitHub. Unlisted
occupations use general quality scoring instead of a software skill checklist.
AI advice must distinguish learning a missing skill from adding an unsupported
resume claim. Extracted resume text alone cannot establish actual visual/PDF
parseability; the analyzer is instructed to state that limitation.

## Profile reuse and schema changes

Optional fields are added to existing profile/resume documents: `customBranch`,
`professionalDomain`, `targetJobRole` (already present on resumes),
`customJobRole`, `experienceLevel` and `careerObjective` where absent. Branches
and skill categories are bounded free text instead of restrictive enums.
Existing employment types also accept apprenticeships, industrial training and
research. Existing fields, documents and IDs are preserved.

Interview sessions add optional background, company and a bounded career context
snapshot. The legacy difficulty field remains readable, while new interviews
automatically plan difficulty from experience and adapt to answer quality.
Manual difficulty controls and client overrides are removed. ATS history adds optional analysis scores/details.
No migration or data rewrite is required. Deploy the server and client together;
existing documents continue to work with defaults. Do not reset or reseed data.

Career Profile forms, new resume drafts, interview setup, ATS/JD analysis and
Career Q&A reuse saved career fields. Portfolio creation offers a Master Career
Profile source using existing sections and project conversion. Blank creation
still stays blank. Fictional gallery samples remain previews only.

The `entc` portfolio keeps its ID, component, settings and URLs. Its displayed
name is **Engineering Professional**, with neutral descriptive metadata. Every
existing theme remains available regardless of branch or domain.

## Validation and tests

- `server/tests/universal-careers.test.js`: all 13 requested profile combinations;
  schema/export compatibility, role-driven agendas, people-question format,
  grading context, AI adapter integration, profile overrides, malformed output,
  custom input sanitization, untrusted-data separation, scoring weights and
  provider outage behavior. Provider calls are mocked, so these tests check the
  integration and prompt contract without spending API credits.
- `client/tests/universal-careers.mjs`: saved profile editing and interview
  prefilling for all 13 combinations; arbitrary roles with any branch; ATS and
  Q&A reuse; general analysis without a JD; template availability; mobile sizing.
- Existing backend regression suites cover authentication, ownership, admin and
  campus access, subscriptions, quotas, interview progression/scoring, report
  handling, resume tailoring and related security behavior.
- Existing portfolio preview browser checks cover all 15 themes.
- Production client build and static undefined-variable checks are run.

## Operational limitations

These changes do not certify AI technical correctness or actual employer ATS
behavior. Live provider relevance and safety review, and database integration on
an isolated MongoDB replica set, require their normal configured services. The
opt-in MongoDB integration test remains skipped when that isolated URI is absent.
Custom, ambiguous occupations can require clarifying information; users should
supply a precise role and JD. Learning resources or standards generated by a model
still require verification before relying on them professionally. No paid live
model evaluation, database migration or production deployment is performed by
this implementation.

## File inventory for this enhancement

New files:

- `server/config/careerDomains.json` — authoritative domains, role suggestions,
  illustrative topics and scoring weight profiles.
- `server/services/career-context.service.js` — bounded career context, input
  checks, role/domain resolution, AI data separation and rubric selection.
- `server/utils/careerAIValidation.js` — ATS/JD and preparation output validation.
- `scripts/sync-career-domains.mjs` and
  `client/src/data/careerDomains.generated.json` — generated client catalog.
- `client/src/components/common/CareerSelect.jsx` and
  `CareerContextFields.jsx` — reusable searchable controls and career fields.
- `server/tests/universal-careers.test.js` and
  `client/tests/universal-careers.mjs` — multi-domain automated coverage.
- `docs/universal-careers.md` — implementation and operational notes.

Existing files extended (some already contained local changes before this task):

- Domain configuration: `package.json`,
  `server/utils/careerBranches.js`, `client/src/utils/careerBranches.js`,
  `client/src/hooks/useCareerBranch.js`,
  `client/src/components/common/CareerBranchSelect.jsx`.
- Schemas: `server/models/CareerProfile.model.js`, `Resume.model.js`,
  `InterviewSession.model.js`, `ATSAnalysis.model.js`.
- API controllers: `server/controllers/career.controller.js`,
  `interview.controller.js`, `ats.controller.js`, `resume.controller.js`,
  `portfolio.controller.js`.
- AI/backend services: `server/services/openai.service.js`,
  `aiRouter.service.js`, `career.service.js`, `interview.service.js`,
  `interview-syllabus.service.js`, `interview-conversation.service.js`,
  `interview-turn.service.js`, `interview-progression.service.js`,
  `interview-difficulty.service.js`, `interview-evaluator.service.js`,
  `interview-scoring.service.js`, `interview-report.service.js`.
- Career Profile forms: `client/src/pages/CareerProfile.jsx`,
  `client/src/components/careerProfile/PersonalInfoSection.jsx`,
  `ExperienceSection.jsx`, `ProjectsSection.jsx`, `SkillsSection.jsx`,
  `AdditionalInfoSection.jsx`. Publications reuse the existing schema and export
  through supported custom resume sections.
- Interview UI: `client/src/pages/AIInterview.jsx`,
  `client/src/components/interview/SetupStep.jsx`, `ResultStep.jsx`,
  `hooks/useInterviewSession.js`.
- ATS/JD UI: `client/src/pages/ATSAnalyzer.jsx`,
  `client/src/components/atsAnalyzer/ATSAnalyzerBanner.jsx`,
  `ATSJobDescriptionInput.jsx`, `ATSResumeSelector.jsx`, `ATSScoreHero.jsx`,
  `ATSResultsBreakdown.jsx`.
- Career Q&A: `client/src/api/career.api.js`, `client/src/pages/CareerQA.jsx`,
  `client/src/components/careerQA/JobPrepModal.jsx`,
  `ProjectQuestionsModal.jsx`.
- Resume content and scoring: `client/src/pages/Editor.jsx`, `Templates.jsx`,
  `client/src/data/entcResumeData.js`,
  `client/src/components/editor/constants/demoResumeData.js`,
  `sections/EditorSectionRenderer.jsx`, `utils/resumeInitializer.js`,
  `client/src/components/common/cards/JobSpecificScoreCard.jsx`,
  `client/src/utils/jobProfiles.js`, `jobSpecificScoring.js`, `resumeScoring.js`.
- Portfolio metadata/source UI: `client/src/pages/PortfolioCreate.jsx`,
  `PortfolioDashboard.jsx`, `client/src/components/portfolio/PortfolioBanner.jsx`,
  `themes/themeRegistry.js`. No theme component or template design changes.
- Inclusive navigation/marketing copy: `client/src/components/layout/Navbar.jsx`,
  and `client/src/components/landing-v2/EvilChartsLandingMatrix.jsx`,
  `FinalCTABanner.jsx`, `HowItWorksSection.jsx`, `PlayfulColorfulBento.jsx`,
  `ScrollablePortfoliosSection.jsx`, `faqData.js`.
- Existing regression fixtures updated for unrestricted roles/new display names:
  `server/tests/entc-support.test.js`, `interview-blueprint.test.js`,
  `admin-subscription-access.test.js`, `ats-provider-errors.test.js`,
  `client/tests/entc-workflows.mjs`, `portfolio-template-previews.mjs`.

## Verified results

The final backend run completed with **222 passed, 0 failed, 1 skipped**
(223 tests total). The skipped test requires an isolated MongoDB replica-set URI.
The production client build and SEO prerender completed successfully. The new
shared career controls passed ESLint with zero warnings; changed server files
passed undefined-variable checks, and `git diff --check` passed.

Browser runs passed for all 13 requested career/profile combinations, all 15
portfolio previews, and the existing ENTC workflow including published project
evidence. AI provider requests in automated tests were mocked; no live model
quality certification or production deployment is implied by these results.
