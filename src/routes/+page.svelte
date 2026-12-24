<svelte:head>
  <title>Epsteiner — Document redaction</title>
  <meta
    name="description"
    content="Redact text and Word documents in your browser with a reproducible, configurable redaction tool."
  />
</svelte:head>

<script lang="ts">
  import { tick } from 'svelte';

  let previewText = $state<string | null>(null);
  let previewFormat = $state('txt');
  let docxPreviewContainer = $state<HTMLDivElement | undefined>();
  let feedback = $state('');
  let feedbackIsError = $state(false);
  let busy = $state(false);

  function invalidatePreview(_event: Event) {
    previewText = null;
    docxPreviewContainer?.replaceChildren();
    feedback = '';
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!(form instanceof HTMLFormElement)) return;

    const intent = (event.submitter as HTMLButtonElement | null)?.value ?? 'preview';
    const isPreview = intent === 'preview';
    const seedInput = form.elements.namedItem('seed');
    if (isPreview && seedInput instanceof HTMLInputElement && !seedInput.value) {
      seedInput.value = crypto.randomUUID();
    }

    busy = true;
    feedback = '';
    feedbackIsError = false;

    try {
      const response = await fetch(isPreview ? `${form.action}?preview=1` : form.action, {
        method: form.method,
        body: new FormData(form),
      });

      if (!response.ok) {
        const responseText = await response.text();
        try {
          const result = JSON.parse(responseText) as { error?: unknown };
          feedback = typeof result.error === 'string' ? result.error : `Request failed (${response.status}).`;
        } catch {
          feedback = responseText || `Request failed (${response.status}).`;
        }
        feedbackIsError = true;
        return;
      }

      if (isPreview) {
        previewFormat = response.headers.get('x-epsteiner-preview-format') === 'docx' ? 'docx' : 'txt';
        if (previewFormat === 'docx') {
          const blob = await response.blob();
          previewText = '';
          await tick();
          if (!docxPreviewContainer) throw new Error('DOCX preview area is unavailable.');
          docxPreviewContainer.replaceChildren();
          const { renderAsync } = await import('docx-preview');
          await renderAsync(await blob.arrayBuffer(), docxPreviewContainer, docxPreviewContainer, {
            ignoreHeight: true,
            renderAltChunks: false,
          });
        } else {
          previewText = await response.text();
        }
        feedback = 'Preview is ready.';
      } else {
        const blob = await response.blob();
        const filename = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/i)?.[1]
          ?? 'redacted.txt';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        feedback = `Download started: ${filename}`;
      }
    } catch (error) {
      feedback = error instanceof Error ? `Unable to complete the request: ${error.message}` : 'Unable to complete the request.';
      feedbackIsError = true;
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <header class="topbar">
    <a class="wordmark" href="/" aria-label="Epsteiner home">
      <span class="brand-mark" aria-hidden="true">E</span>
      <span>EPSTEINER</span>
    </a>
    <span class="top-note"><span class="status-dot"></span> DOCUMENT REDACTION TOOL</span>
  </header>

  <section class="hero">
    <p class="eyebrow">MAKE THE IMPORTANT PARTS DISAPPEAR</p>
    <h1>Redact it.<br /><span>Keep control.</span></h1>
    <p class="intro">
      Turn text and Word documents into clean, heavily redacted releases. Choose what stays visible,
      then download your result.
    </p>
  </section>

  <section class="workspace" aria-labelledby="workspace-title">
    <div class="section-heading">
      <div>
        <p class="eyebrow">THE REDACTION DESK</p>
        <h2 id="workspace-title">Prepare a document</h2>
      </div>
      <span class="format-tag">TXT <span>·</span> DOCX</span>
    </div>

    <form
      action="/api/redact"
      method="POST"
      enctype="multipart/form-data"
      onsubmit={handleSubmit}
      oninput={invalidatePreview}
    >
      <div class="source-grid">
        <label class="field source-field" for="text">
          <span class="field-label">Paste text <span class="optional">OPTIONAL</span></span>
          <textarea
            id="text"
            name="text"
            rows="9"
            placeholder="Paste a passage here to redact it…"
          ></textarea>
          <span class="field-hint">Text is processed for this request and is not stored.</span>
        </label>

        <div class="divider" aria-hidden="true"><span>OR</span></div>

        <label class="upload-card" for="file">
          <span class="upload-icon" aria-hidden="true">↑</span>
          <span class="field-label">Choose a file <span class="optional">OPTIONAL</span></span>
          <span class="upload-copy">Select a .txt or .docx document</span>
          <span class="field-hint">Maximum file size: 4 MB</span>
          <input id="file" name="file" type="file" accept=".txt,.docx,text/plain" />
        </label>
      </div>

      <fieldset class="settings">
        <legend>Redaction settings</legend>
        <label class="field">
          <span class="field-label">Redact</span>
          <span class="input-with-suffix">
            <input name="ratio" type="number" min="0" max="1" step="0.01" value="0.9" required />
            <span>ratio</span>
          </span>
          <span class="field-hint">0.90 hides about 90% of words</span>
        </label>
        <label class="field">
          <span class="field-label">Style</span>
          <select name="mode">
            <option value="word">Word by word</option>
            <option value="span">Grouped spans</option>
          </select>
          <span class="field-hint">Choose how redactions are grouped</span>
        </label>
        <label class="field">
          <span class="field-label">Mask</span>
          <select name="mask">
            <option value="█">█ Block</option>
            <option value="▇">▇ Short block</option>
            <option value="[REDACTED]">[REDACTED] Label</option>
          </select>
          <span class="field-hint">Replacement for hidden words</span>
        </label>
        <label class="field">
          <span class="field-label">Keep words <span class="optional">OPTIONAL</span></span>
          <input name="keepWords" type="number" min="0" step="1" placeholder="Use ratio" />
          <span class="field-hint">Keep exactly this many visible</span>
        </label>
        <label class="field seed-field">
          <span class="field-label">Seed <span class="optional">OPTIONAL</span></span>
          <input name="seed" type="text" maxlength="256" placeholder="Random each time" />
          <span class="field-hint">Reuse a seed for the same result</span>
        </label>
      </fieldset>

      <div class="form-footer">
        <p>For privacy, your source document is only processed to create the download.</p>
        <div class="actions">
          <button type="submit" name="intent" value="preview" disabled={busy}>
            {busy ? 'Working…' : 'Preview redaction'}
          </button>
          <button class="secondary" type="submit" name="intent" value="download" disabled={busy}>
            Download result <span aria-hidden="true">↓</span>
          </button>
        </div>
      </div>

      <p class={feedbackIsError ? 'feedback error' : 'feedback'} role={feedbackIsError ? 'alert' : 'status'} aria-live="polite">
        {feedback}
      </p>

      {#if previewText !== null}
        <section class="preview" aria-labelledby="preview-title">
          <div class="preview-heading">
            <div>
              <p class="eyebrow">OUTPUT CHECK</p>
              <h3 id="preview-title">Redacted preview</h3>
            </div>
            <span class="format-tag">{previewFormat.toUpperCase()} PREVIEW</span>
          </div>
          {#if previewFormat === 'docx'}
            <div class="docx-preview" bind:this={docxPreviewContainer}></div>
            <p class="field-hint">The downloaded Word file retains its original layout and formatting.</p>
          {:else}
            <pre>{previewText}</pre>
          {/if}
        </section>
      {/if}
    </form>
  </section>

  <footer>
    <span>EPSTEINER <span class="footer-separator">/</span> REDACT WITH INTENTION</span>
    <a href="https://github.com/Spit-fires/epsteiner">Open source on GitHub ↗</a>
  </footer>
</main>
