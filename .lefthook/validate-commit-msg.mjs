import fs from 'node:fs';

const VALID_TYPES = ['feat', 'fix', 'refactor', 'docs', 'test', 'build', 'chore', 'ci', 'style', 'perf'];
const VALID_SCOPES = ['web', 'api', 'deploy', 'docs', 'agents'];

const GIT_GENERATED_RE = /^(Merge\b|Revert\b|(fixup|squash|amend)!\s)/;
const CONVENTIONAL_RE = new RegExp(
  `^(${VALID_TYPES.join('|')})(\\((${VALID_SCOPES.join('|')})\\))?!?: \\S.*$`,
);
const MAX_SUBJECT_LENGTH = 100;

const msgFile = process.argv[2];
if (!msgFile || !fs.existsSync(msgFile)) {
  console.error('[commit-msg] Missing commit message file path.');
  process.exit(1);
}

const raw = fs.readFileSync(msgFile, 'utf8');
const lines = raw
  .split(/\r?\n/)
  .filter((line) => !line.startsWith('#'));

const subject = lines.find((line) => line.trim().length > 0)?.trim() ?? '';

if (!subject) {
  console.error('[commit-msg] Commit message cannot be empty.');
  process.exit(1);
}

if (GIT_GENERATED_RE.test(subject)) {
  process.exit(0);
}

if (!CONVENTIONAL_RE.test(subject) || subject.length > MAX_SUBJECT_LENGTH) {
  console.error(`[commit-msg] Invalid commit header: "${subject}"`);
  console.error('Expected: <type>(<optional-scope>): <imperative subject> (max 100 chars)');
  console.error(`  Valid types:  ${VALID_TYPES.join(', ')}`);
  console.error(`  Valid scopes: ${VALID_SCOPES.join(', ')} (or omit scope)`);
  process.exit(1);
}
