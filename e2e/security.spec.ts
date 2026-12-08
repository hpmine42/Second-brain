import { expect, test } from '@playwright/test';

test('production CSP blocks injected scripts and external connections', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Notiz erstellen', exact: true })).toBeVisible();
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(policy).toContain("connect-src 'self'");
  expect(policy).toContain("script-src 'self' 'sha256-");
  const result = await page.evaluate(async () => {
    const directives: string[] = [];
    document.addEventListener('securitypolicyviolation', event => directives.push(event.effectiveDirective));
    const script = document.createElement('script');
    script.textContent = "document.documentElement.dataset.cspProbe = 'executed'";
    document.head.appendChild(script);
    const fetched = await fetch('https://example.invalid/csp-test').then(() => true, () => false);
    await new Promise<void>(resolve => window.setTimeout(resolve, 500));
    return { directives, fetched, executed: document.documentElement.dataset.cspProbe === 'executed' };
  });
  expect(result.executed).toBe(false);
  expect(result.fetched).toBe(false);
  expect(result.directives).toContain('connect-src');
  expect(result.directives.some(directive => directive.startsWith('script-src'))).toBe(true);
});
