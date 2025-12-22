import * as fs from 'fs/promises';
import * as path from 'path';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { Redactor } from '../core/redactor';
import { RedactionOptions } from '../core/types';
import { generateOutputPath } from './txt';

interface ParsedDocument {
  paragraphs: ParsedParagraph[];
}

interface ParsedParagraph {
  runs: ParsedRun[];
}

interface ParsedRun {
  text: string;
  properties: any;
}

export async function redactDocx(inputPath: string, options: Partial<RedactionOptions> = {}): Promise<string> {
  const buffer = await fs.readFile(inputPath);

  const parsedDoc = await parseDocx(buffer);

  const redactor = new Redactor(options);

  const redactedParagraphs = parsedDoc.paragraphs.map(para => {
    const fullText = para.runs.map(r => r.text).join('');

    if (fullText.trim().length === 0) {
      return new Paragraph({
        children: para.runs.map(r => new TextRun({ text: r.text, ...r.properties })),
      });
    }

    const segments = redactor.redactText(fullText);

    let charIndex = 0;
    const newRuns: TextRun[] = [];

    for (const segment of segments) {
      const segmentEnd = charIndex + segment.text.length;
      let currentRunIndex = 0;
      let currentRunCharIndex = 0;

      for (let i = 0; i < para.runs.length; i++) {
        const runLength = para.runs[i].text.length;
        if (currentRunCharIndex + runLength > charIndex) {
          currentRunIndex = i;
          break;
        }
        currentRunCharIndex += runLength;
      }

      const baseProperties = para.runs[currentRunIndex]?.properties || {};
      newRuns.push(new TextRun({ text: segment.text, ...baseProperties }));
      charIndex = segmentEnd;
    }

    return new Paragraph({ children: newRuns });
  });

  const doc = new Document({
    sections: [{
      children: redactedParagraphs,
    }],
  });

  const outputBuffer = await Packer.toBuffer(doc);
  const outputPath = generateOutputPath(inputPath);
  await fs.writeFile(outputPath, outputBuffer);

  return outputPath;
}

async function parseDocx(buffer: Buffer): Promise<ParsedDocument> {
  const JSZip = (await import('jszip')).default;
  const zip = await JSZip.loadAsync(buffer);

  const documentXml = await zip.file('word/document.xml')?.async('string');
  if (!documentXml) {
    throw new Error('Invalid DOCX file: missing document.xml');
  }

  const paragraphs: ParsedParagraph[] = [];
  const paragraphMatches = documentXml.matchAll(/<w:p[^>]*>(.*?)<\/w:p>/gs);

  for (const paraMatch of paragraphMatches) {
    const paraContent = paraMatch[1];
    const runs: ParsedRun[] = [];

    const runMatches = paraContent.matchAll(/<w:r[^>]*>(.*?)<\/w:r>/gs);

    for (const runMatch of runMatches) {
      const runContent = runMatch[1];
      const textMatches = runContent.matchAll(/<w:t[^>]*>(.*?)<\/w:t>/gs);

      for (const textMatch of textMatches) {
        const text = textMatch[1]
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'");

        runs.push({ text, properties: {} });
      }
    }

    paragraphs.push({ runs });
  }

  return { paragraphs };
}
