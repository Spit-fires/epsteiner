import path from 'node:path';
import { json } from '@sveltejs/kit';
import { extractDocxText, redactDocxBuffer } from '../../../adapters/docx';
import { Redactor } from '../../../core/redactor';
import type { MaskType, RedactionMode } from '../../../core/types';
import type { RequestHandler } from './$types';

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const SUPPORTED_MASKS: MaskType[] = ['█', '▇', '[REDACTED]'];

export const POST: RequestHandler = async ({ request }) => {
  const form = await request.formData();
  const upload = form.get('file');
  const pastedText = form.get('text');
  const file = upload instanceof File && upload.size > 0 ? upload : null;

  if (file && typeof pastedText === 'string' && pastedText.trim().length > 0) {
    return json({ error: 'Choose either pasted text or a file, not both.' }, { status: 400 });
  }

  if (!file && (typeof pastedText !== 'string' || pastedText.trim().length === 0)) {
    return json({ error: 'Paste some text or choose a TXT or DOCX file.' }, { status: 400 });
  }

  if (file && file.size > MAX_FILE_BYTES) {
    return json({ error: 'Files must be 4 MB or smaller.' }, { status: 413 });
  }

  const ratioValue = form.get('ratio');
  const ratio = typeof ratioValue === 'string' && ratioValue !== '' ? Number(ratioValue) : 0.9;
  if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) {
    return json({ error: 'Redaction ratio must be between 0 and 1.' }, { status: 400 });
  }

  const modeValue = form.get('mode');
  const mode: RedactionMode = modeValue === 'span' ? 'span' : 'word';
  if (modeValue !== null && modeValue !== 'word' && modeValue !== 'span') {
    return json({ error: 'Redaction mode must be word or span.' }, { status: 400 });
  }

  const maskValue = form.get('mask');
  const mask = typeof maskValue === 'string' && SUPPORTED_MASKS.includes(maskValue as MaskType)
    ? maskValue as MaskType
    : '█';
  if (maskValue !== null && (typeof maskValue !== 'string' || !SUPPORTED_MASKS.includes(maskValue as MaskType))) {
    return json({ error: 'Choose a supported redaction mask.' }, { status: 400 });
  }

  const keepWordsValue = form.get('keepWords');
  let keepWords: number | undefined;
  if (typeof keepWordsValue === 'string' && keepWordsValue !== '') {
    keepWords = Number(keepWordsValue);
    if (!Number.isInteger(keepWords) || keepWords < 0) {
      return json({ error: 'Keep words must be a non-negative whole number.' }, { status: 400 });
    }
  }

  const seedValue = form.get('seed');
  if (seedValue !== null && typeof seedValue !== 'string') {
    return json({ error: 'Seed must be text.' }, { status: 400 });
  }
  const seed = typeof seedValue === 'string' ? seedValue.slice(0, 256) : undefined;
  const options = { ratio, mode, mask, keepWords, seed };

  let output: Buffer;
  let filename: string;
  let extension = '.txt';
  if (file) {
    extension = path.extname(file.name).toLowerCase();
    if (extension !== '.txt' && extension !== '.docx') {
      return json({ error: 'Only TXT and DOCX files are supported.' }, { status: 400 });
    }

    const safeName = path.basename(file.name).replace(/[^\w.-]/g, '_');
    filename = `${path.parse(safeName).name}.redacted${extension}`;
    const content = Buffer.from(await file.arrayBuffer());
    output = extension === '.docx'
      ? await redactDocxBuffer(content, options)
      : Buffer.from(new Redactor(options).redactText(content.toString('utf-8')).map(segment => segment.text).join(''));
  } else {
    const redactor = new Redactor(options);
    output = Buffer.from(redactor.redactText(pastedText as string).map(segment => segment.text).join(''));
    filename = 'redacted.txt';
  }

  if (new URL(request.url).searchParams.get('preview') === '1') {
    const responseBody = new ArrayBuffer(output.byteLength);
    new Uint8Array(responseBody).set(output);
    return new Response(extension === '.docx' ? responseBody : output.toString('utf-8'), {
      headers: {
        'content-type': extension === '.docx'
          ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          : 'text/plain; charset=utf-8',
        'x-epsteiner-preview-format': extension.slice(1),
        'cache-control': 'no-store',
      },
    });
  }

  const contentType = filename.endsWith('.docx')
    ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    : 'text/plain; charset=utf-8';
  const responseBody = new ArrayBuffer(output.byteLength);
  new Uint8Array(responseBody).set(output);
  return new Response(responseBody, {
    headers: {
      'content-type': contentType,
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
};
