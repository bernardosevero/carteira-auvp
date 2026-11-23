import { describe, expect, it } from "vitest";
import { evaluateScore } from "./score";
import type { AnswerValue } from "./types";

const yes = (n: number): AnswerValue[] => Array(n).fill("yes");
const no = (n: number): AnswerValue[] => Array(n).fill("no");

describe("evaluateScore", () => {
  it("with every answer, score = Yes − No", () => {
    expect(evaluateScore([...yes(4), ...no(2)], 6, null)).toEqual({
      score: 2,
      missing: 0,
      origin: "answers",
    });
  });

  it("complete answers win over the imported score", () => {
    expect(evaluateScore([...yes(1), ...no(10)], 11, 11)).toEqual({
      score: -9,
      missing: 0,
      origin: "answers",
    });
  });

  it("partial answers fall back to the imported (unverified) score", () => {
    expect(evaluateScore(yes(3), 11, 7)).toEqual({ score: 7, missing: 8, origin: "imported" });
  });

  it("zero or negative imported score is still a score", () => {
    expect(evaluateScore([], 11, 0)).toEqual({ score: 0, missing: 11, origin: "imported" });
    expect(evaluateScore([], 11, -7)).toEqual({ score: -7, missing: 11, origin: "imported" });
  });

  it("no complete answers and no imported score → incomplete", () => {
    expect(evaluateScore(no(2), 6, null)).toEqual({
      score: null,
      missing: 4,
      origin: "incomplete",
    });
  });

  it("questionnaire without questions → score 0 from answers", () => {
    expect(evaluateScore([], 0, null)).toEqual({ score: 0, missing: 0, origin: "answers" });
  });
});
