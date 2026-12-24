import * as path from 'path';
import { RedactionOptions } from './core/types';
import { redactTxt } from './adapters/txt';
import { redactDocx } from './adapters/docx';

export type { RedactionOptions, RedactionMode, MaskType } from './core/types';
export { Redactor } from './core/redactor';

export async function redact(inputPath: string, options: Partial<RedactionOptions> = {}): Promise<string> {
  const ext = path.extname(inputPath).toLowerCase();

  switch (ext) {
    case '.txt':
      return redactTxt(inputPath, options);
    case '.docx':
      return redactDocx(inputPath, options);
    default:
      throw new Error(`Unsupported file format: ${ext}. Supported formats: .txt, .docx`);
  }
}
