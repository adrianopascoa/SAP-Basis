import {
  compressImageFileToDataUrl,
  escapeHtmlText,
  parseSpreadsheetFileToHtmlTable,
} from './notebookEditor';

type PdfJsModule = typeof import('pdfjs-dist');
let pdfjsModulePromise: Promise<PdfJsModule> | null = null;

async function getPdfJsModule(): Promise<PdfJsModule> {
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = import('pdfjs-dist').then((mod) => {
      const origin =
        typeof window !== 'undefined' && window.location?.origin
          ? window.location.origin
          : '';
      mod.GlobalWorkerOptions.workerSrc = `${origin}/pdfjs/pdf.worker.min.mjs`;
      return mod;
    });
  }
  return pdfjsModulePromise;
}

export interface FilePrintoutResult {
  fileName: string;
  pageCount: number;
  htmlContent: string;
  extractedText: string;
}

const MAX_PRINTOUT_PDF_PAGES = 15;
const MAX_TEXT_PRINTOUT_CHARS = 30_000;

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

async function generatePdfPrintout(file: File): Promise<FilePrintoutResult> {
  const pdfjsLib = await getPdfJsModule();
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useWorkerFetch: false,
    maxImageSize: 20_000_000,
    disableFontFace: true,
  });

  const pdf = await loadingTask.promise;
  try {
    const totalPages = pdf.numPages;
    const renderLimit = Math.min(totalPages, MAX_PRINTOUT_PDF_PAGES);
    const pageImagesHtml: string[] = [];
    const textChunks: string[] = [];

    for (let pageNum = 1; pageNum <= renderLimit; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      try {
        // Extract searchable digital text
        const textContent = await page.getTextContent();
        const pageStrings: string[] = [];
        for (const item of textContent.items) {
          if (typeof item === 'object' && item !== null && 'str' in item) {
            const s = String((item as { str: unknown }).str || '').trim();
            if (s) pageStrings.push(s);
          }
        }
        if (pageStrings.length > 0) {
          textChunks.push(`[Página ${pageNum}] ${pageStrings.join(' ')}`);
        }

        // Render page to crisp printout image
        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = 820;
        const scale = Math.min(1.8, Math.max(1.0, targetWidth / Math.max(1, baseViewport.width)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvas, viewport }).promise;
          const imgDataUrl = canvas.toDataURL('image/webp', 0.76);
          pageImagesHtml.push(
            `<p style="margin:8px 0;"><img src="${imgDataUrl}" alt="Cópia impressa: ${escapeHtmlText(
              file.name
            )} — Página ${pageNum}" style="max-width:100%;border:1px solid #cbd5e1;border-radius:4px;" /></p>`
          );
        }
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
    }

    const extractedText = textChunks.join('\n').trim();
    const safeTitle = escapeHtmlText(file.name);
    const truncationNote =
      totalPages > renderLimit
        ? `<p><em>Exibindo ${renderLimit} de ${totalPages} páginas na cópia impressa.</em></p>`
        : '';
    const searchableHtml = extractedText
      ? `<details><summary>Texto pesquisável da impressão (${renderLimit} ${
          renderLimit === 1 ? 'página' : 'páginas'
        })</summary><p style="white-space:pre-wrap;font-size:12px;">${escapeHtmlText(
          extractedText.slice(0, MAX_TEXT_PRINTOUT_CHARS)
        )}</p></details>`
      : '';

    const htmlContent = [
      `<p><strong>Cópia Impressa:</strong> ${safeTitle} (${totalPages} ${
        totalPages === 1 ? 'página' : 'páginas'
      })</p>`,
      truncationNote,
      ...pageImagesHtml,
      searchableHtml,
    ]
      .filter(Boolean)
      .join('');

    return {
      fileName: file.name,
      pageCount: totalPages,
      htmlContent,
      extractedText,
    };
  } finally {
    await loadingTask.destroy().catch(() => {});
  }
}

export async function generateFilePrintout(file: File): Promise<FilePrintoutResult> {
  const ext = getFileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  if (mime === 'application/pdf' || ext === 'pdf') {
    return generatePdfPrintout(file);
  }

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) {
    const dataUrl = await compressImageFileToDataUrl(file);
    const safeName = escapeHtmlText(file.name);
    return {
      fileName: file.name,
      pageCount: 1,
      htmlContent: `<p><strong>Cópia Impressa:</strong> ${safeName}</p><p><img src="${dataUrl}" alt="Cópia impressa: ${safeName}" style="max-width:100%;border:1px solid #cbd5e1;border-radius:4px;" /></p>`,
      extractedText: file.name,
    };
  }

  if (['xlsx', 'xls', 'csv'].includes(ext)) {
    const tableHtml = await parseSpreadsheetFileToHtmlTable(file);
    return {
      fileName: file.name,
      pageCount: 1,
      htmlContent: `<p><strong>Cópia Impressa:</strong> ${escapeHtmlText(
        file.name
      )}</p>${tableHtml}`,
      extractedText: file.name,
    };
  }

  if (
    mime.startsWith('text/') ||
    ['txt', 'log', 'md', 'json', 'xml', 'sql', 'ini', 'yaml', 'yml', 'abap', 'ts', 'js'].includes(
      ext
    )
  ) {
    const rawText = (await file.text()).slice(0, MAX_TEXT_PRINTOUT_CHARS);
    const safeName = escapeHtmlText(file.name);
    return {
      fileName: file.name,
      pageCount: 1,
      htmlContent: `<p><strong>Cópia Impressa:</strong> ${safeName}</p><pre style="white-space:pre-wrap;border:1px solid #cbd5e1;border-radius:4px;padding:10px;">${escapeHtmlText(
        rawText || '(Arquivo vazio)'
      )}</pre>`,
      extractedText: rawText,
    };
  }

  // Fallback for DOCX or other binary document types (keeps attached file + printable summary card)
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  return {
    fileName: file.name,
    pageCount: 1,
    htmlContent: `<blockquote style="border-left:3px solid #0F62FE;padding-left:10px;"><p><strong>Cópia Impressa de Arquivo:</strong> ${escapeHtmlText(
      file.name
    )}</p><p>Tamanho: ${sizeKb} KB · Arquivo anexado acima para abertura completa.</p></blockquote>`,
    extractedText: file.name,
  };
}
