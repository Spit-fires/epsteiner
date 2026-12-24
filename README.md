# epsteiner

Epsteiner is a document-redaction tool with a SvelteKit web app, a TypeScript API, and a command-line interface. Redact pasted text or `.txt` and `.docx` files using a configurable ratio, word or span grouping, mask, and optional deterministic seed.

## Web app

The SvelteKit app is configured with `@sveltejs/adapter-vercel` and can be deployed to Vercel:

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
```

The web interface accepts pasted text or a `.txt` / `.docx` upload (up to 4 MB), shows an on-page preview, and downloads the redacted result. DOCX previews render the redacted Word file, and DOCX redaction preserves the original document structure and formatting. Redaction happens in the server request; source documents are not saved after the response.

## Library

```bash
npm install epsteiner
```

```typescript
import { redact } from 'epsteiner';

const outputPath = await redact('document.docx', {
  ratio: 0.9,
  mode: 'word',
  seed: 'classified',
  mask: '█',
});
```

Redacted files are written next to the source with `.redacted` added before the extension. The library supports `.txt` and `.docx`.

### Options

| Option | Description | Default |
| --- | --- | --- |
| `ratio` | Portion of words to redact, from `0` to `1` | `0.9` |
| `mode` | Redaction granularity: `word` or `span` | `word` |
| `keepWords` | Number of words to leave visible; overrides `ratio` | — |
| `seed` | Seed for repeatable output | Random |
| `mask` | `█`, `▇`, or `[REDACTED]` | `█` |

## CLI

```bash
npx epsteiner document.docx --ratio 0.92 --mode span --seed classified
```

Options: `--ratio, -r`, `--mode, -m`, `--keep-words, -k`, `--seed, -s`, and `--mask`.

## Development

```bash
npm test
npm run check
npm run build
```

## License

MIT
