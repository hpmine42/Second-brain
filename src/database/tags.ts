/** Tag names are local labels, not paths or global entities. */
export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;
export function normalizeTag(value: string): string {
  const hasControls = Array.from(value).some(character => { const code = character.codePointAt(0)!; return code <= 31 || (code >= 127 && code <= 159); });
  const tag = value.trim().replace(/\s+/gu, ' ');
  if (!tag || tag.length > MAX_TAG_LENGTH || hasControls) {
    throw new Error('A tag must contain 1–40 characters and no control characters.');
  }
  return tag;
}
export function tagKey(value: string): string { return value.toLowerCase(); }
export function validTags(tags: string[]): boolean {
  try { return tags.length <= MAX_TAGS && tags.every(tag => normalizeTag(tag) === tag) && new Set(tags.map(tagKey)).size === tags.length; }
  catch { return false; }
}
