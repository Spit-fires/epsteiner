import { Redactor } from '../src/core/redactor';

describe('Redactor', () => {
  describe('deterministic behavior', () => {
    it('should produce identical output with same seed', () => {
      const text = 'The quick brown fox jumps over the lazy dog';
      const seed = 'test-seed';

      const redactor1 = new Redactor({ seed, ratio: 0.7 });
      const redactor2 = new Redactor({ seed, ratio: 0.7 });

      const result1 = redactor1.redactText(text);
      const result2 = redactor2.redactText(text);

      expect(result1).toEqual(result2);
    });

    it('should produce different output with different seeds', () => {
      const text = 'The quick brown fox jumps over the lazy dog';

      const redactor1 = new Redactor({ seed: 'seed1', ratio: 0.7 });
      const redactor2 = new Redactor({ seed: 'seed2', ratio: 0.7 });

      const result1 = redactor1.redactText(text);
      const result2 = redactor2.redactText(text);

      expect(result1).not.toEqual(result2);
    });
  });

  describe('redaction ratio', () => {
    it('should redact approximately the specified ratio', () => {
      const text = 'one two three four five six seven eight nine ten';
      const redactor = new Redactor({ seed: 'test', ratio: 0.5 });

      const segments = redactor.redactText(text);
      const words = text.split(/\s+/);
      const redactedCount = segments.filter(s => s.isRedacted && s.text.includes('█')).length;

      expect(redactedCount).toBeCloseTo(words.length * 0.5, 1);
    });

    describe('source ranges', () => {
      it('keeps source offsets when replacement masks change text length', () => {
        const text = 'private note';
        const segments = new Redactor({
          seed: 'range-test',
          ratio: 1,
          mask: '[REDACTED]',
        }).redactTextWithRanges(text);

        expect(segments.map(segment => text.slice(segment.start, segment.end)).join('')).toBe(text);
        expect(segments.filter(segment => segment.isRedacted).map(segment => segment.text))
          .toEqual(['[REDACTED]', '[REDACTED]']);
      });
    });

    it('should respect keepWords option', () => {
      const text = 'one two three four five six seven eight nine ten';
      const keepWords = 3;
      const redactor = new Redactor({ seed: 'test', keepWords });

      const segments = redactor.redactText(text);
      const words = text.split(/\s+/);
      const unredactedCount = segments.filter(s => !s.isRedacted && /\w+/.test(s.text)).length;

      expect(unredactedCount).toBe(keepWords);
    });
  });

  describe('word mode', () => {
    it('should redact individual words', () => {
      const text = 'hello world test';
      const redactor = new Redactor({ seed: 'test', ratio: 0.66, mode: 'word' });

      const segments = redactor.redactText(text);

      const hasIndividualWords = segments.some(s =>
        s.text.match(/^\w+$/) || s.text.match(/^█+$/)
      );
      expect(hasIndividualWords).toBe(true);
    });

    it('should preserve whitespace and punctuation', () => {
      const text = 'Hello , world ! How are you ?';
      const redactor = new Redactor({ seed: 'test', ratio: 0.5, mode: 'word' });

      const segments = redactor.redactText(text);
      const reconstructed = segments.map(s => s.text).join('');

      const originalSpaces = text.match(/\s/g)?.length || 0;
      const reconstructedSpaces = reconstructed.match(/\s/g)?.length || 0;

      expect(reconstructedSpaces).toBe(originalSpaces);
      expect(reconstructed).toContain(',');
      expect(reconstructed).toContain('!');
      expect(reconstructed).toContain('?');
    });
  });

  describe('span mode', () => {
    it('should group consecutive redactions', () => {
      const text = 'one two three four five six seven eight nine ten eleven twelve';
      const redactor = new Redactor({ seed: 'test', ratio: 0.9, mode: 'span' });

      const segments = redactor.redactText(text);

      const wordModeRedactor = new Redactor({ seed: 'test', ratio: 0.9, mode: 'word' });
      const wordSegments = wordModeRedactor.redactText(text);

      expect(segments.length).toBeLessThan(wordSegments.length);
    });
  });

  describe('mask types', () => {
    it('should use block character mask', () => {
      const text = 'hello world';
      const redactor = new Redactor({ seed: 'test', ratio: 1.0, mask: '█' });

      const segments = redactor.redactText(text);
      const redactedText = segments.map(s => s.text).join('');

      expect(redactedText).toContain('█');
    });

    it('should use alternative block character mask', () => {
      const text = 'hello world';
      const redactor = new Redactor({ seed: 'test', ratio: 1.0, mask: '▇' });

      const segments = redactor.redactText(text);
      const redactedText = segments.map(s => s.text).join('');

      expect(redactedText).toContain('▇');
    });

    it('should use text mask', () => {
      const text = 'hello world';
      const redactor = new Redactor({ seed: 'test', ratio: 1.0, mask: '[REDACTED]' });

      const segments = redactor.redactText(text);
      const redactedText = segments.map(s => s.text).join('');

      expect(redactedText).toContain('[REDACTED]');
    });

    it('should match character count for block masks', () => {
      const text = 'hello';
      const redactor = new Redactor({ seed: 'test', ratio: 1.0, mask: '█', mode: 'word' });

      const segments = redactor.redactText(text);
      const redactedWord = segments.find(s => s.isRedacted && s.text.includes('█'));

      expect(redactedWord?.text.length).toBe(5);
    });
  });

  describe('edge cases', () => {
    it('should handle empty text', () => {
      const text = '';
      const redactor = new Redactor({ seed: 'test' });

      const segments = redactor.redactText(text);

      expect(segments).toHaveLength(0);
    });

    it('should handle text with only whitespace', () => {
      const text = '   \n\n   ';
      const redactor = new Redactor({ seed: 'test' });

      const segments = redactor.redactText(text);
      const reconstructed = segments.map(s => s.text).join('');

      expect(reconstructed).toBe(text);
    });

    it('should handle text with only punctuation', () => {
      const text = '...!!!???';
      const redactor = new Redactor({ seed: 'test' });

      const segments = redactor.redactText(text);
      const reconstructed = segments.map(s => s.text).join('');

      expect(reconstructed).toBe(text);
    });

    it('should handle ratio of 0', () => {
      const text = 'hello world';
      const redactor = new Redactor({ seed: 'test', ratio: 0 });

      const segments = redactor.redactText(text);
      const reconstructed = segments.map(s => s.text).join('');

      expect(reconstructed).toBe(text);
    });

    it('should handle ratio of 1', () => {
      const text = 'hello world';
      const redactor = new Redactor({ seed: 'test', ratio: 1.0 });

      const segments = redactor.redactText(text);
      const hasUnredactedWords = segments.some(s =>
        !s.isRedacted && /\w+/.test(s.text)
      );

      expect(hasUnredactedWords).toBe(false);
    });
  });
});
