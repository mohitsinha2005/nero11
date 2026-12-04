import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, FileCode2, FileJson, FileText, LoaderCircle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createReport,
  deliverReport,
  reportMarkdown,
  reportText,
  type ResultReport,
} from "@/lib/neuroroute/report";
import type { InferenceResult } from "@/lib/neuroroute/engine";

export function ReportActions({
  result,
  liveAnswer = "",
  prebuiltReport,
}: {
  result?: InferenceResult;
  liveAnswer?: string;
  prebuiltReport?: ResultReport;
}) {
  const report = useMemo(() => {
    if (prebuiltReport) return prebuiltReport;
    if (!result) throw new Error("ReportActions requires result or prebuiltReport");
    return createReport(result, liveAnswer);
  }, [result, liveAnswer, prebuiltReport]);
  const [prepared, setPrepared] = useState<{ report: ResultReport; blob: Blob } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    import("@/lib/neuroroute/report-pdf")
      .then(({ buildReportPdf }) => {
        const blob = buildReportPdf(report);
        if (active) setPrepared({ report, blob });
      })
      .catch(() => {
        if (active)
          setError("PDF unavailable. Text, Markdown, and JSON downloads are still available.");
      });
    return () => {
      active = false;
    };
  }, [report]);
  function save(blob: Blob, extension: string) {
    void deliverReport(
      blob,
      `neuroroute-result-${report.createdAt.slice(0, 10)}.${extension}`,
    )
      .then(() => {
        setSavedNotice(`Saved .${extension}`);
        setTimeout(() => setSavedNotice(""), 2400);
      })
      .catch(() => setError("Download failed. Please try again."));
  }
  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(reportMarkdown(report));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Clipboard copy unavailable in this browser.");
    }
  }
  const ready = prepared?.report === report;
  return (
    <div className="mt-5 border-t border-border pt-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] uppercase tracking-widest text-muted-foreground">
          Download verified report
        </p>
        <span className="inline-flex items-center gap-1 rounded-full border border-success/30 bg-success/10 px-2.5 py-0.5 font-mono text-[10px] text-success">
          <ShieldCheck className="size-3" /> PII redacted · 7 decisions included
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!ready}
          onClick={() => {
            if (ready && prepared) save(prepared.blob, "pdf");
          }}
        >
          {ready ? <Download /> : <LoaderCircle className="motion-safe:animate-spin" />} Download
          PDF
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            save(new Blob([reportText(report)], { type: "text/plain;charset=utf-8" }), "txt")
          }
        >
          <FileText /> Text summary
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() =>
            save(new Blob([reportMarkdown(report)], { type: "text/markdown;charset=utf-8" }), "md")
          }
        >
          <FileCode2 /> Markdown
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() =>
            save(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }), "json")
          }
        >
          <FileJson /> JSON
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => void copyMarkdown()}>
          {copied ? <Check className="text-success" /> : <Copy />}
          {copied ? "Copied!" : "Copy summary"}
        </Button>
        {savedNotice && (
          <span className="font-mono text-[11px] text-success" role="status">
            {savedNotice}
          </span>
        )}
      </div>
      {error && (
        <p className="mt-2 text-xs text-warning" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
