import { describe, expect, it } from 'vitest';
import { exportMarkdown } from '../src/features/markdown/exportMarkdown';

const text = (value: string) => ({ type: 'text', text: value });
describe('Markdown export', () => {
  it('exports title, headings, formatting, links, tasks and a simple table', () => {
    const doc = { type: 'doc', content: [
      { type: 'heading', attrs: { level: 2 }, content: [text('Ideas')] },
      { type: 'paragraph', content: [{ ...text('Bold'), marks: [{ type: 'bold' }] }, text(' and '), { ...text('link'), marks: [{ type: 'link', attrs: { href: 'https://example.org' } }] }] },
      { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: true }, content: [{ type: 'paragraph', content: [text('Done')] }] }, { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [text('Next')] }] }] },
      { type: 'table', content: [
        { type: 'tableRow', content: [{ type: 'tableHeader', content: [{ type: 'paragraph', content: [text('Name')] }] }, { type: 'tableHeader', content: [{ type: 'paragraph', content: [text('Value')] }] }] },
        { type: 'tableRow', content: [{ type: 'tableCell', content: [{ type: 'paragraph', content: [text('Alpha')] }] }, { type: 'tableCell', content: [{ type: 'paragraph', content: [text('Beta')] }] }] },
      ] },
    ] };
    const result = exportMarkdown('A note', doc);
    expect(result).toContain('title: "A note"');
    expect(result).toContain('## Ideas');
    expect(result).toContain('**Bold**');
    expect(result).toContain('[link](https://example.org)');
    expect(result).toContain('- [x] Done');
    expect(result).toContain('- [ ] Next');
    expect(result).toMatch(/\| Name\s+\| Value\s+\|/);
    expect(result).toMatch(/\| Alpha\s+\| Beta\s+\|/);
  });
  it('uses a safely quoted title, preserves escaped content and rejects unsafe or unsupported data', () => {
    const title = '"example"\n<script>&';
    const result = exportMarkdown(title, { type: 'doc', content: [{ type: 'paragraph', content: [text('<script>alert(1)</script>')] }] });
    const encoded = result.split('\n')[1]!.slice('title: '.length);
    expect(JSON.parse(encoded)).toBe(title);
    expect(result).not.toContain('<script>');
    expect(result).toContain('&lt;script&gt;');
    expect(() => exportMarkdown('Bad', { type: 'doc', content: [{ type: 'paragraph', content: [{ ...text('bad'), marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] })).toThrow('unsafe link');
    expect(() => exportMarkdown('Bad', { type: 'doc', content: [{ type: 'unsupported', text: 'content' }] })).toThrow('unsupported content');
  });
});

import { MAX_MARKDOWN_BYTES, parseMarkdown } from '../src/features/markdown/importMarkdown';
const bytes = (value: string) => new TextEncoder().encode(value);
describe('Markdown import', () => {
  it('imports exported title, text, headings, marks, tasks and tables into a new document', () => {
    const source = '---\ntitle: "A \\"quoted\\" title"\n---\n\n## Ideas\n\n**Bold** and [link](https://example.org)\n\n- [x] Done\n- [ ] Next\n\n| A | B |\n| --- | --- |\n| C | D |\n';
    const result = parseMarkdown(bytes(source), 'original.md');
    expect(result.title).toBe('A "quoted" title');
    expect(result.plainText).toContain('Ideas');
    expect(result.plainText).toContain('Done');
    const serialized = JSON.stringify(result.content);
    expect(serialized).toContain('"type":"heading"');
    expect(serialized).toContain('"type":"bold"');
    expect(serialized).toContain('"type":"taskItem"');
    expect(serialized).toContain('"type":"table"');
    expect(exportMarkdown(result.title, result.content)).toContain('[link](https://example.org)');
  });
  it('rejects HTML, images, unsafe or relative links, unsupported frontmatter and invalid files', () => {
    for (const source of ['<script>bad</script>', '<img src=x onerror=alert(1)>', '![image](https://example.org/a.png)', '- [x] ![bad](https://example.org/a.png)', '- [x] <script>x</script>', '- [x] [bad](javascript:alert(1))', '[bad](javascript:alert(1))', '[relative](./a)', '---\ntitle: x\nother: y\n---\nbody']) expect(() => parseMarkdown(bytes(source), 'bad.md')).toThrow();
    expect(() => parseMarkdown(new Uint8Array([255, 254]), 'bad.md')).toThrow('UTF-8');
    expect(() => parseMarkdown(new Uint8Array(MAX_MARKDOWN_BYTES + 1), 'bad.md')).toThrow('2 MB');
    expect(() => parseMarkdown(bytes('a\0b'), 'bad.md')).toThrow('invalid text');
  });
  it('uses filename without changing the source and keeps code content literal', () => {
    const source = '```html\n<script>literal</script>\n```';
    const result = parseMarkdown(bytes(source), 'My note.md');
    expect(result.title).toBe('My note');
    expect(result.plainText).toContain('<script>literal</script>');
    expect(source).toBe('```html\n<script>literal</script>\n```');
  });
});
