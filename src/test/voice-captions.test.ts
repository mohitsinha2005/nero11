import { describe, expect, it } from "vitest";
import { appendCaption, billableVoiceSeconds } from "@/lib/voice/captions";

describe("Live voice captions and usage", () => {
  it("preserves spaces in caption fragments", () => {
    const rows = appendCaption([{ role: "user", text: "Route ", startMs: 0, endMs: 600 }], {
      role: "user",
      text: "this request",
      startMs: 600,
      endMs: 1000,
    });
    expect(rows[0]?.text).toBe("Route this request");
  });
  it("keeps late fragments with their original speaker row", () => {
    const rows = appendCaption(
      [
        { role: "user", text: "Route ", startMs: 0, endMs: 600 },
        { role: "assistant", text: "Sure", startMs: 1500, endMs: 2000 },
      ],
      { role: "user", text: "15 + 27", startMs: 600, endMs: 1000 },
    );
    expect(rows[0]?.text).toBe("Route 15 + 27");
    expect(rows[1]?.text).toBe("Sure");
  });
  it("includes the 15-second minimum without adding it again to longer calls", () => {
    expect(billableVoiceSeconds(10)).toBe(15);
    expect(billableVoiceSeconds(90)).toBe(90);
  });
});
