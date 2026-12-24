export type RedactionMode = 'word' | 'span';
export type MaskType = '█' | '▇' | '[REDACTED]';

export interface RedactionOptions {
  ratio: number;
  mode: RedactionMode;
  keepWords?: number;
  seed?: string;
  mask?: MaskType;
}

export interface RedactionConfig {
  ratio: number;
  mode: RedactionMode;
  keepWords: number | undefined;
  seed: string;
  mask: MaskType;
}

export interface TextSegment {
  text: string;
  isRedacted: boolean;
}

export interface WordToken {
  word: string;
  index: number;
  start: number;
  end: number;
  isWhitespace: boolean;
  isPunctuation: boolean;
}

export const DEFAULT_OPTIONS: RedactionConfig = {
  ratio: 0.9,
  mode: 'word',
  mask: '█',
  seed: Math.random().toString(36),
  keepWords: undefined,
};
