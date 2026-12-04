import {
  prepareDocument,
  validateDocument,
  MAX_DOCUMENT_CHARS,
  type DocumentContext,
} from "./neuroroute/documents";

export async function readDocument(file: File): Promise<DocumentContext> {
  validateDocument(file.name, file.size);
  let text: string;
  if (file.name.toLowerCase().endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    try {
      const pdf = await task.promise;
      if (pdf.numPages > 50) throw new Error("Maximum 50 PDF pages. Attach a shorter document.");
      const pages: string[] = [];
      let length = 0;
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
          .join("");
        length += pageText.length;
        if (length > MAX_DOCUMENT_CHARS)
          throw new Error("The PDF exceeds 24,000 characters. Attach a shorter excerpt.");
        pages.push(pageText);
        page.cleanup();
      }
      text = pages.join("\n\n");
    } finally {
      await task.destroy();
    }
  } else text = await file.text();
  return prepareDocument(file.name, text, file.size);
}
