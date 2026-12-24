import { ARCHETYPES, HUMANS, QUESTIONS, scoreQuiz } from "@web/landing/mystery";
import { expect, test } from "bun:test";

test("every archetype can win the quiz", () => {
  for (const archetype of ARCHETYPES) {
    const answers = QUESTIONS.map(([, type]) => type === archetype);
    expect(scoreQuiz(answers)).toBe(archetype);
  }
});

test("a tie goes to the first archetype", () => {
  expect(scoreQuiz(QUESTIONS.map(() => false))).toBe("Workhorse");
  expect(scoreQuiz(QUESTIONS.map(() => true))).toBe("Workhorse");
});

test("the slop app lists only human contributors", () => {
  for (const [login] of HUMANS) {
    expect(login).not.toMatch(/\[bot\]$|^(dependabot|copilot|claude|cursor)/i);
  }
});
