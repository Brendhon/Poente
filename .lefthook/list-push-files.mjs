import { execFileSync } from 'node:child_process';

function tryGit(args) {
  try {
    return execFileSync('git', args, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

let baseDiff = tryGit(['diff', '--name-only', '@{push}...HEAD']);

if (baseDiff === null) {
  const mergeBase =
    tryGit(['merge-base', 'HEAD', 'origin/main']) ??
    tryGit(['merge-base', 'HEAD', 'main']);

  if (mergeBase) {
    baseDiff = tryGit(['diff', '--name-only', `${mergeBase}...HEAD`]);
  }
}

if (baseDiff) {
  process.stdout.write(`${baseDiff}\n`);
}
