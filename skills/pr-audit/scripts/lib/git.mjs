import { execFileSync } from 'node:child_process';

/** Run git synchronously in `repo`; throws on non-zero exit. */
export function git(repo, args) {
  return execFileSync('git', ['-C', repo, '-c', 'core.quotePath=false', ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

function parseNameStatus(out) {
  const tok = out.split('\0').filter((t) => t !== '');
  const files = [];
  for (let i = 0; i < tok.length; ) {
    const code = tok[i++];
    const status = code[0];
    if (status === 'R' || status === 'C') { i++; files.push({ path: tok[i++], status: 'R' }); }
    else files.push({ path: tok[i++], status });
  }
  return files;
}

function parseAddedLines(patch) {
  const out = [];
  let file = null;
  let next = 0;
  for (const raw of patch.split('\n')) {
    if (raw.startsWith('+++ ')) {
      const p = raw.slice(4).replace(/\t$/, '');
      file = p === '/dev/null' ? null : p.replace(/^b\//, '');
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) { next = Number(hunk[1]); continue; }
    if (file && raw.startsWith('+')) out.push({ file, line: next++, text: raw.slice(1) });
  }
  return out;
}

/** Files, added lines and commit subjects between base and head. */
export function collectDiff(repo, base, head) {
  return {
    files: parseNameStatus(git(repo, ['diff', '-z', '--name-status', base, head])),
    addedLines: parseAddedLines(git(repo, ['diff', '-U0', '--no-color', '--no-renames', base, head])),
    commitSubjects: git(repo, ['log', '--format=%s', `${base}..${head}`]).split('\n').filter(Boolean),
  };
}
