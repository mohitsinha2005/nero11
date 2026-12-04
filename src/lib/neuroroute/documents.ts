import { MAX_INPUT_CHARS, scanInput } from "./security";

export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_DOCUMENT_CHARS = 24000;
export const FILE_ACCEPT = ".txt,.md,.json,.csv,.py,.js,.ts,.tsx,.log,.pdf";
const EXTENSIONS = new Set(FILE_ACCEPT.split(","));

export interface DocumentContext {
  name: string;
  text: string;
  bytes: number;
  tokens: number;
  chunks: string[];
  redactions: number;
}

export function validateDocument(name: string, bytes: number): void {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  if (!EXTENSIONS.has(extension))
    throw new Error("Choose a PDF, text, Markdown, CSV, JSON, or code file.");
  if (bytes > MAX_FILE_BYTES) throw new Error("This file is too large. Maximum size: 1 MB.");
  if (bytes === 0) throw new Error("This file is empty.");
}

export function prepareDocument(name: string, text: string, bytes: number): DocumentContext {
  validateDocument(name, bytes);
  if (!text.trim())
    throw new Error("No readable text found. Scanned PDFs need OCR and are not supported.");
  if (text.length > MAX_DOCUMENT_CHARS)
    throw new Error("The document exceeds 24,000 characters. Attach a shorter excerpt.");
  if (text.includes("\u0000"))
    throw new Error("This appears to be a binary file, not readable text.");
  const scan = scanInput(text, MAX_DOCUMENT_CHARS);
  if (scan.blocked) throw new Error(scan.reason ?? "Unsafe document content detected.");
  const clean = scan.clean;
  const redactions = scan.findings.reduce((sum, finding) => sum + finding.count, 0);
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += MAX_INPUT_CHARS)
    chunks.push(clean.slice(i, i + MAX_INPUT_CHARS));
  return {
    name: scanInput(name).clean,
    text: clean,
    bytes,
    tokens: Math.ceil(clean.length / 4),
    chunks,
    redactions,
  };
}

/** Extractive retrieval only: no generated conclusions and no uploaded code execution. */
export function documentEvidence(query: string, document: DocumentContext): string {
  const terms = new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
  const passages = document.text.split(/\n\s*\n|(?<=[.!?])\s+/).filter((p) => p.trim());
  const selected = passages
    .map((text, index) => ({
      text,
      index,
      score: (text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((word) => terms.has(word))
        .length,
    }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 3);
  return `Source: ${document.name}\nRelevant excerpts (local text retrieval):\n\n${selected.map((p) => p.text.slice(0, 700)).join("\n\n")}`;
}

export const DOCUMENT_SAMPLES = [
  {
    name: "routing-api.md",
    label: "API document",
    prompt: "Summarize the routing API budget and confidence checks.",
    text: "# Routing API\n\nPOST /infer accepts a prompt and a latency budget. The router estimates complexity before selecting a model tier.\n\nConfidence checks compare the result against a target. When the score is too low, the system escalates to the next tier.\n\nA semantic cache reuses prior answers. Costs and latency are reported for each execution stage.",
  },
  {
    name: "algorithm.py",
    label: "Python code",
    prompt: "Review this Python algorithm.",
    text: "def binary_search(values, target):\n    low, high = 0, len(values) - 1\n    while low <= high:\n        mid = (low + high) // 2\n        if values[mid] == target:\n            return mid\n        if values[mid] < target:\n            low = mid + 1\n        else:\n            high = mid - 1\n    return -1\n\n# Requires a sorted input list. Complexity: O(log n).",
  },
  {
    name: "quarterly-report.csv",
    label: "Financial report",
    prompt: "Find the financial revenue and expense figures.",
    text: "quarter,revenue_usd,expenses_usd,notes\nQ1,120000,85000,First quarter financial report\nQ2,145000,96000,Revenue increased after new contracts\nQ3,162000,110000,Expenses include infrastructure investment\nQ4,180000,118000,Annual financial review pending",
  },
] as const;
