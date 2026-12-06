import { describe, expect, it } from "vitest";
import {
  MAX_HISTORY_TURNS,
  MAX_TURN_CHARS,
  routingText,
  sanitizeHistory,
  trimHistory,
  type ChatTurn,
} from "../lib/neuroroute/conversation";

describe("conversation helpers", () => {
  it("keeps only the last turns and caps their length", () => {
    const turns: ChatTurn[] = Array.from({ length: 12 }, (_, i) => ({
      role: i % 2 ? "assistant" : "user",
      content: "x".repeat(1000) + i,
    }));
    const out = trimHistory(turns);
    expect(out).toHaveLength(MAX_HISTORY_TURNS);
    expect(out.every((t) => t.content.length <= MAX_TURN_CHARS)).toBe(true);
  });

  it("expands short follow-ups with the previous user question", () => {
    const history: ChatTurn[] = [
      { role: "user", content: "What is the weather in Delhi?" },
      { role: "assistant", content: "28 degrees." },
    ];
    expect(routingText("and in Mumbai?", history)).toBe(
      "What is the weather in Delhi? and in Mumbai?",
    );
    expect(routingText("Explain how a hash map handles collisions in detail", history)).toBe(
      "Explain how a hash map handles collisions in detail",
    );
    expect(routingText("and in Mumbai?", [])).toBe("and in Mumbai?");
    // A short question that stands on its own is not glued to the previous one.
    expect(routingText("what is your name", history)).toBe("what is your name");
    expect(routingText("what about Mumbai?", history)).toBe(
      "What is the weather in Delhi? what about Mumbai?",
    );
  });

  it("validates untrusted history", () => {
    expect(sanitizeHistory(undefined).history).toEqual([]);
    expect(sanitizeHistory("nope").error).toBeTruthy();
    expect(
      sanitizeHistory(Array.from({ length: 9 }, () => ({ role: "user", content: "hi" }))).error,
    ).toBeTruthy();
    expect(sanitizeHistory([{ role: "system", content: "hi" }]).error).toBeTruthy();
    expect(sanitizeHistory([{ role: "user", content: 5 }]).error).toBeTruthy();
    expect(
      sanitizeHistory([{ role: "user", content: "<script>alert(1)</script>" }]).error,
    ).toBeTruthy();
  });

  it("masks personal data inside history", () => {
    const out = sanitizeHistory([{ role: "user", content: "my email is jane@corp.io" }]);
    expect(out.error).toBeUndefined();
    expect(out.history[0]?.content).not.toContain("jane@corp.io");
  });
});
