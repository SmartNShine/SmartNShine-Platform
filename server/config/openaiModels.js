export const OPENAI_STANDARD_MODEL = "gpt-5.4-mini";
export const OPENAI_ADVANCED_MODEL = "gpt-5.4";
export const OPENAI_LUNA_MODEL = "gpt-6-luna";

const rates = {
  [OPENAI_STANDARD_MODEL]: {input: 0.75, output: 4.5},
  [OPENAI_ADVANCED_MODEL]: {input: 2.5, output: 15},
  [OPENAI_LUNA_MODEL]: {input: 0.1, output: 0.5},
  "gpt-4o": {input: 2.5, output: 10},
  "gpt-4o-mini": {input: 0.15, output: 0.6},
};

export const OPENAI_MODEL_IDS = ["gpt4o", ...Object.keys(rates)];

export function getInterviewTurnModel() {
  return process.env.INTERVIEW_TURN_MODEL?.trim() || OPENAI_LUNA_MODEL;
}

export function getOpenAIChatOptions(model, maxTokens) {
  return {
    model,
    max_completion_tokens: maxTokens,
    ...((model.startsWith("gpt-5.4") || model === OPENAI_LUNA_MODEL) && {
      reasoning_effort: "none",
    }),
  };
}

export function estimateOpenAICost(model, inputTokens, outputTokens) {
  const modelId = Object.keys(rates).find(
    (id) => model === id || model.startsWith(`${id}-20`)
  );
  const rate = model === "gpt4o"
    ? rates["gpt-4o"]
    : rates[modelId] ?? rates[OPENAI_STANDARD_MODEL];
  return (inputTokens * rate.input + outputTokens * rate.output) / 1_000_000;
}
