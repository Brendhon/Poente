import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const API_DIR = path.join(ROOT_DIR, 'api');
const WEB_DIR = path.join(ROOT_DIR, 'web');
const isWindows = process.platform === 'win32';
const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

function printUsage() {
  process.stdout.write(
    [
      'Usage: node scripts/dev.mjs [target]',
      '',
      'Targets:',
      '  all   Start local PostgreSQL, API (:8080), and Web (:3000) [default]',
      '  api   Start local PostgreSQL and API (:8080)',
      '  web   Start local Web (:3000)',
      '',
      'Options:',
      '  -h, --help  Show this help message',
      '',
    ].join('\n'),
  );
}

function ensurePostgres() {
  const res = spawnSync(
    'docker',
    ['compose', '-f', 'api/docker/docker-compose.yml', 'up', '-d', '--wait', 'postgres'],
    { cwd: ROOT_DIR, stdio: 'inherit' },
  );

  if (res.error || res.status !== 0) {
    process.stderr.write(
      '[dev] Failed to start local PostgreSQL via Docker Compose. Ensure Docker is running.\n',
    );
    process.exit(res.status || 1);
  }
}

function ensureWebSetup() {
  if (!fs.existsSync(path.join(WEB_DIR, 'node_modules', 'vite'))) {
    process.stdout.write('[dev] Installing web/ dependencies (pnpm install)...\n');
    const res = spawnSync('pnpm', ['install'], {
      cwd: WEB_DIR,
      stdio: 'inherit',
      shell: isWindows,
    });
    if (res.error || res.status !== 0) {
      process.stderr.write('[dev] Failed to install web/ dependencies.\n');
      process.exit(res.status || 1);
    }
  }

  const envFile = path.join(WEB_DIR, 'public', 'environment.json');
  if (!fs.existsSync(envFile)) {
    fs.copyFileSync(path.join(WEB_DIR, 'public', 'environment.json.example'), envFile);
    process.stdout.write(
      '[dev] Created web/public/environment.json from environment.json.example (fill googleClientId for Google Sign-In).\n',
    );
  }
}

function formatPrefix(name, colorCode) {
  return useColor ? `${colorCode}[${name}]\x1b[0m ` : `[${name}] `;
}

function pipeWithPrefix(stream, target, prefix) {
  let buffer = '';

  stream.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${prefix}${line.replace(/\r$/, '')}\n`);
    }
  });

  stream.on('end', () => {
    const trailing = buffer.replace(/\r$/, '');
    if (trailing.length > 0) {
      target.write(`${prefix}${trailing}\n`);
    }
    buffer = '';
  });
}

function killTree(child, signal = 'SIGTERM') {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  if (isWindows) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    return;
  }

  try {
    process.kill(-child.pid, signal);
  } catch {
    // Process group already exited.
  }
}

function runServices(targets) {
  const children = [];
  let shuttingDown = false;
  let exitCode = 0;
  let remaining = targets.length;

  function shutdown(code, reason) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    exitCode = code;
    process.exitCode = code;
    process.stdout.write(`[dev] ${reason}\n`);

    for (const child of children) {
      killTree(child, 'SIGTERM');
    }

    setTimeout(() => {
      for (const child of children) {
        killTree(child, 'SIGKILL');
      }
      process.exit(exitCode);
    }, 5000).unref();
  }

  function spawnService(name, colorCode, command, args, cwd, extraEnv = {}) {
    const prefix = formatPrefix(name, colorCode);
    // On POSIX, mvnw/pnpm are wrapper processes, so detached: true isolates each tree for group kill;
    // on Windows, detached: true opens a separate console window, so keep detached: false and use taskkill /T /F.
    const child = spawn(command, args, {
      cwd,
      shell: isWindows,
      detached: !isWindows,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        ...(useColor ? { FORCE_COLOR: '1' } : {}),
        ...extraEnv,
      },
    });

    children.push(child);
    pipeWithPrefix(child.stdout, process.stdout, prefix);
    pipeWithPrefix(child.stderr, process.stderr, prefix);

    child.on('error', (err) => {
      process.stderr.write(`${prefix}Failed to start: ${err.message}\n`);
      shutdown(1, `${name} failed to start; stopping remaining services...`);
    });

    child.on('close', (code, signal) => {
      remaining -= 1;
      if (!shuttingDown) {
        const computedCode =
          targets.length === 1 && code === 0 ? 0 : code && code !== 0 ? code : 1;
        shutdown(
          computedCode,
          `${name} exited (${code ?? signal}); stopping remaining services...`,
        );
      }
      if (remaining === 0) {
        process.exit(exitCode);
      }
    });
  }

  process.on('SIGINT', () => shutdown(0, 'Stopping services...'));
  process.on('SIGTERM', () => shutdown(0, 'Stopping services...'));

  if (targets.includes('api')) {
    spawnService(
      'api',
      '\x1b[36m',
      isWindows ? 'mvnw.cmd' : './mvnw',
      ['spring-boot:run'],
      API_DIR,
      useColor ? { SPRING_OUTPUT_ANSI_ENABLED: 'ALWAYS' } : {},
    );
  }

  if (targets.includes('web')) {
    spawnService('web', '\x1b[35m', 'pnpm', ['run', 'dev'], WEB_DIR);
  }
}

const rawArgs = process.argv.slice(2);
if (rawArgs.includes('--help') || rawArgs.includes('-h')) {
  printUsage();
  process.exit(0);
}

if (rawArgs.length > 1) {
  process.stderr.write(`[dev] Unexpected arguments: ${rawArgs.slice(1).join(' ')}\n`);
  process.exit(1);
}

const target = rawArgs[0] ?? 'all';
if (target !== 'all' && target !== 'api' && target !== 'web') {
  process.stderr.write(`[dev] Unknown target "${target}". Expected: all, api, or web.\n`);
  process.exit(1);
}

const targets = target === 'all' ? ['api', 'web'] : [target];

if (targets.includes('api')) {
  ensurePostgres();
}
if (targets.includes('web')) {
  ensureWebSetup();
}

runServices(targets);
