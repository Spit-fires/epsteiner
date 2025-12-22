import { RedactionOptions, RedactionConfig, TextSegment, WordToken, DEFAULT_OPTIONS } from './types';
import { SeededRandom } from './random';

export class Redactor {
  private config: RedactionConfig;
  private rng: SeededRandom;

  constructor(options: Partial<RedactionOptions> = {}) {
    this.config = { ...DEFAULT_OPTIONS, ...options };
    this.rng = new SeededRandom(this.config.seed);
  }

  redactText(text: string): TextSegment[] {
    const tokens = this.tokenize(text);
    const contentTokens = tokens.filter(t => !t.isWhitespace && !t.isPunctuation);

    const redactedIndices = this.selectRedactedTokens(contentTokens);
    const redactedSet = new Set(redactedIndices);

    return this.buildSegments(tokens, redactedSet);
  }

  private tokenize(text: string): WordToken[] {
    const tokens: WordToken[] = [];
    const wordPattern = /\S+|\s+/g;
    let match: RegExpExecArray | null;
    let index = 0;

    while ((match = wordPattern.exec(text)) !== null) {
      const word = match[0];
      const isWhitespace = /^\s+$/.test(word);
      const isPunctuation = !isWhitespace && /^[^\w\s]+$/.test(word);

      tokens.push({
        word,
        index: index++,
        isWhitespace,
        isPunctuation,
      });
    }

    return tokens;
  }

  private selectRedactedTokens(contentTokens: WordToken[]): number[] {
    const totalContent = contentTokens.length;

    let targetRedact: number;
    if (this.config.keepWords !== undefined) {
      targetRedact = Math.max(0, totalContent - this.config.keepWords);
    } else {
      targetRedact = Math.floor(totalContent * this.config.ratio);
    }

    targetRedact = Math.min(targetRedact, totalContent);

    const indices = contentTokens.map(t => t.index);
    return this.rng.sample(indices, targetRedact);
  }

  private buildSegments(tokens: WordToken[], redactedSet: Set<number>): TextSegment[] {
    if (this.config.mode === 'word') {
      return this.buildWordSegments(tokens, redactedSet);
    } else {
      return this.buildSpanSegments(tokens, redactedSet);
    }
  }

  private buildWordSegments(tokens: WordToken[], redactedSet: Set<number>): TextSegment[] {
    const segments: TextSegment[] = [];

    for (const token of tokens) {
      if (token.isWhitespace || token.isPunctuation) {
        segments.push({ text: token.word, isRedacted: false });
      } else {
        const isRedacted = redactedSet.has(token.index);
        segments.push({
          text: isRedacted ? this.maskWord(token.word) : token.word,
          isRedacted,
        });
      }
    }

    return segments;
  }

  private buildSpanSegments(tokens: WordToken[], redactedSet: Set<number>): TextSegment[] {
    const segments: TextSegment[] = [];
    let currentSegment: { text: string; isRedacted: boolean } | null = null;

    for (const token of tokens) {
      const isRedacted = redactedSet.has(token.index);
      const text = token.isWhitespace || token.isPunctuation
        ? token.word
        : isRedacted
          ? this.maskWord(token.word)
          : token.word;

      if (currentSegment === null) {
        currentSegment = { text, isRedacted };
      } else if (currentSegment.isRedacted === isRedacted) {
        currentSegment.text += text;
      } else {
        segments.push(currentSegment);
        currentSegment = { text, isRedacted };
      }
    }

    if (currentSegment !== null) {
      segments.push(currentSegment);
    }

    return segments;
  }

  private maskWord(word: string): string {
    if (this.config.mask === '[REDACTED]') {
      return '[REDACTED]';
    }
    return this.config.mask.repeat(word.length);
  }

  getConfig(): RedactionConfig {
    return { ...this.config };
  }
}
