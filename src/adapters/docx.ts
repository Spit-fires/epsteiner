import * as fs from 'fs/promises';
import { RedactionOptions } from '../core/types';
import { Redactor } from '../core/redactor';
import { generateOutputPath } from './txt';

interface TextNodeRange {
  start: number;
  end: number;
  output: string;
}

interface ParagraphRanges {
  nodes: TextNodeRange[];
}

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
  const redactedXml = redactDocumentXml(documentXml, redactor);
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

function redactDocumentXml(documentXml: string, redactor: Redactor): string {
  const paragraphs: ParagraphRanges[] = [];
  let originalText = '';
  let paragraphIndex = 0;

  for (const match of documentXml.matchAll(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g)) {
    if (paragraphIndex++ > 0) {
      originalText += '\n';
    }

    const paragraph: ParagraphRanges = { nodes: [] };
    match[0].replace(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g, (_textNode, encodedText: string) => {
      const text = decodeXml(encodedText);
      const start = originalText.length;
      originalText += text;
      paragraph.nodes.push({ start, end: originalText.length, output: '' });
      return _textNode;
    });
    paragraphs.push(paragraph);
  }

  if (paragraphs.length === 0 || originalText.length === 0) {
    return documentXml;
  }

  const nodes = paragraphs.flatMap(paragraph => paragraph.nodes);
  let nodeIndex = 0;
  for (const segment of redactor.redactTextWithRanges(originalText)) {
    while (nodeIndex < nodes.length && nodes[nodeIndex].end <= segment.start) {
      nodeIndex++;
    }

    if (segment.text.length === segment.end - segment.start) {
      let currentNodeIndex = nodeIndex;
      let lastNodeIndex = nodeIndex;
      while (currentNodeIndex < nodes.length && nodes[currentNodeIndex].start < segment.end) {
        const node = nodes[currentNodeIndex];
        const start = Math.max(node.start, segment.start);
        const end = Math.min(node.end, segment.end);
        if (start < end) {
          node.output += segment.text.slice(start - segment.start, end - segment.start);
          lastNodeIndex = currentNodeIndex;
        }
        currentNodeIndex++;
      }
      nodeIndex = lastNodeIndex;
    } else {
      const node = nodes[nodeIndex];
      if (node) {
        node.output += segment.text;
      }
    }
  }

  let paragraphRangeIndex = 0;
  return documentXml.replace(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g, paragraphXml => {
    const ranges = paragraphs[paragraphRangeIndex++];
    let textNodeIndex = 0;
    return paragraphXml.replace(
      /(<w:t\b[^>]*>)[\s\S]*?(<\/w:t>)/g,
      (_textNode, openingTag: string, closingTag: string) => {
        const text = ranges.nodes[textNodeIndex++].output;
        return `${openingTag}${encodeXml(text)}${closingTag}`;
      },
    );
  });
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
