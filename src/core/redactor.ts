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
    return this.redactTextWithRanges(text).map(({ text: segmentText, isRedacted }) => ({
      text: segmentText,
      isRedacted,
    }));
  }

  redactTextWithRanges(text: string): Array<TextSegment & { start: number; end: number }> {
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
        start: match.index,
        end: match.index + word.length,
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

  private buildSegments(
    tokens: WordToken[],
    redactedSet: Set<number>,
  ): Array<TextSegment & { start: number; end: number }> {
    if (this.config.mode === 'word') {
      return this.buildWordSegments(tokens, redactedSet);
    } else {
      return this.buildSpanSegments(tokens, redactedSet);
    }
  }

  private buildWordSegments(
    tokens: WordToken[],
    redactedSet: Set<number>,
  ): Array<TextSegment & { start: number; end: number }> {
    const segments: Array<TextSegment & { start: number; end: number }> = [];

    for (const token of tokens) {
      if (token.isWhitespace || token.isPunctuation) {
        segments.push({ text: token.word, isRedacted: false, start: token.start, end: token.end });
      } else {
        const isRedacted = redactedSet.has(token.index);
        segments.push({
          text: isRedacted ? this.maskWord(token.word) : token.word,
          isRedacted,
          start: token.start,
          end: token.end,
        });
      }
    }

    return segments;
  }

  private buildSpanSegments(
    tokens: WordToken[],
    redactedSet: Set<number>,
  ): Array<TextSegment & { start: number; end: number }> {
    const segments: Array<TextSegment & { start: number; end: number }> = [];
    let currentSegment: (TextSegment & { start: number; end: number }) | null = null;

    for (const token of tokens) {
      const isRedacted = redactedSet.has(token.index);
      const text = token.isWhitespace || token.isPunctuation
        ? token.word
        : isRedacted
          ? this.maskWord(token.word)
          : token.word;

      if (currentSegment === null) {
        currentSegment = { text, isRedacted, start: token.start, end: token.end };
      } else if (currentSegment.isRedacted === isRedacted) {
        currentSegment.text += text;
        currentSegment.end = token.end;
      } else {
        segments.push(currentSegment);
        currentSegment = { text, isRedacted, start: token.start, end: token.end };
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
