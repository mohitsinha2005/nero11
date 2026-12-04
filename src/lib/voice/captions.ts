export interface Caption {
  role: "user" | "assistant";
  text: string;
  startMs: number;
  endMs: number;
}
export function appendCaption(rows: Caption[], fragment: Caption): Caption[] {
  const next = rows.map((row) => ({ ...row }));
  const match = next.findLast(
    (row) =>
      row.role === fragment.role &&
      fragment.startMs <= row.endMs + 1400 &&
      fragment.endMs >= row.startMs,
  );
  if (match) {
    match.text += fragment.text;
    match.startMs = Math.min(match.startMs, fragment.startMs);
    match.endMs = Math.max(match.endMs, fragment.endMs);
  } else next.push(fragment);
  return next.sort((a, b) => a.startMs - b.startMs).slice(-80);
}
export function billableVoiceSeconds(reportedSeconds: number): number {
  return Math.max(
    15,
    Number.isFinite(reportedSeconds) && reportedSeconds >= 0 ? reportedSeconds : 0,
  );
}
