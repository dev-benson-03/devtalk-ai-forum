/**
 * @jest-environment node
 */
import { ANALYSIS_PRICE_USD_PER_1M, usageLogFields } from "../analysis-usage";

describe("usageLogFields", () => {
  it("prices a typical analysis from the usage object", () => {
    // 2,000 prompt tokens x $0.15/1M + 400 completion tokens x $0.60/1M = $0.00054
    expect(usageLogFields({ prompt_tokens: 2_000, completion_tokens: 400, total_tokens: 2_400 })).toEqual({
      promptTokens: 2_000,
      cachedPromptTokens: 0,
      completionTokens: 400,
      totalTokens: 2_400,
      estimatedCostUsd: 0.00054,
    });
  });

  it("bills cached prompt tokens at the cached rate", () => {
    const fields = usageLogFields({
      prompt_tokens: 2_000,
      completion_tokens: 0,
      total_tokens: 2_000,
      prompt_tokens_details: { cached_tokens: 1_000 },
    });
    // 1,000 x $0.15/1M + 1,000 x $0.075/1M = $0.000225
    expect(fields).toMatchObject({ cachedPromptTokens: 1_000, estimatedCostUsd: 0.000225 });
  });

  it("never counts more cached tokens than prompt tokens", () => {
    const fields = usageLogFields({ prompt_tokens: 10, completion_tokens: 0, prompt_tokens_details: { cached_tokens: 99 } });
    expect(fields?.cachedPromptTokens).toBe(10);
  });

  it("derives totalTokens when the response leaves it out", () => {
    expect(usageLogFields({ prompt_tokens: 5, completion_tokens: 7 })?.totalTokens).toBe(12);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["not an object", "lots"],
    ["without prompt tokens", { completion_tokens: 3 }],
    ["with a negative count", { prompt_tokens: -1, completion_tokens: 3 }],
    ["with a non-numeric count", { prompt_tokens: "12", completion_tokens: 3 }],
  ])("returns undefined for usage that is %s, rather than a made-up zero", (_label, usage) => {
    expect(usageLogFields(usage)).toBeUndefined();
  });

  it("returns only numbers, so nothing else can reach the logs", () => {
    const fields = usageLogFields({ prompt_tokens: 1, completion_tokens: 1, extra: "PRIVATE" })!;
    expect(Object.values(fields).every((v) => typeof v === "number")).toBe(true);
  });

  it("uses the published gpt-4o-mini prices", () => {
    expect(ANALYSIS_PRICE_USD_PER_1M).toEqual({ input: 0.15, cachedInput: 0.075, output: 0.6 });
  });
});
