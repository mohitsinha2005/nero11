import { describe, expect, it } from "vitest";
import { MAX_INPUT_CHARS, RateLimiter, scanInput } from "@/lib/neuroroute/security";

describe("security layer", () => {
  it("redacts emails and api keys", () => {
    const r = scanInput("mail me at a.b@x.com key sk-abcdefghijklmnopqrstu");
    expect(r.clean).toBe("mail me at [EMAIL] key [SECRET]");
  });
  it("redacts only Luhn-valid card numbers", () => {
    expect(scanInput("card 4242 4242 4242 4242").clean).toContain("[CARD]");
    expect(scanInput("card 1234 5678 9012 3456").clean).not.toContain("[CARD]");
  });
  it("blocks script payloads", () => {
    expect(scanInput("<script>alert(1)</script>").blocked).toBe(true);
    expect(scanInput("What is Raft?").blocked).toBe(false);
  });
  it("truncates long input", () => {
    expect(scanInput("a".repeat(MAX_INPUT_CHARS + 5)).clean.length).toBe(MAX_INPUT_CHARS);
  });
  it("rate limiter refuses after capacity and refills", () => {
    const l = new RateLimiter(2, 1, 0);
    expect([l.take(0), l.take(0), l.take(0)]).toEqual([true, true, false]);
    expect(l.take(1000)).toBe(true);
  });
  it("redacts SSNs, Groq keys, JWTs, and private keys", () => {
    const r = scanInput(
      "ssn 123-45-6789 key gsk_testsecret1234567890 jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig1234567890",
    );
    expect(r.clean).toContain("[SSN]");
    expect(r.clean).toContain("[SECRET]");
    expect(r.clean).toContain("[TOKEN]");
    expect(r.clean).not.toContain("123-45-6789");
    expect(r.clean).not.toContain("gsk_testsecret1234567890");
  });
  it("blocks iframe and svg-handler XSS while allowing benign python snippets", () => {
    expect(scanInput('<iframe src="https://evil.test"></iframe>').blocked).toBe(true);
    expect(scanInput("<svg onload=alert(1)>").blocked).toBe(true);
    expect(scanInput("def f(x): return eval(x)").blocked).toBe(false);
  });
});
