// Screenshot widget-designer mockup pages for visual review.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './launch-chromium.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));
const baseUrl = new URL('.', import.meta.url);
const shots = [
  ['designer-desktop.html', 1440, 950, 'shot-designer-desktop.png'],
  ['designer-dark-context.html', 1440, 950, 'shot-designer-dark.png'],
  ['designer-code-mode.html', 1440, 950, 'shot-designer-code.png'],
  ['designer-mobile.html', 360, 780, 'shot-designer-mobile.png'],
];

const browser = await launchChromium();
for (const [file, width, height, out] of shots) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(new URL(file, baseUrl).href);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, out), fullPage: true });
  console.log(out, 'done');
  await context.close();
}
await browser.close();
