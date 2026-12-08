import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

it('retains JSX accessibility checks with ESLint 10', async () => {
  const eslint = new ESLint();
  const [result] = await eslint.lintText('export const Picture = () => <img src="photo.png" />;', { filePath: 'example.tsx' });
  expect(result?.messages.some(message => message.ruleId === 'jsx-a11y/alt-text')).toBe(true);
});
