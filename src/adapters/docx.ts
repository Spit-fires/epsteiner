import * as fs from 'fs/promises';
import { RedactionOptions } from '../core/types';
import { Redactor } from '../core/redactor';
import { generateOutputPath } from './txt';

export async function redactDocx(inputPath: string, options: Partial<RedactionOptions> = {}): Promise<string> {
  const buffer = await fs.readFile(inputPath);
  const redactedBuffer = await redactDocxBuffer(buffer, options);
  const outputPath = generateOutputPath(inputPath);
  await fs.writeFile(outputPath, redactedBuffer);
  return outputPath;
}

export async function redactDocxBuffer(
  buffer: Buffer,
  options: Partial<RedactionOptions> = {},
): Promise<Buffer> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) {
    throw new Error('Invalid DOCX file: missing document.xml');
  }

  const documentXml = await documentFile.async('string');
  const redactor = new Redactor(options);
  const redactedXml = documentXml.replace(
    /<w:p\b[^>]*>[\s\S]*?<\/w:p>/g,
    paragraph => redactParagraph(paragraph, redactor),
  );
  zip.file('word/document.xml', redactedXml);

  return zip.generateAsync({ type: 'nodebuffer' });
}

export async function extractDocxText(buffer: Buffer): Promise<string> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer);
  const documentXml = await zip.file('word/document.xml')?.async('string');
  if (!documentXml) {
    throw new Error('Invalid DOCX file: missing document.xml');
  }

  return [...documentXml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)]
    .map(paragraph =>
      [...paragraph[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map(textNode => decodeXml(textNode[1]))
        .join(''),
    )
    .join('\n');
}

function redactParagraph(paragraph: string, redactor: Redactor): string {
  const nodes: Array<{ start: number; end: number; output: string }> = [];
  let originalText = '';

  const withPlaceholders = paragraph.replace(
    /(<w:t\b[^>]*>)([\s\S]*?)(<\/w:t>)/g,
    (_match, openingTag: string, encodedText: string, closingTag: string) => {
      const text = decodeXml(encodedText);
      const start = originalText.length;
      originalText += text;
      nodes.push({ start, end: originalText.length, output: '' });
      return `${openingTag}${String(nodes.length - 1)}${closingTag}`;
    },
  );

  if (nodes.length === 0 || originalText.length === 0) {
    return paragraph;
  }

  for (const segment of redactor.redactTextWithRanges(originalText)) {
    if (segment.text.length === segment.end - segment.start) {
      for (const node of nodes) {
        const start = Math.max(node.start, segment.start);
        const end = Math.min(node.end, segment.end);
        if (start < end) {
          node.output += segment.text.slice(start - segment.start, end - segment.start);
        }
      }
    } else {
      const node = nodes.find(({ start, end }) => start <= segment.start && segment.start < end);
      if (node) {
        node.output += segment.text;
      }
    }
  }

  return withPlaceholders.replace(
    /(<w:t\b[^>]*>)(\d+)(<\/w:t>)/g,
    (_match, openingTag: string, index: string, closingTag: string) =>
      `${openingTag}${encodeXml(nodes[Number(index)].output)}${closingTag}`,
  );
}

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, entity => {
    const value = entity.slice(1, -1);
    if (value === 'lt') return '<';
    if (value === 'gt') return '>';
    if (value === 'amp') return '&';
    if (value === 'quot') return '"';
    if (value === 'apos') return "'";
    if (value.startsWith('#x')) return String.fromCodePoint(Number.parseInt(value.slice(2), 16));
    return String.fromCodePoint(Number.parseInt(value.slice(1), 10));
  });
}

function encodeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
