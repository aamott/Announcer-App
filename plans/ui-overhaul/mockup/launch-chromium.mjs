// Shared browser launcher for mockup screenshot scripts.
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { chromium } from '@playwright/test';

const commandNames =
  process.platform === 'win32'
    ? ['chrome.exe', 'chromium.exe', 'chromium-browser.exe']
    : ['chromium', 'chromium-browser', 'google-chrome'];

function findSystemChromium() {
  for (const directory of (process.env['PATH'] ?? '').split(delimiter)) {
    if (!directory) continue;
    for (const command of commandNames) {
      const candidate = join(directory, command);
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

export function launchChromium() {
  if (existsSync(chromium.executablePath())) return chromium.launch();

  const systemChromium = findSystemChromium();
  return chromium.launch(systemChromium ? { executablePath: systemChromium } : {});
}
