#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CHECKS } from './lib/checks/index.mjs';
import { profilesDir } from './lib/home.mjs';
import { validateProfile } from './lib/profile.mjs';
import { CORE_DIMENSIONS, CORE_READERS, READER_HEADINGS, readFindings } from './lib/schema.mjs';

/** @returns {{issues: string[], stats: string}} */
export function lintProfile(dir, { requireRound1 = [] } = {}) {
  const issues = [];
  const file = join(dir, 'profile.json');
  if (!existsSync(file)) return { issues: ['profile.json missing'], stats: '' };
  const profile = JSON.parse(readFileSync(file, 'utf8'));
  issues.push(...validateProfile(profile));
  if (issues.length) return { issues, stats: '' };

  for (const key of profile.readers.extra) {
    const prompt = join(dir, 'readers', `${key}.md`);
    if (!existsSync(prompt)) { issues.push(`extra reader ${key}: readers/${key}.md missing`); continue; }
    const text = readFileSync(prompt, 'utf8');
    for (const h of READER_HEADINGS) if (!text.includes(h)) issues.push(`extra reader ${key}: missing heading "${h}"`);
  }
  const knownReaders = new Set([...CORE_READERS, ...profile.readers.extra]);
  for (const rule of profile.topicRules) for (const r of rule.readers) if (!knownReaders.has(r)) issues.push(`topicRules reader ${r} is neither core nor in readers.extra`);
  for (const id of Object.keys(profile.checks)) if (!CHECKS[id]) issues.push(`unknown check ${id}`);

  const dimensions = [...CORE_DIMENSIONS, ...(profile.dimensions ?? [])];
  let findings = [];
  const findingsFile = join(dir, 'findings.jsonl');
  if (existsSync(findingsFile)) {
    try { findings = readFindings(findingsFile, dimensions); } catch (e) { issues.push(e.message); }
  }
  const prs = new Set(findings.map((f) => f.pr));

  const patternsFile = join(dir, 'patterns.md');
  if (existsSync(patternsFile)) {
    const text = readFileSync(patternsFile, 'utf8');
    const sections = new Map();
    let current = null;
    for (const line of text.split('\n')) {
      const h = /^## (\S+)\s*$/.exec(line);
      if (h) { current = h[1]; sections.set(current, 0); }
      else if (current && line.startsWith('- ')) sections.set(current, sections.get(current) + 1);
    }
    for (const d of dimensions.filter((x) => x !== 'design-scope')) {
      if (!sections.get(d)) issues.push(`patterns.md: section "## ${d}" missing or empty`);
    }
    if (existsSync(findingsFile)) {
      for (const m of new Set(text.match(/#\d+\b/g) ?? [])) if (!prs.has(Number(m.slice(1)))) issues.push(`patterns.md cites ${m} but findings.jsonl has no rows for it`);
    }
  }

  for (const pr of requireRound1) {
    const rows = findings.filter((f) => f.pr === pr && f.round === 1);
    if (rows.length === 0) issues.push(`PR ${pr}: no round-1 findings`);
    else if (new Set(rows.map((f) => f.commitId)).size > 1) issues.push(`PR ${pr}: round-1 rows disagree on commitId`);
  }

  const perDim = dimensions.map((d) => `${d}=${findings.filter((f) => f.dimension === d).length}`).join(' ');
  return { issues, stats: `rows ${findings.length}, PRs ${prs.size}; ${perDim}` };
}

function main() {
  const { values } = parseArgs({ options: { profiles: { type: 'string' }, key: { type: 'string' }, 'require-round1': { type: 'string' } } });
  const root = values.profiles ?? profilesDir();
  const requireRound1 = values['require-round1'] ? values['require-round1'].split(',').map(Number) : [];
  const keys = values.key ? [values.key] : (existsSync(root) ? readdirSync(root).filter((k) => existsSync(join(root, k, 'profile.json'))) : []);
  let failed = false;
  for (const key of keys) {
    const { issues, stats } = lintProfile(join(root, key), { requireRound1 });
    console.log(`${issues.length ? '✖' : '✔'} ${key}  ${stats}`);
    for (const i of issues) console.log(`  - ${i}`);
    if (issues.length) failed = true;
  }
  if (keys.length === 0) { console.log(`no profiles under ${root}`); failed = true; }
  process.exit(failed ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
