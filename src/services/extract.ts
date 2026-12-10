/**
 * Course file import: extracts plain text from PDF, DOCX and TXT files in the browser.
 * The file never leaves the student's device; only the extracted text is sent to the AI.
 * The PDF and Word libraries are loaded on demand, so they cost nothing until used.
 *
 * Scanned PDFs and photos of notes have no text layer. For those, ocrFile() renders the
 * pages to small JPEG images in the browser and asks the AI backend to read them.
 */
import { ocrImages } from './ai';

export const ACCEPT = '.pdf,.docx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/jpeg,image/png,image/webp';
export const MAX_OCR_PAGES = 20;
const OCR_BATCH = 3;      // pages per AI request (keeps each request small)
const OCR_MAX_SIDE = 1600; // px: enough to read small print, small enough to upload quickly
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_PDF_PAGES = 150;

/** 'empty': a PDF without a text layer (scanned); 'image': a photo. Both can go to ocrFile(). */
export type ExtractErrorCode = 'type' | 'size' | 'empty' | 'image' | 'read';
export class ExtractError extends Error {
  constructor(public code: ExtractErrorCode) { super(code); this.name = 'ExtractError'; }
}

function kindOf(file: File): 'pdf' | 'docx' | 'txt' | 'image' | null {
  const name = file.name.toLowerCase();
  if (/^image\/(jpeg|png|webp)$/.test(file.type) || /\.(jpe?g|png|webp)$/.test(name)) return 'image';
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.docx')) return 'docx';
  if (file.type.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md')) return 'txt';
  return null;
}

async function openPdf(file: File) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
}

async function pdfText(file: File): Promise<string> {
  const doc = await openPdf(file);
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, MAX_PDF_PAGES); n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    let line = '';
    const lines: string[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) { lines.push(line); line = ''; }
    }
    if (line) lines.push(line);
    pages.push(lines.join('\n'));
  }
  await doc.destroy();
  return pages.join('\n\n');
}

async function docxText(file: File): Promise<string> {
  const mammoth = await import('mammoth');
  const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
  return value;
}

/** Normalizes whitespace: no trailing spaces, at most one blank line in a row. */
function tidy(text: string) {
  return text.replace(/\r\n?/g, '\n').replace(/[ \t ]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function extractText(file: File): Promise<string> {
  const kind = kindOf(file);
  if (!kind) throw new ExtractError('type');
  if (file.size > MAX_FILE_BYTES) throw new ExtractError('size');
  if (kind === 'image') throw new ExtractError('image');
  let raw: string;
  try {
    raw = kind === 'pdf' ? await pdfText(file) : kind === 'docx' ? await docxText(file) : await file.text();
  } catch {
    throw new ExtractError('read');
  }
  const text = tidy(raw);
  // Scanned PDFs are images: there is no text layer to read.
  if (text.replace(/\s/g, '').length < 20) throw new ExtractError('empty');
  return text;
}

type Img = { mediaType: string; data: string };

function canvasToJpeg(canvas: HTMLCanvasElement): Img {
  const url = canvas.toDataURL('image/jpeg', 0.8);
  return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1) };
}

function scaleFor(w: number, h: number) {
  return Math.min(1, OCR_MAX_SIDE / Math.max(w, h));
}

async function imageToJpeg(file: File): Promise<Img> {
  const bitmap = await createImageBitmap(file);
  const k = scaleFor(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasToJpeg(canvas);
}

/** Number of pages ocrFile() would read (images count as one page). */
export async function ocrPageCount(file: File): Promise<number> {
  if (kindOf(file) === 'image') return 1;
  const doc = await openPdf(file);
  const n = doc.numPages;
  await doc.destroy();
  return Math.min(n, MAX_OCR_PAGES);
}

/**
 * Reads a scanned PDF (first MAX_OCR_PAGES pages) or a photo with the AI backend.
 * onProgress(done, total) is called as pages are read.
 */
export async function ocrFile(file: File, onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<string> {
  const kind = kindOf(file);
  if (kind !== 'pdf' && kind !== 'image') throw new ExtractError('type');
  if (file.size > MAX_FILE_BYTES) throw new ExtractError('size');

  const texts: string[] = [];
  if (kind === 'image') {
    onProgress(0, 1);
    const { text } = await ocrImages([await imageToJpeg(file)], signal);
    texts.push(text);
    onProgress(1, 1);
  } else {
    const doc = await openPdf(file);
    try {
      const total = Math.min(doc.numPages, MAX_OCR_PAGES);
      onProgress(0, total);
      for (let start = 1; start <= total; start += OCR_BATCH) {
        const batch: Img[] = [];
        for (let n = start; n < start + OCR_BATCH && n <= total; n++) {
          const page = await doc.getPage(n);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: Math.min(2.5, OCR_MAX_SIDE / Math.max(base.width, base.height)) });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
          batch.push(canvasToJpeg(canvas));
          page.cleanup();
        }
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const { text } = await ocrImages(batch, signal);
        texts.push(text);
        onProgress(Math.min(start + OCR_BATCH - 1, total), total);
      }
    } finally {
      await doc.destroy();
    }
  }
  const text = tidy(texts.join('\n\n'));
  if (text.replace(/\s/g, '').length < 5) throw new ExtractError('empty');
  return text;
}
