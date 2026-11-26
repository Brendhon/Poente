import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const STACKS = [
  {
    dir: 'deploy/edge',
    compose: 'deploy/edge/docker-compose.yml',
    envExample: 'deploy/edge/environment.example',
  },
  {
    dir: 'deploy/apps/api',
    compose: 'deploy/apps/api/docker-compose.yml',
    envExample: 'deploy/apps/api/environment.example',
  },
  {
    dir: 'deploy/apps/web',
    compose: 'deploy/apps/web/docker-compose.yml',
    envExample: 'deploy/apps/web/environment.example',
  },
  {
    dir: 'api/docker',
    compose: 'api/docker/docker-compose.yml',
    envExample: null,
  },
  {
    dir: 'web/docker',
    compose: 'web/docker/docker-compose.yml',
    envExample: null,
  },
];

const WINDOWS_COMPOSE_PLUGIN =
  'C:\\Program Files\\Docker\\Docker\\resources\\cli-plugins\\docker-compose.exe';

function toPosix(filePath) {
  return filePath.replace(/\\/g, '/');
}

function runComposeConfig(stack) {
  const baseArgs = [];
  if (stack.envExample) {
    baseArgs.push('--env-file', stack.envExample);
  }
  baseArgs.push('-f', stack.compose, 'config', '-q');

  let res = spawnSync('docker', ['compose', ...baseArgs], {
    encoding: 'utf8',
  });

  // Fallback to standalone docker-compose plugin on Windows when ~/.docker/cli-plugins is blocked.
  if (
    res.status !== 0 &&
    process.platform === 'win32' &&
    fs.existsSync(WINDOWS_COMPOSE_PLUGIN) &&
    `${res.stderr ?? ''}${res.stdout ?? ''}`.includes('unknown')
  ) {
    res = spawnSync(WINDOWS_COMPOSE_PLUGIN, baseArgs, {
      encoding: 'utf8',
    });
  }

  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  return res.status ?? 1;
}

function checkCompose(fileArgs) {
  const posixFiles = fileArgs.map(toPosix);
  const affected = STACKS.filter((stack) =>
    posixFiles.some(
      (f) => f === stack.compose || (stack.envExample && f === stack.envExample),
    ),
  );

  if (affected.length === 0) {
    process.exit(0);
  }

  const createdTempEnvs = [];
  const cleanup = () => {
    for (const envPath of createdTempEnvs) {
      if (fs.existsSync(envPath)) {
        fs.unlinkSync(envPath);
      }
    }
    createdTempEnvs.length = 0;
  };

  process.on('SIGINT', () => {
    cleanup();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(143);
  });

  try {
    for (const stack of affected) {
      const envPath = path.join(stack.dir, '.env');
      if (stack.envExample && !fs.existsSync(envPath)) {
        fs.copyFileSync(stack.envExample, envPath);
        createdTempEnvs.push(envPath);
      }

      const status = runComposeConfig(stack);
      if (status !== 0) {
        console.error(`[check-deploy] docker compose config failed for ${stack.compose}`);
        process.exit(status);
      }
    }
  } finally {
    cleanup();
  }
}

function checkShellcheck(fileArgs) {
  const shFiles = fileArgs.map(toPosix).filter((f) => f.endsWith('.sh') && fs.existsSync(f));
  if (shFiles.length === 0) {
    process.exit(0);
  }

  const probe = spawnSync('shellcheck', ['--version'], { stdio: 'ignore' });
  if (probe.error || probe.status !== 0) {
    console.warn('[lefthook] shellcheck not found in PATH — skipping local .sh lint (enforced in CI).');
    process.exit(0);
  }

  const res = spawnSync('shellcheck', ['-x', ...shFiles], { stdio: 'inherit' });
  process.exit(res.status ?? 1);
}

const [mode, ...files] = process.argv.slice(2);
if (mode === 'compose') {
  checkCompose(files);
} else if (mode === 'shellcheck') {
  checkShellcheck(files);
} else {
  console.error(`[check-deploy] Unknown mode: ${mode ?? '(none)'}`);
  process.exit(1);
}
