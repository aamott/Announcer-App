import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { setTimeout } from 'node:timers';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runSupabase(args, action) {
  const result = spawnSync('npx', ['supabase', ...args], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });

  if (result.error || result.status !== 0) {
    console.error(`Could not ${action}. Check that Docker is running and retry.`);
    process.exit(result.status ?? 1);
  }

  return result.stdout;
}

function parseEnv(output) {
  const entries = new Map();

  for (const line of output.split(/\r?\n/)) {
    const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (!match) continue;

    const rawValue = match[2].trim();
    let value = rawValue;
    if (rawValue.startsWith('"') && rawValue.endsWith('"')) {
      try {
        value = JSON.parse(rawValue);
      } catch {
        value = rawValue.slice(1, -1);
      }
    } else if (rawValue.startsWith("'") && rawValue.endsWith("'")) {
      value = rawValue.slice(1, -1);
    }

    entries.set(match[1], value);
  }

  return entries;
}

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

runSupabase(['start'], 'start the local Supabase stack');
const localSettings = parseEnv(
  runSupabase(['status', '--output', 'env'], 'read local Supabase settings'),
);
const supabaseUrl = localSettings.get('API_URL');
const supabaseKey = localSettings.get('ANON_KEY');

if (
  !supabaseUrl ||
  !supabaseKey ||
  !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(supabaseUrl)
) {
  console.error('Local Supabase did not return a loopback API URL and anon key.');
  process.exit(1);
}

const occupiedPorts = (
  await Promise.all([5173, 8787].map(async (port) => ((await portInUse(port)) ? port : null)))
).filter((port) => port !== null);

if (occupiedPorts.length > 0) {
  console.error(
    `Local dev ports already in use: ${occupiedPorts.join(', ')}. Stop the existing dashboard/API and retry.`,
  );
  process.exit(1);
}

const childOptions = {
  cwd: repoRoot,
  stdio: 'inherit',
  detached: process.platform !== 'win32',
};
const children = [
  spawn('npm', ['run', 'dev:api'], childOptions),
  spawn(
    'npm',
    ['run', 'dev', '--workspace', '@announceit/dashboard', '--', '--host', '127.0.0.1'],
    {
      ...childOptions,
      env: {
        ...process.env,
        VITE_SUPABASE_URL: supabaseUrl,
        VITE_SUPABASE_ANON_KEY: supabaseKey,
        VITE_API_BASE_URL: 'http://127.0.0.1:8787',
      },
    },
  ),
];

let stopping = false;
function stop(exitCode = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.pid === undefined) continue;
    if (process.platform === 'win32') child.kill('SIGINT');
    else {
      try {
        process.kill(-child.pid, 'SIGINT');
      } catch {
        child.kill('SIGINT');
      }
    }
  }
  setTimeout(() => process.exit(exitCode), 250);
}

for (const child of children) {
  child.on('error', (error) => {
    console.error(`Could not start a local development process: ${error.message}`);
    stop(1);
  });
  child.on('exit', (code) => {
    if (!stopping) stop(code ?? 1);
  });
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
