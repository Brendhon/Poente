import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const API_DIR = path.resolve('api');
const isWindows = process.platform === 'win32';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toSpotlessPattern(fileArgs) {
  const patterns = [];
  for (const rawArg of fileArgs) {
    const posix = rawArg.replace(/\\/g, '/');
    if (!posix.startsWith('api/src/') || !posix.endsWith('.java')) {
      continue;
    }
    const relToApi = posix.slice('api/'.length);
    if (!fs.existsSync(path.join(API_DIR, relToApi))) {
      continue;
    }
    const escaped = relToApi
      .split('/')
      .map(escapeRegex)
      .join('[\\\\/]');
    patterns.push(`.*${escaped}`);
  }
  return patterns.join(',');
}

function formatMavenArgs(mavenArgs) {
  return isWindows ? mavenArgs.map((arg) => `"${arg.replace(/"/g, '\\"')}"`) : mavenArgs;
}

function spawnMaven(mavenArgs, captureOutput = false) {
  const command = isWindows ? 'mvnw.cmd' : './mvnw';
  const args = formatMavenArgs(mavenArgs);
  if (!captureOutput) {
    const res = spawnSync(command, args, {
      cwd: API_DIR,
      stdio: 'inherit',
      shell: isWindows,
    });
    return { status: res.status ?? 1, output: '' };
  }

  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: API_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: isWindows,
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      process.stdout.write(chunk);
      output += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      process.stderr.write(chunk);
      output += chunk.toString('utf8');
    });
    child.on('close', (code) => {
      resolve({ status: code ?? 1, output });
    });
  });
}

const [subcommand, ...restArgs] = process.argv.slice(2);

if (subcommand === 'spotless') {
  const pattern = toSpotlessPattern(restArgs);
  if (!pattern) {
    process.exit(0);
  }
  const mavenArgs =
    pattern.length > 4000
      ? ['-ntp', '-q', 'spotless:apply']
      : ['-ntp', '-q', 'spotless:apply', `-DspotlessFiles=${pattern}`];
  const { status } = spawnMaven(mavenArgs);
  process.exit(status);
} else if (subcommand === 'pre-push') {
  const { status, output } = await spawnMaven([
    '-ntp',
    '-B',
    'spotless:check',
    'test',
    '-Dtest=ArchitectureRulesTest',
  ], true);

  if (status !== 0) {
    process.exit(status);
  }
  if (output.includes("Couldn't import class")) {
    console.error('[api-pre-push] ArchUnit failed to import one or more classes (bytecode mismatch).');
    process.exit(1);
  }
  process.exit(0);
} else {
  console.error(`[run-api] Unknown subcommand: ${subcommand ?? '(none)'}`);
  process.exit(1);
}
