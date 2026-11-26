// PreToolUse hook (.*navigate_page | .*new_page): enforce "navigate by clicking".
// Origin roots and history actions (back/forward/reload) pass; deeper URLs prompt the user so a
// genuine "no click path exists" case can still be approved explicitly. Fail-open on parse error.

import fs from 'node:fs';

function allow() {
  process.stdout.write(JSON.stringify({ decision: 'allow' }));
}

try {
  const raw = fs.readFileSync(0, 'utf8').trim();
  if (!raw) {
    allow();
    process.exit(0);
  }

  const payload = JSON.parse(raw);
  const args = payload?.toolCall?.args ?? {};
  const url = typeof args.url === 'string' ? args.url.trim() : '';

  if (!url || url === 'back' || url === 'forward' || url === 'reload') {
    allow();
    process.exit(0);
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    allow();
    process.exit(0);
  }

  const isOriginRoot =
    (parsed.pathname === '' || parsed.pathname === '/') &&
    parsed.search === '' &&
    parsed.hash === '';

  if (isOriginRoot) {
    allow();
    process.exit(0);
  }

  process.stdout.write(
    JSON.stringify({
      decision: 'ask',
      reason: `Deep URL (${url}). Rule: navigate to the origin root and reach the screen by clicking — typed URLs skip links and navigation state. Approve only if no click path exists.`,
    }),
  );
} catch {
  allow();
}
