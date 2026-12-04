import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const WORKTREE_DIR = path.resolve(import.meta.dirname, '..');
const isWindows = process.platform === 'win32';

const LOCAL_FILES = [
  '.env',
  'api/.env',
  'web/.env',
  'web/.env.local',
  '.agents/task-tracker.local.md',
];

function printUsage() {
  process.stdout.write(
    [
      'Usage: node scripts/setup-worktree.mjs [options]',
      '',
      'Copy untracked local config/env files from the primary repository and install',
      'workspace dependencies for a newly created git worktree.',
      '',
      'Options:',
      '  --force      Overwrite local files if they already exist in this worktree',
      '  --maven      Also warm up Maven dependencies in api/ (dependency:go-offline)',
      '  -h, --help   Show this help message',
      '',
    ].join('\n'),
  );
}

function parseArgs(argv) {
  let force = false;
  let maven = false;

  for (const arg of argv) {
    if (arg === '-h' || arg === '--help') {
      printUsage();
      process.exit(0);
    }
    if (arg === '--force') {
      force = true;
      continue;
    }
    if (arg === '--maven') {
      maven = true;
      continue;
    }
    process.stderr.write(`[setup] Unknown option: ${arg}\n`);
    printUsage();
    process.exit(1);
  }

  return { force, maven };
}

function resolveMainRepoDir() {
  const res = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: WORKTREE_DIR,
    encoding: 'utf8',
  });

  if (res.error || res.status !== 0) {
    process.stderr.write('[setup] Failed to resolve git common directory.\n');
    process.exit(res.status || 1);
  }

  const gitCommonDir = res.stdout.trim();
  if (!gitCommonDir) {
    process.stderr.write('[setup] Empty output from git rev-parse --git-common-dir.\n');
    process.exit(1);
  }

  const resolvedGitDir = path.resolve(WORKTREE_DIR, gitCommonDir);
  return path.dirname(resolvedGitDir);
}

function copyLocalFiles(mainRepoDir, force) {
  if (path.resolve(mainRepoDir) === path.resolve(WORKTREE_DIR)) {
    process.stdout.write('[setup] Running in the primary repository; skipping local file copy.\n');
    return;
  }

  for (const relPath of LOCAL_FILES) {
    const srcPath = path.join(mainRepoDir, relPath);
    const destPath = path.join(WORKTREE_DIR, relPath);

    if (!fs.existsSync(srcPath)) {
      continue;
    }

    if (fs.existsSync(destPath) && !force) {
      process.stdout.write(`[setup] skipped (already exists): ${relPath}\n`);
      continue;
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.copyFileSync(srcPath, destPath);
    process.stdout.write(`[setup] copied: ${relPath}\n`);
  }
}

function runCommand(command, args, cwd, label) {
  process.stdout.write(`[setup] Running ${label}...\n`);
  const res = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: isWindows,
  });

  if (res.error || res.status !== 0) {
    process.stderr.write(`[setup] Failed during ${label}.\n`);
    process.exit(res.status || 1);
  }
}

function main() {
  const { force, maven } = parseArgs(process.argv.slice(2));
  const mainRepoDir = resolveMainRepoDir();

  copyLocalFiles(mainRepoDir, force);

  const pnpmArgs = ['install', '--frozen-lockfile', '--prefer-offline'];
  runCommand('pnpm', pnpmArgs, WORKTREE_DIR, 'root pnpm install');
  runCommand('pnpm', pnpmArgs, path.join(WORKTREE_DIR, 'web'), 'web/ pnpm install');

  if (maven) {
    const mvnw = isWindows ? 'mvnw.cmd' : './mvnw';
    runCommand(mvnw, ['-q', 'dependency:go-offline'], path.join(WORKTREE_DIR, 'api'), 'api/ Maven go-offline');
  }

  process.stdout.write('[setup] Worktree setup complete.\n');
}

main();
