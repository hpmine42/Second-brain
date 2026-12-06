import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';
for (const [source, output, size] of [
  ['public/mark.svg', 'public/icons/icon-192.png', 192],
  ['public/mark.svg', 'public/icons/icon-512.png', 512],
  ['public/mark.svg', 'public/icons/apple-touch-icon.png', 180],
  ['public/mark-maskable.svg', 'public/icons/maskable-512.png', 512],
]) {
  const svg = readFileSync(source);
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(output, png);
}
