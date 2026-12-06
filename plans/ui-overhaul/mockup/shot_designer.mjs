import { chromium } from 'playwright';
const base = 'file:///media/adam/extex/projects/Announcer-App/plans/ui-overhaul/mockup/';
const shots = [
  ['designer-desktop.html', 1440, 950, 'shot-designer-desktop.png'],
  ['designer-dark-context.html', 1440, 950, 'shot-designer-dark.png'],
  ['designer-code-mode.html', 1440, 950, 'shot-designer-code.png'],
  ['designer-mobile.html', 360, 780, 'shot-designer-mobile.png'],
];
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium' });
for (const [page, w, h, out] of shots) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  await p.goto(base + page);
  await p.waitForTimeout(300);
  await p.screenshot({ path: 'plans/ui-overhaul/mockup/' + out, fullPage: true });
  console.log(out, 'done');
  await ctx.close();
}
await browser.close();
