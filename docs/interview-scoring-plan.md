# Interview Scoring Redesign (v1)

Status: shipped on `feat/interview-stt-chunks` · 2026-11-28 · Decision **1A**

## Two lanes

| Lane | Source | Affects `overallScore`? |
|---|---|---|
| **Performance** | Answer content + tone/delivery + abuse hard-caps | Yes |
| **Integrity** | Existing proctoring events (`proctoringAudit`) | **No** |

Soft cheating signals (tabs, phone, gaze, screen share) stay on the integrity lane for human review. They do not rewrite content scores.

## Hard caps (server-enforced)

Applied in `applyScoreHardCaps` after the LLM evaluation:

- Severe abuse or gaming (empty / spam) → score ≤ **25**
- Mild unprofessional tone → score ≤ **50**
- Non-English answer → score ≤ **50** (communication ≤ 45)

Heuristics live in `analyzeAnswerSignals` (`delivery` + `abuse`).

## Key files

- `server/services/interview-evaluator.service.js` — signals + hard caps + session notes
- `server/services/interview-turn.service.js` — prompt + `applyScoreHardCaps` on every turn
- `server/services/interview-report.service.js` — performance notes into executive report
- `client/src/pages/InterviewResult.jsx` — Performance vs Integrity UI
- `server/tests/interview-scoring.test.js`

## Out of scope (later)

Lip-sync, reading-pattern gaze, typing sounds, essay-classifier LLM (security S3/S4) — those feed **integrity only** when built.

## Update 2026-12-24 — `evidence-v3`

Replaces the `strict-v2` answer rules. Correct short answers were capped by length, English
answers tagged as Hindi by speech-to-text were capped at 40, and long reports were cut off.

- The model lists the key points a good answer needs, marks each one, and lists factual errors
  before giving dimension scores. `finalizeAnswerEvaluation` turns that into the score; the
  model's own headline number is not used.
- Weights depend on the question: basic, advanced (level 3+) or story (behavioral / resume).
- Caps: core factual error 55 (two or more: 35), no key point covered 35, vague 50, STAR gaps
  50 / 65, not in English 40, fewer than 8 words 30, refusal 10. There are no other length caps.
- Language is judged from the words; the speech-to-text tag is only a hint.
- Competency, skill and topic scores are averages of the stored answers. The report model only
  writes the explanations (JSON mode, one retry when a reply is cut off or invalid).

Live turns: practice interviews react honestly to each answer, proctored ones stay neutral. The
next topic moves up or down one level with the last answer, skips are planned by the model too,
and a rejected or failed plan is retried once before a template question is used.

Follow-ups and time (`interview-pacing.service.js`): `totalQuestions` counts main questions only. Each may
get up to three follow-ups, asked only while the main questions still to come keep enough time, measured
at this candidate's own pace. When the plan is finished early, spare topics are opened until the chosen
duration is used, which raises the total. Sessions without `durationMinutes` predate this and finish by count.
In the overall score each main question counts once: its score is the mean of its answer and its follow-ups.

Cut-off answers: when the candidate stops before answering anything, the interviewer lets them finish
(`CONTINUE_ANSWER`, once per question). Both halves are graded together as one answer and both turns get
that grade.

Tab switches: a window blur just before the tab is hidden is part of the same departure, so it is
logged once (`useEnvironmentGuard.js`).

Topic variety: syllabus topics are shuffled per interview and topics from the candidate's last five
interviews go last (`getRecentInterviewHistory`). Their earlier questions are stored on the session
as `recentQuestions` and sent to the question prompts so they are not repeated.

Checking changes: `cd server && npm run eval:interview` grades answers of known quality
(`tests/fixtures/interview-answers.js`), then checks live reactions and the report. Run it after
changing an interview prompt, a scoring rule or the AI model. It calls OpenAI and takes about a minute.
