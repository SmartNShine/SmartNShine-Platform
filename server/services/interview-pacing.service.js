/**
 * Interview pacing: what may come after an answer, and when the interview is over.
 *
 * Main questions are the planned topics and the only ones that count towards
 * `totalQuestions`. Follow-ups are extra: up to three per main question, asked only
 * while enough time is left for the main questions still to come. When the plan is
 * finished early, more topics are opened until the chosen duration is used.
 *
 * Sessions without `durationMinutes` started before this rule existed. They finish
 * the old way: every question counts, no more follow-ups.
 */

export const MAX_FOLLOW_UPS_PER_QUESTION = 3;
/** Extra topics planned per interview, used when the candidate is quick. */
export const SPARE_TOPICS = 5;

const TYPICAL_TURN_SEC = { live: 100, text: 75 };
const TURN_RANGE_SEC = [45, 150];
// A further question only makes sense with most of a turn left on the clock. The client
// closes the interview when less than a minute is left (MIN_SECONDS_FOR_NEXT_QUESTION).
const ROOM_FOR_A_TURN = 0.75;
const MIN_ROOM_SEC = 70;

const isTimed = (session) => Number(session.durationMinutes) > 0;
const isDone = (question) => Boolean(question.userAnswer || question.transcribedText || question.skipped);
const isMain = (question) => !question.isFollowUp;

export function countTrailingFollowUps(questions = []) {
  let count = 0;
  for (let index = questions.length - 1; index >= 0 && questions[index].isFollowUp; index--) count++;
  return count;
}

/** Counts shown to people: main questions only. */
export function questionProgress(session) {
  const all = session.questions || [];
  const questions = isTimed(session) ? all.filter(isMain) : all;
  return {
    answered: questions.filter((question) => isDone(question) && !question.skipped).length,
    done: questions.filter(isDone).length,
    total: session.totalQuestions || questions.length,
  };
}

/** A next question is always added together with the answer, so nothing open means the end. */
export function isInterviewFinished(session) {
  const questions = session.questions || [];
  if (!isTimed(session)) return questions.filter(isDone).length >= session.totalQuestions;
  return questions.length > 0 && questions.every(isDone);
}

export function timeLeftSec(session, now = Date.now()) {
  const elapsed = session.startedAt ? (now - new Date(session.startedAt)) / 1000 : 0;
  return session.durationMinutes * 60 - elapsed;
}

/** Seconds one turn takes for this candidate, starting from a typical turn. */
function turnPaceSec(session, now) {
  const turns = (session.questions || [])
    .filter((question) => question.startedAt && !question.skipped)
    .map((question) => (new Date(question.answeredAt || now) - new Date(question.startedAt)) / 1000);
  const typical = TYPICAL_TURN_SEC[session.mode === "text" ? "text" : "live"];
  const average = [typical, ...turns].reduce((sum, seconds) => sum + seconds, 0) / (turns.length + 1);
  return Math.min(TURN_RANGE_SEC[1], Math.max(TURN_RANGE_SEC[0], average));
}

/**
 * What may follow the question that was just answered or skipped.
 * @returns {{ next: boolean, followUp: boolean, followUpsToAim: number }}
 *   next: ask anything more at all; followUpsToAim: follow-ups per question that would
 *   use the remaining time evenly (0-3)
 */
export function nextTurnOptions(session, { skipped = false, now = Date.now() } = {}) {
  const questions = session.questions || [];
  if (!isTimed(session)) return { next: questions.length < session.totalQuestions, followUp: false, followUpsToAim: 0 };

  const asked = questions.filter(isMain).length;
  const planned = Math.max(0, session.totalQuestions - asked);
  const left = timeLeftSec(session, now);
  const pace = turnPaceSec(session, now);
  const hasSpareTopic = (session.syllabus || []).length > asked;
  const room = Math.max(MIN_ROOM_SEC, pace * ROOM_FOR_A_TURN);
  const extraTopic = !skipped && hasSpareTopic && left >= room;
  const alreadyAsked = countTrailingFollowUps(questions);
  // Turns not needed by planned questions, shared between this question and those.
  const spareTurns = alreadyAsked + left / pace - planned;
  return {
    next: planned > 0 || extraTopic,
    followUp: !skipped && (planned > 0 || extraTopic) &&
      alreadyAsked < MAX_FOLLOW_UPS_PER_QUESTION &&
      left >= pace * planned + room,
    followUpsToAim: Math.min(MAX_FOLLOW_UPS_PER_QUESTION, Math.max(0, Math.round(spareTurns / (planned + 1)))),
  };
}
