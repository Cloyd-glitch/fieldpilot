import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Report locations only. Never print a matching credential.
export function sensitivePath(path) {
  const name = path.replaceAll('\\', '/').split('/').at(-1);
  return (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) ||
    /\.(dump|pem|key|p12|pfx)$/i.test(name);
}

export function hasCredential(text) {
  return /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text) ||
    /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|AIza[A-Za-z0-9_-]{35})\b/.test(text);
}

function git(args) {
  try {
    return execFileSync('git', args, { maxBuffer: 128 * 1024 * 1024, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch {
    throw new Error('Git inspection failed. Check the repository and available memory.');
  }
}

function checkRepository() {
  const paths = git(['ls-files', '-z']).split('\0').filter(Boolean);
  const problems = [];
  for (const path of paths) {
    if (sensitivePath(path)) problems.push(`${path}: sensitive file type`);
    let stat;
    try { stat = lstatSync(path); } catch { problems.push(`${path}: missing tracked file`); continue; }
    if (!stat.isFile()) continue;
    const bytes = readFileSync(path);
    if (!bytes.includes(0) && hasCredential(bytes.toString('utf8'))) problems.push(`${path}: possible credential`);
  }
  if (process.argv.includes('--history')) {
    const history = git(['log', '--all', '--format=commit %H', '-p', '--no-ext-diff', '--no-textconv', '--no-renames']);
    let commit = '';
    for (const line of history.split('\n')) {
      if (line.startsWith('commit ')) commit = line.slice(7);
      else if (line.startsWith('+') && !line.startsWith('+++') && hasCredential(line.slice(1))) {
        problems.push(`${commit}: possible credential in history`);
      }
    }
  }
  if (problems.length) {
    console.error([...new Set(problems)].join('\n'));
    process.exitCode = 1;
  } else console.log(`Repository safety check passed for ${paths.length} tracked files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) checkRepository();
