import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_KEY_EXTS = new Set(['.pem', '.key', '.p12', '.pfx']);
const LEFT_MARKER = '<'.repeat(7);
const RIGHT_MARKER = '>'.repeat(7);
const CONFLICT_LINE_RE = new RegExp(`^(?:${LEFT_MARKER}|${RIGHT_MARKER})(?: |$)`);

function toPosix(filePath) {
  return filePath.replace(/\\/g, '/');
}

function getStagedFiles(args) {
  if (args.length > 0) {
    return args.map(toPosix);
  }
  const out = execFileSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
    encoding: 'utf8',
  });
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(toPosix);
}

function isForbiddenPath(posixPath) {
  const base = path.posix.basename(posixPath);
  const ext = path.posix.extname(base).toLowerCase();

  if (base === '.env' || (base.startsWith('.env.') && !base.endsWith('.example'))) {
    return 'live .env files must never be committed (use *.example templates)';
  }
  if (FORBIDDEN_KEY_EXTS.has(ext)) {
    return `certificate or private key files (${ext}) must never be committed`;
  }
  if (base === 'environment.json') {
    return 'live environment.json must never be committed (use environment.json.example)';
  }
  if (/^\.agents\/[^/]+\.local\.md$/.test(posixPath)) {
    return 'personal local agent config (*.local.md) must never be committed';
  }
  return null;
}

function readStagedContent(posixPath) {
  try {
    return execFileSync('git', ['show', `:${posixPath}`], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch {
    // Fallback to working tree when invoked standalone outside git index.
    if (fs.existsSync(posixPath) && fs.statSync(posixPath).isFile()) {
      return fs.readFileSync(posixPath);
    }
    return null;
  }
}

function findConflictMarkerLine(buffer) {
  if (!buffer || buffer.includes(0)) {
    return null;
  }
  const lines = buffer.toString('utf8').split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (CONFLICT_LINE_RE.test(lines[i])) {
      return i + 1;
    }
  }
  return null;
}

function checkFlywayImmutability() {
  const out = execFileSync(
    'git',
    ['diff', '--cached', '--name-status', '--diff-filter=MDR', '--', 'api/src/main/resources/db/migration/V*.sql'],
    { encoding: 'utf8' },
  ).trim();

  if (!out) {
    return [];
  }

  // Explicit pre-production escape hatch so a deliberate baseline reset runs all other hooks without --no-verify.
  if (process.env.ALLOW_FLYWAY_MIGRATION_EDIT === '1') {
    const files = out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .join(', ');
    console.warn(`[pre-commit-guards] Flyway immutability check bypassed via ALLOW_FLYWAY_MIGRATION_EDIT=1: ${files}`);
    return [];
  }

  return out.split(/\r?\n/).map(
    (line) =>
      `Flyway migration altered/removed (${line.trim()}): versioned V*.sql migrations are immutable; add a new V<n+1>__*.sql file instead.`,
  );
}

const stagedFiles = getStagedFiles(process.argv.slice(2));
const errors = [];

for (const file of stagedFiles) {
  const forbiddenReason = isForbiddenPath(file);
  if (forbiddenReason) {
    errors.push(`${file}: ${forbiddenReason}`);
    continue;
  }

  const content = readStagedContent(file);
  const conflictLine = findConflictMarkerLine(content);
  if (conflictLine !== null) {
    errors.push(`${file}:${conflictLine}: unresolved Git merge conflict marker`);
  }
}

errors.push(...checkFlywayImmutability());

if (errors.length > 0) {
  console.error('[pre-commit-guards] Commit blocked:');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}
