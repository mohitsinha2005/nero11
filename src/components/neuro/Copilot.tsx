import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Mic,
  MicOff,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useSpeech } from "@/hooks/use-speech";
import { liveAnswer } from "@/lib/live-apis";
import { routingText, trimHistory } from "@/lib/neuroroute/conversation";
import {
  GENERIC_ANSWER,
  run as runLocalEngine,
  type InferenceResult,
} from "@/lib/neuroroute/engine";
import { createCopilotReport, deliverReport } from "@/lib/neuroroute/report";
import { scanInput } from "@/lib/neuroroute/security";

interface Meta {
  tier: string;
  route: string[];
  latencyMs: number;
  costUsd: number;
  escalations: number;
  why: string;
  stopReason: string;
  confidence: number;
  engine: "cloud" | "local";
}
interface Msg {
  id: number;
  role: "user" | "assistant";
  content: string;
  meta?: Meta;
  error?: boolean;
  redactions?: string[];
}

const btn =
  "rounded-full border border-border px-3 py-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50";
const LOCAL_NO_MODEL =
  "I'm running in local mode without a language model, so I can't answer that reliably. I can fetch live weather, air quality, exchange rates, crypto prices and Wikipedia facts, and answer topics covered by the built-in knowledge base. Add a Groq key on the server for general questions.";
const LIVE_FAILED =
  "I couldn't fetch live data right now, so I won't guess. Please try again in a moment.";
const SERVICE_DOWN = "I couldn't reach the AI service just now. Please try again in a moment.";
export const WELCOME =
  "Welcome to NeuroRoute. I'm Neron. Let's start the conversation. Ask me anything.";
const STARTERS = [
  "What is the weather in New Delhi?",
  "USD to INR exchange rate today",
  "Solve 2*x + 7 = 19",
  "Explain how Raft consensus ensures safety",
  "Evaluate warfarin and aspirin bleeding risk",
];

/** Floating talking assistant: free browser STT/TTS + Groq free tier with automatic local adaptive + free live-API fallback. */
export function Copilot() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [engineMode, setEngineMode] = useState<"auto" | "local">("auto");
  const [conversation, setConversation] = useState(false);
  const [readAloud, setReadAloud] = useState(true);
  const [rate, setRate] = useState(1);
  const [voiceUri, setVoiceUri] = useState("");
  const [lang, setLang] = useState("en-US");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const msgsRef = useRef<Msg[]>([]);
  const busyRef = useRef(false);
  const idRef = useRef(0);
  const localCacheRef = useRef(new Map<string, InferenceResult>());
  const sendRef = useRef<(text: string) => void>(() => undefined);
  const startRef = useRef<() => void>(() => undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const prevSpeaking = useRef(false);

  useEffect(() => {
    msgsRef.current = msgs;
    endRef.current?.scrollIntoView?.({ block: "end" });
  }, [msgs]);
  useEffect(() => {
    if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("en"))
      setLang(navigator.language);
  }, []);

  const { supported, listening, speaking, error, voices, startListening, speak, stopSpeaking } =
    useSpeech((text, final) => {
      setInput(text);
      if (final) sendRef.current(text);
    }, lang);
  startRef.current = startListening;

  // Opening greets by voice and, where the browser can listen, starts a spoken conversation.
  const openRef = useRef(false);
  openRef.current = open;
  const openPanelRef = useRef<() => void>(() => undefined);
  openPanelRef.current = () => {
    setOpen(true);
    if (msgsRef.current.length > 0) return;
    setMsgs([{ id: ++idRef.current, role: "assistant", content: WELCOME }]);
    if (supported) setConversation(true);
    if (readAloud) {
      try {
        speak(WELCOME, voiceUri, rate);
      } catch {
        /* speech unavailable: the welcome text is already shown */
      }
    }
  };

  useEffect(() => {
    if (!open || configured !== null) return;
    fetch("/api/route")
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: { configured?: boolean }) => setConfigured(Boolean(j.configured)))
      .catch(() => setConfigured(false));
  }, [open, configured]);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (openRef.current) {
          stopSpeaking();
          setOpen(false);
        } else openPanelRef.current();
      }
    };
    const onOpenEvent = () => openPanelRef.current();
    window.addEventListener("keydown", onKey);
    window.addEventListener("neuroroute:open-copilot", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("neuroroute:open-copilot", onOpenEvent);
    };
  }, [stopSpeaking]);

  // Conversation mode: once the assistant finishes speaking, listen again automatically.
  useEffect(() => {
    if (prevSpeaking.current && !speaking && conversation && open && !busyRef.current)
      startRef.current();
    prevSpeaking.current = speaking;
  }, [speaking, conversation, open]);

  const send = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (!trimmed || busyRef.current) return;
      const sc = scanInput(trimmed);
      if (sc.blocked) {
        setMsgs((p) => [
          ...p,
          {
            id: ++idRef.current,
            role: "assistant",
            content: sc.reason ?? "Unsafe payload blocked.",
            error: true,
          },
        ]);
        setInput("");
        return;
      }

      const text = sc.clean;
      const redactions = sc.findings.map((f) => `${f.count}× ${f.type}`);
      busyRef.current = true;
      setBusy(true);
      setInput("");
      const history = trimHistory(
        msgsRef.current.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
      );
      setMsgs((p) => [
        ...p,
        {
          id: ++idRef.current,
          role: "user",
          content: text,
          ...(redactions.length ? { redactions } : {}),
        },
      ]);

      const useCloud = engineMode === "auto" && configured === true;
      try {
        let answer = "";
        let meta: Meta;
        if (useCloud) {
          const res = await fetch("/api/route", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ query: text, history, mode: "adaptive", voice: true }),
          });
          // A proxy error page is not JSON; treat it as a failed request instead of crashing.
          const j = (await res.json().catch(() => ({}))) as {
            adaptive?: (Omit<Meta, "engine"> & { answer: string }) | null;
            error?: string;
          };
          if (!res.ok || !j.adaptive) throw new Error(j.error ?? SERVICE_DOWN);
          answer = scanInput(j.adaptive.answer, 10_000).clean;
          meta = { ...j.adaptive, engine: "cloud" };
        } else {
          const effective = routingText(text, history);
          const r = runLocalEngine(effective, { cache: localCacheRef.current });
          let finalAnswer = r.answer;
          let confidence = r.confidence;
          let why = r.assessment.domains.length
            ? `${r.assessment.tier} (${r.assessment.domains.join(", ")})`
            : `${r.assessment.tier} local adaptive route`;
          if (r.assessment.liveTool) {
            try {
              finalAnswer = await liveAnswer(effective, r.assessment.liveTool);
            } catch {
              finalAnswer = LIVE_FAILED;
              confidence = 0;
              why += "; live data unavailable";
            }
          } else if (/^\s*(?:define|meaning of)\s+\w+/i.test(text)) {
            try {
              finalAnswer = await liveAnswer(text, "dictionary");
              why = `${r.assessment.tier} (Free Dictionary API)`;
            } catch {
              finalAnswer = LIVE_FAILED;
              confidence = 0;
              why += "; live dictionary unavailable";
            }
          } else if (/\b(?:research papers?|scientific papers?|openalex)\b/i.test(text)) {
            try {
              finalAnswer = await liveAnswer(text, "research");
              why = `${r.assessment.tier} (OpenAlex Research API)`;
            } catch {
              finalAnswer = LIVE_FAILED;
              confidence = 0;
              why += "; live research lookup unavailable";
            }
          } else if (r.answer.includes(GENERIC_ANSWER)) {
            finalAnswer = LOCAL_NO_MODEL;
            confidence = 0;
            why += "; no language model in local mode";
          }
          answer = scanInput(finalAnswer, 10_000).clean;
          meta = {
            tier: r.assessment.tier,
            route: r.stages.flat().map((n) => n.label),
            latencyMs: r.latencyMs,
            costUsd: r.costUsd,
            escalations: r.escalations,
            why,
            stopReason: r.stopReason,
            confidence,
            engine: "local",
          };
        }

        setMsgs((p) => [...p, { id: ++idRef.current, role: "assistant", content: answer, meta }]);
        if (readAloud) {
          try {
            speak(answer, voiceUri, rate);
          } catch {
            /* speech unavailable: the text answer is already shown */
          }
        } else if (conversation) setTimeout(() => startRef.current(), 300);
      } catch (e) {
        setMsgs((p) => [
          ...p,
          {
            id: ++idRef.current,
            role: "assistant",
            content: e instanceof Error ? e.message : "Something went wrong.",
            error: true,
          },
        ]);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [engineMode, configured, readAloud, conversation, voiceUri, rate, speak],
  );
  sendRef.current = (t) => {
    void send(t);
  };

  const totals = useMemo(() => {
    const metas = msgs.flatMap((m) => (m.meta ? [m.meta] : []));
    return {
      turns: metas.length,
      cost: metas.reduce((s, m) => s + m.costUsd, 0),
      avg: metas.length ? metas.reduce((s, m) => s + m.latencyMs, 0) / metas.length : 0,
    };
  }, [msgs]);

  async function exportChat(fmt: "txt" | "json" | "pdf") {
    const safeMsgs = msgs.map((m) => ({ ...m, content: scanInput(m.content, 10_000).clean }));
    if (fmt === "pdf") {
      setPdfBusy(true);
      try {
        const rep = createCopilotReport(safeMsgs, totals);
        const { buildReportPdf } = await import("@/lib/neuroroute/report-pdf");
        const blob = buildReportPdf(rep);
        await deliverReport(
          blob,
          `neuroroute-copilot-${new Date().toISOString().slice(0, 10)}.pdf`,
        );
      } finally {
        setPdfBusy(false);
      }
      return;
    }
    if (fmt === "json") {
      const blob = new Blob(
        [
          JSON.stringify(
            { exportedAt: new Date().toISOString(), session: totals, messages: safeMsgs },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      void deliverReport(blob, `neuroroute-copilot-${new Date().toISOString().slice(0, 10)}.json`);
      return;
    }
    const text = safeMsgs
      .map(
        (m) =>
          `${m.role === "user" ? "You" : "Neron"}: ${m.content}${m.meta ? `\n  [${m.meta.engine.toUpperCase()} · ${m.meta.tier} · ${m.meta.route.join(" > ")} · ${Math.round(m.meta.latencyMs)} ms · $${m.meta.costUsd.toFixed(6)}]` : ""}`,
      )
      .join("\n\n");
    void deliverReport(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
      `neuroroute-copilot-${new Date().toISOString().slice(0, 10)}.txt`,
    );
  }

  async function copyMessage(id: number, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        aria-label="Open Neron"
        title="Neron (Ctrl+K)"
        aria-expanded={false}
        onClick={() => openPanelRef.current()}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full bg-gradient-primary px-5 py-3 text-sm font-medium text-primary-foreground shadow-glow transition-transform hover:scale-105"
      >
        <Sparkles className="size-4" />
        <span>Neron</span>
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-label="Neron"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
      className="fixed bottom-4 right-4 z-50 flex h-[76vh] w-[min(94vw,445px)] flex-col overflow-hidden rounded-2xl border border-primary/30 bg-card/95 shadow-2xl backdrop-blur-xl"
    >
      <header className="flex items-center justify-between gap-2 border-b border-border/80 bg-background/60 p-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold">Neron</p>
            <span className="rounded-full border border-success/40 bg-success/10 px-2 py-0.5 font-mono text-[10px] font-medium text-success">
              $0 FREE
            </span>
          </div>
          <p className="truncate text-[11px] text-muted-foreground">
            {engineMode === "auto" && configured
              ? "Cloud Groq Free Tier + Browser Voice"
              : "Local Adaptive + Free Live APIs + Voice"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {configured && (
            <button
              type="button"
              onClick={() => setEngineMode((m) => (m === "auto" ? "local" : "auto"))}
              className={btn}
              title="Switch between Groq Cloud and Local Adaptive Engine"
            >
              {engineMode === "auto" ? "Cloud" : "Local"}
            </button>
          )}
          <button
            type="button"
            aria-label="Close Neron"
            aria-expanded
            onClick={() => {
              stopSpeaking();
              setOpen(false);
            }}
            className="rounded-full border border-border p-1.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm" aria-live="polite">
        {configured !== null && !(engineMode === "auto" && configured) && (
          <p className="rounded-lg border border-border p-2 text-xs text-muted-foreground">
            Local mode: there is no language model here. Live data tools and the built-in knowledge
            base only. Set GROQ_API_KEY on the server for general questions.
          </p>
        )}
        {msgs.length === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Talk naturally or type below. Turn on <strong>Conversation mode</strong> for
              hands-free back-and-forth voice talk (PII &amp; secrets are auto-masked).
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="rounded-full border border-border bg-background/70 px-2.5 py-1 text-[11px] text-muted-foreground hover:border-primary hover:text-foreground"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m) => (
          <div
            key={m.id}
            className={
              m.role === "user"
                ? "ml-8 rounded-2xl border border-primary/25 bg-primary/15 p-3"
                : `mr-4 rounded-2xl border p-3 ${m.error ? "border-destructive bg-destructive/5 text-destructive" : "border-border/70 bg-background/70"}`
            }
          >
            <p className="whitespace-pre-wrap break-words leading-relaxed">{m.content}</p>
            {m.redactions && m.redactions.length > 0 && (
              <p className="mt-1.5 inline-flex items-center gap-1 font-mono text-[10px] text-warning">
                <ShieldCheck className="size-3" /> Masked before routing: {m.redactions.join(", ")}
              </p>
            )}
            {m.meta && (
              <div className="mt-2 border-t border-border/50 pt-1.5 text-[11px] text-muted-foreground">
                <p title={m.meta.why}>
                  {m.meta.engine.toUpperCase()} · {m.meta.tier} · {m.meta.route.join(" › ")} ·{" "}
                  {Math.round(m.meta.latencyMs)} ms · ${m.meta.costUsd.toFixed(6)}
                  {m.meta.escalations > 0 ? " · escalated" : ""}
                </p>
                <p className="mt-0.5 text-[10px] opacity-80">Why: {m.meta.why}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speak(m.content, voiceUri, rate)}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] hover:border-primary hover:text-foreground"
                  >
                    <Volume2 className="size-2.5" /> Speak
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyMessage(m.id, m.content)}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] hover:border-primary hover:text-foreground"
                  >
                    {copiedId === m.id ? (
                      <>
                        <Check className="size-2.5 text-success" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-2.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {busy && <p className="text-xs text-muted-foreground">Thinking &amp; routing…</p>}
        <div ref={endRef} />
      </div>

      <div className="space-y-2 border-t border-border p-3">
        {error && (
          <p className="text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
        {supported === false && (
          <p className="text-xs text-muted-foreground">
            Voice input needs Chrome or Edge; typing &amp; spoken replies work everywhere.
          </p>
        )}
        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={input}
            maxLength={2000}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void send(input);
            }}
            placeholder={listening ? "Listening… speak now" : "Type or tap Mic to talk"}
            aria-label="Message"
            className="min-w-0 flex-1 rounded-lg border border-border bg-background p-2 text-sm"
          />
          <button
            type="button"
            onClick={startListening}
            disabled={supported === false || busy}
            aria-pressed={listening}
            aria-label={listening ? "Stop listening" : "Start voice input"}
            className={
              listening
                ? "inline-flex items-center gap-1 rounded-full border border-destructive bg-destructive/15 px-3 py-1 text-xs text-destructive"
                : `inline-flex items-center gap-1 ${btn}`
            }
          >
            {listening ? <MicOff className="size-3.5" /> : <Mic className="size-3.5" />}
            {listening ? "Stop" : "Mic"}
          </button>
          <button
            type="button"
            onClick={() => void send(input)}
            disabled={busy || !input.trim()}
            className="rounded-full bg-gradient-primary px-4 py-1 text-xs font-medium text-primary-foreground disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={conversation}
              onChange={(e) => {
                setConversation(e.target.checked);
                if (e.target.checked) setReadAloud(true);
              }}
            />{" "}
            Conversation mode
          </label>
          <label className="flex items-center gap-1">
            <input
              type="checkbox"
              checked={readAloud}
              onChange={(e) => setReadAloud(e.target.checked)}
            />{" "}
            Read aloud
          </label>
          <select
            aria-label="Copilot speed"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
          >
            <option value={0.95}>0.95×</option>
            <option value={1}>1.0×</option>
            <option value={1.15}>1.15×</option>
          </select>
          {voices.length > 0 && (
            <select
              aria-label="Copilot voice"
              value={voiceUri}
              onChange={(e) => setVoiceUri(e.target.value)}
              className="max-w-28 rounded-full border border-border bg-background px-2 py-0.5 text-[11px]"
            >
              <option value="">Default voice</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name}
                </option>
              ))}
            </select>
          )}
          {speaking && (
            <button type="button" onClick={stopSpeaking} className={btn}>
              Stop speaking
            </button>
          )}
          <button
            type="button"
            onClick={() => void exportChat("pdf")}
            disabled={!msgs.length || pdfBusy}
            className={`inline-flex items-center gap-1 ${btn}`}
          >
            <Download className="size-3" /> {pdfBusy ? "PDF…" : "PDF"}
          </button>
          <button
            type="button"
            onClick={() => void exportChat("txt")}
            disabled={!msgs.length}
            className={btn}
          >
            TXT
          </button>
          <button
            type="button"
            onClick={() => void exportChat("json")}
            disabled={!msgs.length}
            className={btn}
          >
            JSON
          </button>
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setMsgs([]);
            }}
            disabled={!msgs.length}
            className={btn}
          >
            Clear
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Session: {totals.turns} replies · ${totals.cost.toFixed(6)} · avg {Math.round(totals.avg)}{" "}
          ms · PII auto-masked.
        </p>
      </div>
    </div>
  );
}
