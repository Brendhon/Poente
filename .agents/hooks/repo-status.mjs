// SessionStart hook: surface Poente's active git branch and dirty working tree at session start
// so external edits are noticed before any file edit. Never blocks session startup on failure.

import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_LINES = 15;

try {
  const hookDir = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(hookDir, '..', '..');

  const branch = execFileSync('git', ['-C', repoRoot, 'rev-parse', '--abbrev-ref', 'HEAD'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();

  const statusRaw = execFileSync('git', ['-C', repoRoot, 'status', '--short'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trimEnd();

  const lines = statusRaw ? statusRaw.split(/\r?\n/) : [];
  let summary;
  if (lines.length === 0) {
    summary = `Poente git state (SessionStart): branch \`${branch}\` — clean working tree.`;
  } else {
    const shown = lines.slice(0, MAX_LINES).map((line) => `  ${line}`);
    if (lines.length > MAX_LINES) {
      shown.push(`  ... ${lines.length - MAX_LINES} more`);
    }
    summary = [
      `Poente git state (SessionStart): branch \`${branch}\` — ${lines.length} changed/untracked:`,
      ...shown,
      'Re-read files before editing if modified outside this session.',
    ].join('\n');
  }

  process.stdout.write(
    JSON.stringify({
      injectSteps: [
        {
          systemMessage: {
            systemMessage: summary,
          },
        },
      ],
    }),
  );
} catch {
  process.stdout.write('{}');
}
