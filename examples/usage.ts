import { redact } from '../src/index';

async function examples() {
  console.log('Running epsteiner examples...\n');

  console.log('1. Basic TXT redaction (90% default):');
  await redact('examples/sample.txt', { seed: 'demo1' });
  console.log('   Created: examples/sample.redacted.txt\n');

  console.log('2. DOCX with span mode:');
  await redact('examples/sample.docx', {
    ratio: 0.9,
    mode: 'span',
    seed: 'demo2',
  });
  console.log('   Created: examples/sample.redacted.docx\n');

  console.log('3. Keep exactly 15 words:');
  await redact('examples/sample.txt', {
    keepWords: 15,
    seed: 'demo3',
  });
  console.log('   Created: examples/sample.redacted.txt\n');

  console.log('4. Alternative mask character:');
  await redact('examples/sample.txt', {
    ratio: 0.85,
    mask: '▇',
    seed: 'demo4',
  });
  console.log('   Created: examples/sample.redacted.txt\n');

  console.log('All examples completed!');
}

examples().catch(console.error);
