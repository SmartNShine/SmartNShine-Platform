/**
 * Main questions and follow-ups, as people should see them.
 * A follow-up belongs to the main question before it. Sessions without
 * `durationMinutes` are older: there, follow-ups counted towards the total.
 */

const isAnswered = (q) => Boolean(q.userAnswer || q.transcribedText || q.answer);

/** "3 of 3 questions answered": follow-ups are not counted. */
export function questionProgress(session) {
  const all = session?.questions || [];
  const questions = session?.durationMinutes ? all.filter((q) => !q.isFollowUp) : all;
  return {
    answered: questions.filter(isAnswered).length,
    total: session?.totalQuestions || questions.length || 10,
  };
}

/** Labels in question order: Q1, Q1 follow-up 1, Q1 follow-up 2, Q2… */
export function questionLabels(questions = []) {
  let main = 0;
  let followUp = 0;
  return questions.map((q) => {
    if (q.isFollowUp && main) {
      followUp += 1;
      return {short: `Q${main}.${followUp}`, full: `Q${main} follow-up ${followUp}`};
    }
    main += 1;
    followUp = 0;
    return {short: `Q${main}`, full: `Q${main}`};
  });
}

/**
 * Average of one value where every main question weighs the same, however many
 * follow-ups it had. Mirrors questionThreads in the server's interview-scoring.service.js.
 * @param {(question: object) => number|null|undefined} read
 */
export function averageByMainQuestion(questions = [], read) {
  const threads = [];
  let previous = null;
  for (const q of questions) {
    const finishesPrevious = q.isFollowUp && previous?.turnDecision === "CONTINUE_ANSWER";
    previous = q;
    if ((!q.skipped && !isAnswered(q)) || finishesPrevious) continue;
    if (q.isFollowUp && threads.length) threads.at(-1).push(q);
    else threads.push([q]);
  }
  const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
  const scores = threads
    .map((thread) => thread.map((q) => (q.skipped ? 0 : read(q))).filter((value) => typeof value === "number"))
    .filter((values) => values.length)
    .map(mean);
  return scores.length ? Math.round(mean(scores)) : null;
}
