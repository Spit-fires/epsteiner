#!/usr/bin/env node

import { Command } from 'commander';
import { redact } from './index';
import { RedactionMode, MaskType } from './core/types';

const program = new Command();

program
  .name('epsteiner')
  .description('Redact documents in classified-document style')
  .version('1.0.0')
  .argument('<file>', 'Input file path (.txt, .docx, or .pdf)')
  .option('-r, --ratio <number>', 'Percentage of content to redact (0.0-1.0)', parseFloat, 0.9)
  .option('-m, --mode <mode>', 'Redaction granularity: word or span', 'word')
  .option('-k, --keep-words <number>', 'Keep exactly N words unredacted', parseInt)
  .option('-s, --seed <string>', 'Seed for deterministic output')
  .option('--mask <type>', 'Mask character: █, ▇, or [REDACTED]', '█')
  .action(async (file: string, options: any) => {
    try {
      if (options.ratio < 0 || options.ratio > 1) {
        console.error('Error: --ratio must be between 0.0 and 1.0');
        process.exit(1);
      }

      if (!['word', 'span'].includes(options.mode)) {
        console.error('Error: --mode must be "word" or "span"');
        process.exit(1);
      }

      if (!['█', '▇', '[REDACTED]'].includes(options.mask)) {
        console.error('Error: --mask must be "█", "▇", or "[REDACTED]"');
        process.exit(1);
      }

      const outputPath = await redact(file, {
        ratio: options.ratio,
        mode: options.mode as RedactionMode,
        keepWords: options.keepWords,
        seed: options.seed,
        mask: options.mask as MaskType,
      });

      console.log(`Redacted document written to: ${outputPath}`);
    } catch (error) {
      if (error instanceof Error) {
        console.error(`Error: ${error.message}`);
      } else {
        console.error('An unknown error occurred');
      }
      process.exit(1);
    }
  });

program.parse();
