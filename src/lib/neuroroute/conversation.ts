/** Conversation helpers shared by the Copilot UI and the server. Pure functions, no I/O. */
import { scanInput } from "./security";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export const MAX_HISTORY_TURNS = 8;
export const MAX_TURN_CHARS = 600;

/** Keep the last N turns and cap each turn's length (client-side, before sending). */
export function trimHistory(turns: ChatTurn[], maxTurns = MAX_HISTORY_TURNS): ChatTurn[] {
  return turns
    .slice(-maxTurns)
    .map((t) => ({ role: t.role, content: t.content.slice(0, MAX_TURN_CHARS) }));
}

/** A short question that stands on its own ("what is your name") rather than continuing the previous one. */
const STANDALONE =
  /^(?:hi|hello|hey|thanks|thank you|who|what|when|where|why|which|how|is|are|can|could|do|does|did|tell|explain|define|solve|calculate)\b/i;
const CONTINUATION = /^(?:what|how) about\b/i;

/** A very short follow-up ("and in Mumbai?") is routed using the previous user question as extra context. */
export function routingText(query: string, history: ChatTurn[] = []): string {
  const trimmed = query.trim();
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  if (words >= 6) return query;
  if (STANDALONE.test(trimmed) && !CONTINUATION.test(trimmed)) return query;
  const lastUser = [...history].reverse().find((t) => t.role === "user");
  return lastUser ? `${lastUser.content} ${query}` : query;
}

/** Server-side validation of client-supplied history: it is untrusted, so every turn is scanned and capped. */
export function sanitizeHistory(raw: unknown): { history: ChatTurn[]; error?: string } {
  if (raw === undefined || raw === null) return { history: [] };
  if (!Array.isArray(raw) || raw.length > MAX_HISTORY_TURNS)
    return { history: [], error: "history must be an array of at most 8 turns" };
  const history: ChatTurn[] = [];
  for (const item of raw as unknown[]) {
    const t = item as { role?: unknown; content?: unknown } | null;
    if (!t || (t.role !== "user" && t.role !== "assistant") || typeof t.content !== "string") {
      return {
        history: [],
        error: "each history turn needs a role (user or assistant) and text content",
      };
    }
    const scan = scanInput(t.content.slice(0, MAX_TURN_CHARS));
    if (scan.blocked)
      return { history: [], error: scan.reason ?? "history contains blocked content" };
    history.push({ role: t.role, content: scan.clean });
  }
  return { history };
}
