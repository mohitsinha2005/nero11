import { describe, expect, it } from "vitest";
import {
  documentEvidence,
  MAX_DOCUMENT_CHARS,
  MAX_FILE_BYTES,
  prepareDocument,
  validateDocument,
} from "@/lib/neuroroute/documents";
import { run } from "@/lib/neuroroute/engine";

describe("Document routing", () => {
  it("rejects documents above the 1 MB limit", () => {
    expect(MAX_FILE_BYTES).toBe(1048576);
    expect(() => validateDocument("sample.txt", 1048577)).toThrow();
    expect(() => validateDocument("sample.txt", 1048576)).not.toThrow();
  });
  it("rejects executable binaries", () => {
    expect(() => validateDocument("program.exe", 10)).toThrow();
  });
  it("rejects documents above 24000 extracted characters", () => {
    expect(MAX_DOCUMENT_CHARS).toBe(24000);
    expect(() => prepareDocument("long.txt", "x".repeat(24001), 24001)).toThrow();
  });
  it("scans and redacts beyond the prompt's first 2000 characters", () => {
    const document = prepareDocument("data.txt", "a".repeat(1995) + " secret@example.com", 2014);
    expect(document.text).not.toContain("secret@example.com");
    expect(document.redactions).toBe(1);
  });
  it("blocks unsafe markup anywhere in a file", () => {
    expect(() =>
      prepareDocument("data.txt", "a".repeat(3000) + "<script>alert(1)</script>", 3025),
    ).toThrow();
  });
  it("extracts relevant evidence from actual file contents", () => {
    const document = prepareDocument(
      "report.txt",
      "Revenue increased to 145000 dollars.\n\nOffice moved downtown.",
      70,
    );
    expect(documentEvidence("revenue", document)).toContain("Revenue increased to 145000");
  });
  it("routes code content and includes a document stage", () => {
    const document = prepareDocument(
      "sample.py",
      "def binary_search(values):\n    return values[0]",
      48,
    );
    const result = run("Review this", { document });
    expect(result.assessment.needsCode).toBe(true);
    expect(result.assessment.tier).toBe("MODERATE");
    expect(result.stages.flat().some((node) => node.kind === "document")).toBe(true);
    expect(result.answer).toContain("def binary_search");
  });
  it("does not reuse a cached answer for a different document", () => {
    const cache = new Map();
    const first = prepareDocument("one.txt", "First source content", 20);
    const second = prepareDocument("two.txt", "Second source content", 21);
    run("Summarize", { cache, document: first });
    const result = run("Summarize", { cache, document: second });
    expect(result.cacheHit).toBe(false);
    expect(result.answer).toContain("Second source content");
  });
  it("detects a JavaScript attachment without relying on Python syntax", () => {
    const document = prepareDocument("sample.js", "const square = (x) => x * x;", 28);
    const result = run("Review this", { document });
    expect(result.assessment.needsCode).toBe(true);
    expect(result.assessment.tier).toBe("MODERATE");
  });
  it("does not reuse a text cache entry for an audio request", () => {
    const cache = new Map();
    run("What is the capital of France?", { cache });
    expect(run("What is the capital of France?", { cache, modality: "audio" }).cacheHit).toBe(
      false,
    );
  });
});
