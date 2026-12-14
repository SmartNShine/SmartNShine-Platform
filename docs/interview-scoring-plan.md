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
