import { useRef, useState } from "react";
import { Paperclip, FileText, X, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DOCUMENT_SAMPLES,
  FILE_ACCEPT,
  prepareDocument,
  type DocumentContext,
} from "@/lib/neuroroute/documents";
import { readDocument } from "@/lib/read-document";

export function DocumentAttachment({
  document,
  onChange,
  disabled,
  onBusy,
}: {
  document: DocumentContext | null;
  onChange: (document: DocumentContext | null, prompt?: string) => void;
  disabled: boolean;
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function load(file: File) {
    const current = ++version.current;
    setReading(true);
    onBusy(true);
    setError(null);
    try {
      const next = await readDocument(file);
      if (version.current === current) onChange(next);
    } catch (error: unknown) {
      if (version.current === current)
        setError(error instanceof Error ? error.message : "Could not read this file.");
    } finally {
      if (version.current === current) {
        setReading(false);
        onBusy(false);
      }
    }
  }

  return (
    <div
      className="min-w-0 space-y-2"
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !reading) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (disabled || reading) return;
        const files = event.dataTransfer.files;
        if (files.length > 1) {
          setError("Attach one document at a time.");
          return;
        }
        const file = files[0];
        if (file) void load(file);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Attach document"
          disabled={disabled || reading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void load(file);
            event.target.value = "";
          }}
        />
        <Button
          variant="ghost"
          type="button"
          size="icon"
          onClick={() => input.current?.click()}
          disabled={disabled || reading}
          aria-label="Choose document"
          title="Attach document — PDF, text, CSV, JSON or code; max 1 MB"
        >
          {reading ? <Loader2 className="motion-safe:animate-spin" /> : <Paperclip />}
        </Button>
        <select
          value=""
          aria-label="Sample document"
          disabled={disabled || reading}
          className="h-8 max-w-full rounded-md border border-border bg-background px-2 text-xs text-muted-foreground"
          onChange={(event) => {
            const sample = DOCUMENT_SAMPLES.find((item) => item.name === event.target.value);
            if (!sample) return;
            setError(null);
            onChange(
              prepareDocument(
                sample.name,
                sample.text,
                new TextEncoder().encode(sample.text).length,
              ),
              sample.prompt,
            );
          }}
        >
          <option value="">Sample document</option>
          {DOCUMENT_SAMPLES.map((item) => (
            <option key={item.name} value={item.name}>
              {item.label}
            </option>
          ))}
        </select>
        <span className="text-[11px] text-muted-foreground">
          {reading
            ? "Extracting text…"
            : dragging
              ? "Drop document here"
              : "PDF / TXT / CSV / code · 1 MB max"}
        </span>
      </div>
      {document && (
        <div className="flex min-w-0 items-center gap-3 rounded-md border border-primary/40 bg-primary/5 px-3 py-2">
          <FileText className="size-5 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={document.name}>
              {document.name}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {(document.bytes / 1024).toFixed(1)} KB · ~{document.tokens.toLocaleString()} tokens ·{" "}
              {document.chunks.length} chunks
            </p>
          </div>
          <ShieldCheck className="size-4 shrink-0 text-success" aria-label="Document scanned" />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label="Remove document"
            title="Remove document"
            onClick={() => {
              version.current++;
              setError(null);
              onChange(null);
            }}
          >
            <X />
          </Button>
        </div>
      )}
      {document && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">
            Extracted text
            {document.redactions > 0 ? ` · ${document.redactions} sensitive items redacted` : ""}
          </summary>
          <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap break-words border-l border-border pl-3 font-mono">
            {document.text}
          </pre>
        </details>
      )}
      {error && (
        <p role="alert" className="text-xs text-warning">
          {error}
        </p>
      )}
    </div>
  );
}
