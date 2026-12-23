#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { profileDrift } from './lib/drift.mjs';
import { collectDiff, git } from './lib/git.mjs';
import { profilesDir } from './lib/home.mjs';
import { AmbiguousProfileError, NoProfileError, resolveProfile } from './lib/profile.mjs';
import { selectReaders } from './lib/select.mjs';

const refExists = (repo, ref) => { try { git(repo, ['rev-parse', '--verify', '--quiet', ref]); return true; } catch { return false; } };

/** Merge-base to review from: the PR's target branch when it is on origin, else the profile base branch. */
export function resolveBase(repo, baseBranch, prBase) {
  if (!refExists(repo, `refs/remotes/origin/${baseBranch}`)) throw Object.assign(new Error(`origin/${baseBranch} not found: run git fetch origin ${baseBranch} first; if the repo's base branch was renamed, update baseBranch in profile.json`), { exitCode: 2 });
  let target = baseBranch;
  let note = null;
  if (prBase && prBase !== baseBranch) {
    if (refExists(repo, `refs/remotes/origin/${prBase}`)) target = prBase;
    else note = `target branch ${prBase} is not on origin; auditing against ${baseBranch}`;
  }
  return { base: git(repo, ['merge-base', `origin/${target}`, 'HEAD']).trim(), note };
}

function main() {
  const { values } = parseArgs({ options: { repo: { type: 'string' }, profiles: { type: 'string' }, 'pr-base': { type: 'string' }, out: { type: 'string' } } });
  if (!values.repo || !values.out) { console.error('--repo and --out required'); process.exit(2); }
  let resolved;
  try { resolved = resolveProfile(values.repo, values.profiles ?? profilesDir()); }
  catch (e) {
    if (e instanceof NoProfileError) { console.error(e.message); process.exit(3); }
    if (e instanceof AmbiguousProfileError) { console.error(e.message); process.exit(2); }
    throw e;
  }
  const { key, profile } = resolved;
  let base;
  let note;
  try { ({ base, note } = resolveBase(values.repo, profile.baseBranch, values['pr-base'])); }
  catch (e) { if (e.exitCode) { console.error(e.message); process.exit(e.exitCode); } throw e; }
  const head = git(values.repo, ['rev-parse', 'HEAD']).trim();
  const { files } = collectDiff(values.repo, base, head);
  const noChanges = files.length === 0;
  const sel = noChanges ? { readers: [], docs: [], skipped: [] } : selectReaders(files.map((f) => f.path), profile);
  mkdirSync(values.out, { recursive: true });
  const drift = profileDrift(values.repo, `origin/${profile.baseBranch}`, profile);
  const context = { profileKey: key, base, head, baseNote: note, noChanges, files, readers: sel.readers, docs: sel.docs, skipped: sel.skipped, profileDrift: drift };
  writeFileSync(join(values.out, 'context.json'), JSON.stringify(context, null, 2) + '\n');
  const rules = sel.docs.map((path) => {
    try { return `<!-- ${path} -->\n${git(values.repo, ['show', `origin/${profile.baseBranch}:${path}`])}`; } catch { return null; }
  }).filter(Boolean).join('\n\n');
  writeFileSync(join(values.out, 'rules.md'), rules);
  process.stdout.write(JSON.stringify(context) + '\n');
}

main();
