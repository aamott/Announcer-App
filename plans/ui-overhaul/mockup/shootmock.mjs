// Screenshot mockup pages at desktop + mobile widths for visual review.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './launch-chromium.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));
const baseUrl = new URL('.', import.meta.url);
const shots = [
  ['billing-healthy.html', 1280, 'shot-billing-healthy.png'],
  ['billing-warning.html', 1280, 'shot-billing-warning.png'],
  ['billing-capped.html', 1280, 'shot-billing-capped.png'],
  ['analytics-desktop.html', 1280, 'shot-analytics-desktop.png'],
  ['analytics-mobile.html', 360, 'shot-analytics-mobile.png'],
  ['account.html', 1280, 'shot-account.png'],
];

const browser = await launchChromium();
for (const [file, width, out] of shots) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(new URL(file, baseUrl).href);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(dir, out), fullPage: true });
  console.log(out, 'ok');
  await page.close();
}
await browser.close();
