import { getSchema, type JSONContent } from '@tiptap/core';
import { MarkdownManager } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { TableKit } from '@tiptap/extension-table';
import { isSafeUrl } from '../../utils/urls';

const extensions = [StarterKit, TaskList, TaskItem.configure({ nested: true }), TableKit];
const schema = getSchema(extensions);
const markdown = new MarkdownManager({ extensions });
const knownNodes = new Set(['doc', 'paragraph', 'text', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem', 'taskList', 'taskItem', 'codeBlock', 'horizontalRule', 'hardBreak', 'table', 'tableRow', 'tableHeader', 'tableCell']);
const knownMarks = new Set(['bold', 'italic', 'strike', 'code', 'link', 'underline']);

/** Markdown is an exchange format, not a lossless substitute for the JSON backup. */
export function exportMarkdown(title: string, content: object): string {
  let node;
  try {
    node = schema.nodeFromJSON(content);
    if (node.type.name !== 'doc') throw new Error('Not a document');
    node.check();
    node.descendants(child => {
      if (!knownNodes.has(child.type.name)) throw new Error('Unsupported node');
      for (const mark of child.marks) {
        if (!knownMarks.has(mark.type.name)) throw new Error('Unsupported mark');
        if (mark.type.name === 'link' && (typeof mark.attrs.href !== 'string' || !isSafeUrl(mark.attrs.href))) throw new Error('Unsafe link');
      }
    });
  } catch { throw new Error('This note contains unsupported content or an unsafe link. Use a JSON backup instead.'); }
  // JSON-quoted scalars are valid YAML; escape HTML delimiters for viewers without frontmatter support.
  const safeTitle = JSON.stringify(title).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026');
  const body = markdown.serialize(node.toJSON() as JSONContent);
  return `---\ntitle: ${safeTitle}\n---\n\n${body}${body.endsWith('\n') ? '' : '\n'}`;
}
