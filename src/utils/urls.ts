/** Links are untrusted, even if they came from a locally stored document. */
export function isSafeUrl(value: string): boolean {
  try {
    const url = new URL(value.trim());
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
  } catch { return false; }
}
