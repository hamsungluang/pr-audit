#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { CHECKS } from './lib/checks/index.mjs';
import { collectDiff } from './lib/git.mjs';
import { profilesDir } from './lib/home.mjs';
import { resolveProfile } from './lib/profile.mjs';

const { values } = parseArgs({
  options: { repo: { type: 'string' }, base: { type: 'string' }, head: { type: 'string' }, profiles: { type: 'string' }, 'pr-body': { type: 'string' } },
});
for (const k of ['repo', 'base', 'head']) if (!values[k]) { console.error(`--${k} required`); process.exit(2); }

const { profile } = resolveProfile(values.repo, values.profiles ?? profilesDir());
const diff = collectDiff(values.repo, values.base, values.head);
const prBody = values['pr-body'] ? readFileSync(values['pr-body'], 'utf8') : undefined;
const checks = Object.entries(profile.checks).map(([id, options]) => {
  const fn = CHECKS[id];
  if (!fn) return { id, status: 'fail', findings: [{ file: null, line: null, message: `unknown check ${id}` }] };
  return fn({ repo: values.repo, base: values.base, head: values.head, baseRef: `origin/${profile.baseBranch}`, diff, prBody, options: options ?? {} });
});
process.stdout.write(JSON.stringify({ checks }, null, 2) + '\n');
process.exit(checks.some((c) => c.status === 'fail') ? 1 : 0);
