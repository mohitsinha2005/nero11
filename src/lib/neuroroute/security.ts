/** Client-side security layer: input limits, PII redaction, secret detection, rate limiting. Pure TS. */
export const MAX_INPUT_CHARS = 2000;

export interface Finding {
  type: string;
  count: number;
}
export interface ScanResult {
  clean: string;
  findings: Finding[];
  truncated: boolean;
  blocked: boolean;
  reason?: string;
}

function luhn(digits: string): boolean {
  let sum = 0,
    alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

const RULES: { type: string; re: RegExp; mask: string; check?: (m: string) => boolean }[] = [
  {
    type: "private_key",
    re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    mask: "[PRIVATE_KEY]",
  },
  {
    type: "api_key",
    re: /\b(sk-(?:proj-)?[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    mask: "[SECRET]",
  },
  {
    type: "jwt",
    re: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    mask: "[TOKEN]",
  },
  { type: "ssn", re: /\b\d{3}-\d{2}-\d{4}\b/g, mask: "[SSN]" },
  { type: "email", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, mask: "[EMAIL]" },
  {
    type: "credit_card",
    re: /\b(?:\d[ -]?){13,19}\b/g,
    mask: "[CARD]",
    check: (m) => luhn(m.replace(/\D/g, "")),
  },
  {
    type: "phone",
    re: /(?:\+\d{1,3}[ -]?)?\b\d{10}\b|\+\d{1,3}[ -]\d{3,5}[ -]\d{3,5}[ -]?\d{0,5}/g,
    mask: "[PHONE]",
  },
  { type: "ip_address", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, mask: "[IP]" },
];

const BLOCK_RE =
  /<\s*(?:script|iframe|object|embed)\b|<svg\b[^>]*\bon\w+\s*=|\b(?:javascript|vbscript):|data:text\/html|\bon(?:error|load|click|mouseover)\s*=|\bunion\s+(?:all\s+)?select\b|;\s*(?:drop|truncate)\s+table\b|\bxp_cmdshell\b/i;

export function scanInput(raw: string, maxChars = MAX_INPUT_CHARS): ScanResult {
  // strip control chars (keep newlines/tabs)
  // eslint-disable-next-line no-control-regex -- control characters are intentionally stripped from input
  let s = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  const truncated = s.length > maxChars;
  if (truncated) s = s.slice(0, maxChars);
  const findings: Finding[] = [];
  for (const r of RULES) {
    let count = 0;
    s = s.replace(r.re, (m) => {
      if (r.check && !r.check(m)) return m;
      count++;
      return r.mask;
    });
    if (count) findings.push({ type: r.type, count });
  }
  const blocked = BLOCK_RE.test(s);
  return blocked
    ? {
        clean: s,
        findings,
        truncated,
        blocked,
        reason: "Markup or SQL payload detected — request blocked",
      }
    : { clean: s, findings, truncated, blocked };
}

/** Token bucket: `capacity` requests, refilling `perSecond`. */
export class RateLimiter {
  private tokens: number;
  private last: number;
  constructor(
    private capacity: number,
    private perSecond: number,
    now = Date.now(),
  ) {
    this.tokens = capacity;
    this.last = now;
  }
  take(now = Date.now()): boolean {
    this.tokens = Math.min(
      this.capacity,
      this.tokens + ((now - this.last) / 1000) * this.perSecond,
    );
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
  remaining(): number {
    return Math.floor(this.tokens);
  }
}
