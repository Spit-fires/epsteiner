import * as fs from 'fs/promises';
import * as path from 'path';
import { Redactor } from '../core/redactor';
import { RedactionOptions } from '../core/types';

export async function redactTxt(inputPath: string, options: Partial<RedactionOptions> = {}): Promise<string> {
  const content = await fs.readFile(inputPath, 'utf-8');

  const redactor = new Redactor(options);
  const segments = redactor.redactText(content);

  const redactedContent = segments.map(s => s.text).join('');

  const outputPath = generateOutputPath(inputPath);
  await fs.writeFile(outputPath, redactedContent, 'utf-8');

  return outputPath;
}

function generateOutputPath(inputPath: string): string {
  const dir = path.dirname(inputPath);
  const ext = path.extname(inputPath);
  const base = path.basename(inputPath, ext);
  return path.join(dir, `${base}.redacted${ext}`);
}

export { generateOutputPath };
