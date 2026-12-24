import { readFile } from 'node:fs/promises';
import { extractText, getDocumentProxy } from 'unpdf';

/** Reads the text of a PDF in /data, line by line. */
export async function readPdf(file: string): Promise<string> {
  const bytes = await readFile(new URL(`../../data/${file}`, import.meta.url));
  const { text } = await extractText(await getDocumentProxy(new Uint8Array(bytes)));
  return text.join('\n'); // one entry per page
}

export type Item = { number: number; title: string; body: string };

/**
 * Splits text at lines such as "3. Sick leave". Used for policy sections and job requirements.
 * The numbers must count up 1, 2, 3, so other lines that begin with a number are not split.
 */
export function splitNumbered(text: string): Item[] {
  const items: Item[] = [];
  for (const line of text.split('\n')) {
    const match = line.trim().match(/^(\d+)\.\s+(.+)$/);
    const last = items.at(-1);
    if (match && Number(match[1]) === (last?.number ?? 0) + 1) {
      items.push({ number: Number(match[1]), title: match[2]!, body: '' });
    } else if (last) {
      last.body = `${last.body}\n${line}`.trim();
    }
  }
  return items;
}

// Line breaks, letter case and curly quotes can differ between a PDF and the LLM's copy of it.
const simplify = (text: string) =>
  text.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, '-').replace(/\s+/g, ' ').trim();

/** The plain-rule check on the LLM: does this quote really appear in the source? */
export function quoteExists(quote: string, source: string): boolean {
  const wanted = simplify(quote);
  // A very short "quote" such as "the" would match almost anything.
  return wanted.length >= 8 && simplify(source).includes(wanted);
}
