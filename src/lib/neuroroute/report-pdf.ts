import { jsPDF } from "jspdf";
import { reportText, type ResultReport } from "./report";

function themeRgb(token: string): [number, number, number] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("PDF colour preparation unavailable");
  context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  context.fillRect(0, 0, 1, 1);
  const pixel = context.getImageData(0, 0, 1, 1).data;
  return [pixel[0] ?? 0, pixel[1] ?? 0, pixel[2] ?? 0];
}

export function buildReportPdf(report: ResultReport): Blob {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const ink = themeRgb("--report-ink"),
    muted = themeRgb("--report-muted"),
    accent = themeRgb("--primary");
  const sections = new Set([
    "RESULTS SUMMARY",
    "PATHWAY DECISIONS",
    "REQUEST",
    "ANSWER",
    "LIVE DATA",
    "EXECUTION GRAPH",
    "CONFIDENCE CHECKS",
    "DISCLOSURE",
  ]);
  let y = 42;
  function header() {
    pdf.setTextColor(...accent);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(23);
    pdf.text("NeuroRoute", 18, 21);
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text("RESULT REPORT / ADAPTIVE INFERENCE", 18, 28);
    pdf.setDrawColor(...accent);
    pdf.line(18, 33, 192, 33);
  }
  header();
  const lines = reportText(report).split("\n").slice(1);
  for (const raw of lines) {
    const line = raw
      .replace(/→/g, "->")
      .replace(/—|–/g, "-")
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
    if (!line) {
      y += 3;
      continue;
    }
    const heading = sections.has(raw);
    pdf.setFont("helvetica", heading ? "bold" : "normal");
    pdf.setFontSize(heading ? 10 : 9);
    pdf.setTextColor(...(heading ? accent : ink));
    const wrapped: string[] = pdf.splitTextToSize(line, 174);
    for (const row of wrapped) {
      if (y > 273) {
        pdf.addPage();
        header();
        y = 42;
      }
      pdf.text(row, 18, y);
      y += heading ? 6 : 4.6;
    }
  }
  const pages = pdf.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.setTextColor(...muted);
    pdf.text(
      "Copyright (c) 2026 Mohit (mohitsinha2005) - Evaluation Only / Not a factual guarantee",
      18,
      287,
    );
    pdf.text(`${i} / ${pages}`, 192, 287, { align: "right" });
  }
  pdf.setProperties({
    title: "NeuroRoute result report",
    subject: "Local routing simulation",
    creator: "NeuroRoute",
  });
  return pdf.output("blob");
}
