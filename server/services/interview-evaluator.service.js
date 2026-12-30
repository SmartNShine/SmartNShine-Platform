import { getInterviewRoleGuidance, careerContextData } from "./career-context.service.js";
/**
 * Interview Evaluator Service
 * Implements multi-rubric evaluation, STAR behavioral parsing,
 * buzzword fluff detection, delivery/tone signals, and abuse hard-caps.
 */

/**
 * Common technical buzzwords that candidates often drop without concrete depth
 */
const BUZZWORD_WATCHLIST = [
  "scalability", "microservices", "kubernetes", "kafka", "distributed systems",
  "high availability", "low latency", "cloud-native", "idempotency", "resilience",
  "event-driven", "nosql", "caching", "optimized", "agile", "devops", "ci/cd"
];

/** Mild toxicity / unprofessional tone (lower weight). */
// Directed phrases only: "a stupid mistake" and React "dumb components" are normal answers.
const MILD_ABUSE_RE = /\b(?:idiots?|shut up|screw (?:this|you)|waste of my time|(?:interview|question) is a (?:complete |total )?waste of time|useless (?:question|interview)|hate this (?:interview|question)|(?:you(?:'re| are)|this (?:interview |question )?is|(?:question|interview) is) (?:so |just |really )?(?:stupid|dumb))\b/gi;

/** Severe insults / hate / sexual abuse — hard-cap territory. */
const SEVERE_ABUSE_TERMS = [
  "fuck you", "fucking idiot", "kill yourself", "go die",
  "bitch", "bastard", "asshole", "motherfucker",
];

// Romanized Hindi function words and verbs that are not also English words or tech terms.
const ROMANIZED_HINDI = new Set([
  "hai", "hain", "tha", "thi", "aur", "toh", "kiya", "kiye", "karna", "karta", "karte", "karenge", "karega",
  "nahi", "nahin", "hoga", "hogi", "hota", "hoti", "mera", "meri", "mujhe", "humne", "hamne", "maine", "unhone",
  "kuch", "bohot", "bahut", "accha", "achha", "samajh", "chahiye", "bolna", "kaise", "kyunki", "isliye",
  "lekin", "magar", "yeh", "woh", "usme", "isme", "wala", "raha", "rahe", "gaya",
]);
const COMMON_ENGLISH = new Set([
  "the", "a", "an", "is", "are", "was", "were", "and", "or", "to", "of", "in", "it", "that", "this", "for", "with",
  "on", "as", "we", "i", "you", "be", "have", "has", "had", "so", "but", "if", "when", "because", "then", "they", "can", "would", "by", "from", "not",
]);

/**
 * Decide the answer's language from what was actually said. The speech-to-text
 * language tag is only a hint: it often labels Indian-accented English as Hindi.
 */
function isAnswerNonEnglish(text, detectedLanguage) {
  const letters = text.match(/\p{L}/gu) || [];
  if (!letters.length) return false;
  const nonLatin = letters.filter((letter) => !/\p{Script=Latin}/u.test(letter)).length;
  if (nonLatin / letters.length > 0.3) return true;

  const tokens = text.toLowerCase().match(/[\p{L}']+/gu) || [];
  const hindi = tokens.filter((token) => ROMANIZED_HINDI.has(token)).length;
  if (hindi >= 3 && hindi / tokens.length >= 0.08) return true;

  const taggedNonEnglish = Boolean(detectedLanguage) && detectedLanguage !== "unknown" && !/^en/i.test(detectedLanguage);
  const english = tokens.filter((token) => COMMON_ENGLISH.has(token)).length;
  return taggedNonEnglish && english / tokens.length < 0.15;
}

const FILLER_RE = /\b(um+|uh+|erm+|like|you know|basically|literally|sort of|kind of)\b/gi;

/**
 * Analyze candidate answer for observable delivery traits and buzzwords
 * @param {string} answerText
 * @param {string} questionType
 * @param {string|null} detectedLanguage
 * @returns {Object} Delivery metrics, abuse flags, buzzword flags
 */
export function analyzeAnswerSignals(answerText = "", questionType = "technical", detectedLanguage = null) {
  const text = (answerText || "").trim();
  const words = text.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const lowerText = text.toLowerCase();

  // Personal ownership vs team delegation
  const iMatches = (lowerText.match(/\b(i|my|mine|myself)\b/g) || []).length;
  const weMatches = (lowerText.match(/\b(we|our|us|team)\b/g) || []).length;
  const ownershipRatio = iMatches / Math.max(1, iMatches + weMatches);

  // Buzzword analysis
  const detectedBuzzwords = BUZZWORD_WATCHLIST.filter((bw) =>
    new RegExp(`\\b${bw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lowerText)
  );

  // Vague flag: high buzzwords but very short word count (< 35 words)
  const isVagueOrFluffy = detectedBuzzwords.length >= 2 && wordCount < 35;

  // Measurable metrics detection (numbers, percentages, milliseconds, TPS, RPS)
  const hasConcreteMetrics = /\b\d+(?:\.\d+)?(?:%|ms|s|k|m|rps|qps|users|req\/s|gb|tb)?\b/i.test(text);

  // English is required, judged from the words themselves.
  const isNonEnglishAnswer = isAnswerNonEnglish(text, detectedLanguage);

  // --- Delivery / tone heuristics ---
  const fillerMatches = lowerText.match(FILLER_RE) || [];
  const fillerCount = fillerMatches.length;
  const fillerRate = wordCount > 0 ? fillerCount / wordCount : 0;

  const sentences = text.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  const avgSentenceWords = sentences.length
    ? sentences.reduce((sum, s) => sum + s.split(/\s+/).filter(Boolean).length, 0) / sentences.length
    : wordCount;

  const hasMarkdownOrList = /(^|\n)\s*([-*•]|\d+\.)\s+|```|#{1,3}\s/.test(text);
  const formalOpeners = /\b(firstly|secondly|thirdly|in conclusion|furthermore|moreover|additionally)\b/i.test(text);
  const essayLike = wordCount >= 40 && fillerRate < 0.025 && (
    hasMarkdownOrList
    || formalOpeners
    || avgSentenceWords >= 18
  );

  const delivery = {
    fillerCount,
    fillerRate: Math.round(fillerRate * 1000) / 1000,
    avgSentenceWords: Math.round(avgSentenceWords * 10) / 10,
    essayLike,
    hasMarkdownOrList,
    spokenLikely: wordCount >= 15 && fillerRate >= 0.02 && !essayLike,
  };

  // --- Abuse / gaming ---
  const severeHits = SEVERE_ABUSE_TERMS.filter((term) => lowerText.includes(term));
  const mildHits = lowerText.match(MILD_ABUSE_RE) || [];
  const collapsed = lowerText.replace(/\s+/g, "");
  // True spam only: a single repeated character, or ≤3 distinct chars in a short blob.
  const isRepeatedCharSpam = collapsed.length >= 8 && (
    /^(.)\1+$/.test(collapsed)
    || (new Set(collapsed).size <= 3 && collapsed.length >= 8 && wordCount <= 4)
  );
  const isEmptyGaming = wordCount === 0;
  const isNearEmptyGaming = wordCount > 0 && wordCount < 4;
  const refusePatterns = wordCount < 12 && (
    /\b(i (?:do not|don['’]?t) know|no idea|idk|not sure)\b/.test(lowerText)
    || /^(?:skip|pass|next|whatever|idc)\b[\s.!]*$/.test(lowerText)
  );

  let abuseLevel = "none";
  if (severeHits.length > 0 || isRepeatedCharSpam) abuseLevel = "severe";
  else if (mildHits.length > 0) abuseLevel = "mild";

  const abuse = {
    level: abuseLevel,
    severeTerms: severeHits,
    mildTerms: mildHits,
    isEmptyGaming,
    isNearEmptyGaming,
    isRepeatedCharSpam,
    refuseToAnswer: refusePatterns,
    gaming: isEmptyGaming || isNearEmptyGaming || isRepeatedCharSpam,
  };

  return {
    wordCount,
    detectedBuzzwords,
    isVagueOrFluffy,
    hasConcreteMetrics,
    ownershipRatio: Math.round(ownershipRatio * 100),
    deliveryConfidence: wordCount >= 30 ? "high" : wordCount >= 15 ? "moderate" : "brief",
    isNonEnglishAnswer,
    detectedLanguage: detectedLanguage || null,
    delivery,
    abuse,
  };
}

/**
 * Server-side hard caps for abuse/gaming/language. Does not use proctoring.
 * @param {Object} evaluation
 * @param {Object} signals from analyzeAnswerSignals
 * @returns {Object} evaluation with caps + policy notes
 */
export function applyScoreHardCaps(evaluation = {}, signals = {}) {
  const next = {
    ...evaluation,
    strengths: [...(evaluation.strengths || [])],
    weaknesses: [...(evaluation.weaknesses || [])],
    improvementTips: [...(evaluation.improvementTips || [])],
  };

  let score = Number(next.score);
  if (!Number.isFinite(score)) score = 70;
  let communication = Number(next.communicationSignal ?? next.clarity ?? score);
  if (!Number.isFinite(communication)) communication = score;

  const policyFlags = [];
  const abuse = signals.abuse || {};
  const level = abuse.level || "none";

  if (abuse.gaming || abuse.isEmptyGaming || abuse.isNearEmptyGaming || abuse.isRepeatedCharSpam) {
    score = Math.min(score, 25);
    communication = Math.min(communication, 25);
    policyFlags.push("gaming");
    pushUnique(next.weaknesses, "Answer was empty, too short, or looked like spam rather than a real response.");
    next.feedback = "Score capped because the response did not contain a usable interview answer.";
  } else if (level === "severe") {
    score = Math.min(score, 25);
    communication = Math.min(communication, 25);
    policyFlags.push("abuse_severe");
    pushUnique(next.weaknesses, "Response included severe unprofessional or abusive language.");
    next.feedback = "Score capped due to abusive or severely unprofessional language.";
  } else if (level === "mild") {
    score = Math.min(score, 50);
    communication = Math.min(communication, 50);
    policyFlags.push("abuse_mild");
    pushUnique(next.weaknesses, "Tone was unprofessional at times.");
    if (!next.feedback) next.feedback = "Marks reduced because of unprofessional tone.";
  }

  if (signals.isNonEnglishAnswer) {
    score = Math.min(score, 50);
    communication = Math.min(communication, 45);
    policyFlags.push("non_english");
    pushUnique(next.weaknesses, "Answer was delivered in a language other than English. English is mandatory for this interview.");
    pushUnique(next.improvementTips, "Practice articulating technical solutions strictly in English.");
  }

  next.score = Math.max(0, Math.round(score));
  next.communicationSignal = Math.max(0, Math.round(communication));
  if (next.clarity != null) next.clarity = next.communicationSignal;
  next.toneScore = Number.isFinite(Number(next.toneScore))
    ? Math.min(next.toneScore, next.communicationSignal)
    : next.communicationSignal;
  next.abuseLevel = level === "none" && abuse.gaming ? "severe" : level;
  next.policyFlags = policyFlags;
  next.signals = signals;

  return next;
}

function pushUnique(list, item) {
  if (!list.includes(item)) list.push(item);
}

/**
 * Aggregate delivery/abuse notes across a session for the executive report.
 */
export function summarizeSessionPerformanceNotes(questions = []) {
  const evaluated = questions.filter((q) => q.evaluation);
  const abuseFlags = [];
  let essayLikeCount = 0;
  let fillerTotal = 0;
  let fillerAnswers = 0;
  let policyCapCount = 0;

  for (const q of evaluated) {
    const signals = q.evaluation?.signals || {};
    const abuse = signals.abuse || {};
    const delivery = signals.delivery || {};
    const flags = q.evaluation?.policyFlags || [];
    if (flags.length) policyCapCount += 1;
    if (abuse.level === "severe" || abuse.gaming) abuseFlags.push(`Q${q.questionNumber}: conduct/gaming cap applied`);
    else if (abuse.level === "mild") abuseFlags.push(`Q${q.questionNumber}: unprofessional tone`);
    if (delivery.essayLike) essayLikeCount += 1;
    if (typeof delivery.fillerCount === "number") {
      fillerTotal += delivery.fillerCount;
      fillerAnswers += 1;
    }
  }

  return {
    abuseFlags,
    essayLikeAnswers: essayLikeCount,
    avgFillersPerAnswer: fillerAnswers ? Math.round((fillerTotal / fillerAnswers) * 10) / 10 : 0,
    policyCapCount,
    hasConductIssue: abuseFlags.length > 0 || policyCapCount > 0,
  };
}

/**
 * Build evaluation prompt with strict rubrics and STAR parsing rules
 */
export function buildEvaluatorPrompt({
  question,
  answer,
  questionType = "technical",
  category = "General",
  expectedKeywords = [],
  role = "Target profession",
  experienceLevel = "mid",
  cognitiveLevel = 2,
  signals = {},
}) {
  const isBehavioral = questionType === "behavioral" || category.toLowerCase().includes("behavioral");

  const systemPrompt = `You are a Principal Engineering Interviewer and Staff Bar Raiser assessing candidates for a ${experienceLevel.toUpperCase()} target occupation provided in the user data.

${getInterviewRoleGuidance(role, experienceLevel)}

EVALUATION RUBRIC:
1. Technical Precision & Accuracy (0-100):
   - Correctness of concepts, architecture, and terminology.
   - Zero tolerance for hallucinated or factually invalid claims.

2. Depth & Trade-off Awareness (0-100):
   - Did the candidate explain WHY they chose a solution over alternatives?
   - Did they address role-relevant quality, cost, safety or operational trade-offs?

3. Evidence & Concrete Grounding (0-100):
   - Real-world specifics, metrics, edge cases, and personal technical agency.
   - Penalize generic textbook answers or unsubstantiated buzzword dropping.

${isBehavioral ? `
4. STAR Behavioral Execution (0-100):
   - Situation: Clear business/technical context?
   - Task: Specific challenge assigned to the candidate?
   - Action: WHAT DID THE CANDIDATE PERSONALLY DO? (Differentiate 'I' from 'we').
   - Result: Measurable outcome, production impact, or post-incident learning?
` : `
4. Practical Problem-Solving (0-100):
   - Feasibility of implementation, edge-case coverage, and handling of failure modes.
`}

5. Communication Signal-to-Noise (0-100):
   - Structured, concise, articulate delivery vs rambling or evasive deflection.
   - Tone: professional spoken interview style (not hostile, not scripted essay paste).

6. LANGUAGE COMPLIANCE POLICY (ENGLISH MANDATED):
   - English is strictly the required interview language for all technical and behavioral assessments.
   - Spoken answers are auto-detected.
   - If the candidate answered in English: evaluate normally on technical merit.
   - If the candidate answered in a non-English language (e.g. Hindi, Bengali, Tamil, Telugu, Spanish, Hinglish without English explanation):
     * DEDUCT MARKS HEAVILY: Deduct 25 to 40 points from the total score and cap communicationSignal at 45 max. Overall score must not exceed 50.
     * In "weaknesses", include: "Response was delivered in a non-English language. English is mandatory for this professional evaluation."
     * In "feedback", explicitly state: "Marks were deducted because the response was not delivered in English."
     * In "improvementTips", include: "Practice articulating technical solutions and trade-offs strictly in English."

OBSERVABLE SIGNALS:
- Candidate Answer Word Count: ${signals.wordCount || 0} words
- Detected Buzzwords: ${signals.detectedBuzzwords?.join(", ") || "None"}
- Has Concrete Metrics: ${signals.hasConcreteMetrics ? "Yes" : "No"}
- Target Cognitive Level: Level ${cognitiveLevel}
- Language Compliance Status: ${signals.isNonEnglishAnswer ? "⚠️ Non-English signals detected (apply score deduction)" : "English detected"}
- Delivery: fillers=${signals.delivery?.fillerCount ?? 0}, essayLike=${signals.delivery?.essayLike ? "yes" : "no"}
- Abuse heuristics: ${signals.abuse?.level || "none"}

OUTPUT FORMAT:
Respond with ONLY valid JSON:
{
  "score": 78,
  "technicalAccuracy": 80,
  "depthAndTradeoffs": 75,
  "evidenceAndGrounding": 70,
  "starOrProblemSolving": 80,
  "communicationSignal": 85,
  "toneScore": 80,
  "abuseLevel": "none",
  "deliveryFlags": [],
  "strengths": ["Specific strength quoting candidate's actual answer", "Another solid point"],
  "weaknesses": ["Specific gap or unaddressed trade-off", "Missing edge-case"],
  "missingKeywords": ["keyword1", "keyword2"],
  "suggestedAnswer": "Concise, senior-engineer ideal answer outline",
  "improvementTips": ["1 actionable advice", "Another practical recommendation"],
  "feedback": "2-sentence executive summary of the response",
  "starBreakdown": {
    "situation": "Identified context or (Missing)",
    "task": "Identified task or (Missing)",
    "action": "Personal action described or (Missing)",
    "result": "Measurable outcome or (Missing)"
  },
  "hasVagueClaim": false,
  "vagueClaimDetail": "Specific point that sounded like a buzzword without depth, or null"
}`;

  const userPrompt = `${careerContextData({ role, experienceLevel })}\n
INTERVIEW QUESTION:
"${question}" (Category: ${category}, Type: ${questionType})

CANDIDATE'S ACTUAL RESPONSE:
"${answer}"

Evaluate with rigorous senior engineering standards.`;

  return { systemPrompt, userPrompt };
}

export default {
  analyzeAnswerSignals,
  applyScoreHardCaps,
  summarizeSessionPerformanceNotes,
  buildEvaluatorPrompt,
};
