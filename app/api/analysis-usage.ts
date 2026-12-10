/**
 * Token usage and estimated cost of one What's Tea generation, for logs.
 *
 * Only numbers leave this module: token counts from the OpenAI response's
 * `usage` object and a cost estimate in US dollars. Never pass prompt text,
 * comments or model output here.
 *
 * The cost is an estimate from list prices, not a bill. OpenAI's usage
 * dashboard is the source of truth. Moderation calls are not counted because
 * OpenAI's moderation endpoint is free to use.
 */

/**
 * gpt-4o-mini list prices in US dollars per 1M tokens (standard API).
 * Source: https://developers.openai.com/api/docs/models/gpt-4o-mini, checked 2026-12-10.
 * Update this, and the date, when the model or OpenAI's prices change.
 */
export const ANALYSIS_PRICE_USD_PER_1M = {
  input: 0.15,
  cachedInput: 0.075,
  output: 0.6,
} as const;

export interface UsageLogFields {
  promptTokens: number;
  cachedPromptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
}

const count = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;

/**
 * Reads the `usage` object of a chat completion. Returns undefined when it is
 * missing or malformed, so the caller can log that the cost is unknown
 * instead of logging a made-up zero.
 */
export function usageLogFields(usage: unknown): UsageLogFields | undefined {
  if (typeof usage !== "object" || usage === null) return undefined;
  const u = usage as {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
    prompt_tokens_details?: { cached_tokens?: unknown } | null;
  };
  const promptTokens = count(u.prompt_tokens);
  const completionTokens = count(u.completion_tokens);
  if (promptTokens === undefined || completionTokens === undefined) return undefined;

  // Cached tokens are part of prompt_tokens, billed at the cached rate
  const cachedPromptTokens = Math.min(count(u.prompt_tokens_details?.cached_tokens) ?? 0, promptTokens);
  const totalTokens = count(u.total_tokens) ?? promptTokens + completionTokens;

  const price = ANALYSIS_PRICE_USD_PER_1M;
  const cost =
    ((promptTokens - cachedPromptTokens) * price.input +
      cachedPromptTokens * price.cachedInput +
      completionTokens * price.output) /
    1_000_000;

  return {
    promptTokens,
    cachedPromptTokens,
    completionTokens,
    totalTokens,
    // Six decimal places: a typical analysis costs well under one cent
    estimatedCostUsd: Math.round(cost * 1_000_000) / 1_000_000,
  };
}
