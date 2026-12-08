// Screenshot invite-journey mockup pages for visual review.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChromium } from './launch-chromium.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));
const baseUrl = new URL('.', import.meta.url);
const shots = [
  ['invite-review.html', 1280, 'shot-invite-review.png'],
  ['invite-signup.html', 360, 'shot-invite-signup.png'],
  ['invite-wrong-account.html', 1280, 'shot-invite-wrong.png'],
  ['invite-expired.html', 1280, 'shot-invite-expired.png'],
  ['invite-accepted-landing.html', 1280, 'shot-invite-landing.png'],
  ['invite-accepted-landing.html', 360, 'shot-invite-landing-mobile.png'],
  ['invite-email.html', 1280, 'shot-invite-email.png'],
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
