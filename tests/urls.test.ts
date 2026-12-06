import { describe, expect, it } from 'vitest';
import { isSafeUrl } from '../src/utils/urls';
describe('link protocols', () => {
  it.each(['https://example.org', 'http://example.org', 'mailto:hello@example.org', 'tel:+123456'])('permits %s', url => { expect(isSafeUrl(url)).toBe(true); });
  it.each(['javascript:alert(1)', 'data:text/html,evil', 'file:///etc/passwd', 'ftp://example.org', 'not a url', '//example.org'])('rejects %s', url => { expect(isSafeUrl(url)).toBe(false); });
});
