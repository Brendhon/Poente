// PostToolUse hook (edit_file | write_file): run Prettier on edited files inside web/ so
// `pnpm format:check` stays green. Always exits 0 with `{}` so formatting never blocks a session.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORMATTABLE_EXTS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.css',
  '.yml',
  '.yaml',
]);

function done() {
  process.stdout.write('{}');
}

try {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (!raw) {
    done();
    process.exit(0);
  }

  const payload = JSON.parse(raw);
  const args = payload?.toolCall?.args ?? {};
  const target = args.Path ?? args.path ?? args.filePath ?? args.file_path ?? '';

  if (typeof target !== 'string' || !target || !fs.existsSync(target)) {
    done();
    process.exit(0);
  }

  const hookDir = path.dirname(fileURLToPath(import.meta.url));
  const webRoot = path.resolve(hookDir, '..', '..', 'web');
  const resolvedTarget = path.resolve(target);
  const relToWeb = path.relative(webRoot, resolvedTarget);

  if (!relToWeb || relToWeb.startsWith('..') || path.isAbsolute(relToWeb)) {
    done();
    process.exit(0);
  }

  const normalizedRel = relToWeb.replace(/\\/g, '/');
  if (
    normalizedRel.startsWith('node_modules/') ||
    normalizedRel.startsWith('dist/') ||
    normalizedRel.startsWith('docs/')
  ) {
    done();
    process.exit(0);
  }

  if (!FORMATTABLE_EXTS.has(path.extname(resolvedTarget).toLowerCase())) {
    done();
    process.exit(0);
  }

  const prettierBin = path.join(webRoot, 'node_modules', 'prettier', 'bin', 'prettier.cjs');
  if (!fs.existsSync(prettierBin)) {
    done();
    process.exit(0);
  }

  execFileSync(
    process.execPath,
    [prettierBin, '--write', '--ignore-unknown', '--log-level', 'warn', resolvedTarget],
    { cwd: webRoot, stdio: 'ignore' },
  );
  done();
} catch {
  done();
}
