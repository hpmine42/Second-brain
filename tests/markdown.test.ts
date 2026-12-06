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
