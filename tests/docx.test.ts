import JSZip from 'jszip';
import { extractDocxText, redactDocxBuffer } from '../src/adapters/docx';

describe('DOCX redaction', () => {
  it('preserves document structure and formatting while redacting split runs', async () => {
    const originalXml = [
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
      '<w:body>',
      '<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr>',
      '<w:r><w:rPr><w:b/></w:rPr><w:t>priv</w:t></w:r>',
      '<w:r><w:rPr><w:i/></w:rPr><w:t>acy report</w:t></w:r></w:p>',
      '<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Table text</w:t></w:r></w:p></w:tc></w:tr></w:tbl>',
      '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/></w:sectPr>',
      '</w:body></w:document>',
    ].join('');
    const inputZip = new JSZip();
    inputZip.file('word/document.xml', originalXml);
    inputZip.file('word/styles.xml', '<w:styles>preserved</w:styles>');
    const input = await inputZip.generateAsync({ type: 'nodebuffer' });

    const output = await redactDocxBuffer(input, {
      ratio: 1,
      seed: 'format-test',
      mask: '[REDACTED]',
    });
    const outputZip = await JSZip.loadAsync(output);
    const outputXml = await outputZip.file('word/document.xml')?.async('string');

    expect(outputXml).toBeDefined();
    expect(outputXml?.replace(/(<w:t\b[^>]*>)[\s\S]*?(<\/w:t>)/g, '$1$2'))
      .toBe(originalXml.replace(/(<w:t\b[^>]*>)[\s\S]*?(<\/w:t>)/g, '$1$2'));
    expect(outputXml).toContain('[REDACTED]');
    expect(outputXml).toContain('<w:rPr><w:b/></w:rPr>');
    expect(outputXml).toContain('<w:rPr><w:i/></w:rPr>');
    expect(outputXml).toContain('<w:tbl>');
    expect(outputXml).toContain('<w:sectPr>');
    expect(await outputZip.file('word/styles.xml')?.async('string')).toBe('<w:styles>preserved</w:styles>');
    expect(await extractDocxText(output)).toBe('[REDACTED] [REDACTED]\n[REDACTED] [REDACTED]');
  });
});
