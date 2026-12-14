#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { CORE_DIMENSIONS, readFindings } from './lib/schema.mjs';

function prepare({ pr, 'profile-dir': dir, out }) {
  const profileFile = join(dir, 'profile.json');
  const extra = existsSync(profileFile) ? (JSON.parse(readFileSync(profileFile, 'utf8')).dimensions ?? []) : [];
  const rows = readFindings(join(dir, 'findings.jsonl'), [...CORE_DIMENSIONS, ...extra]).filter((f) => f.pr === Number(pr) && f.round === 1);
  if (rows.length === 0) { console.error(`PR ${pr}: no round-1 findings`); process.exit(2); }
  const gold = rows.filter((f) => !f.excludeFromRecall);
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'gold.json'), JSON.stringify({ pr: Number(pr), commitId: rows[0].commitId, gold }, null, 2) + '\n');
  process.stdout.write(`${join(out, 'gold.json')}\ncommit ${rows[0].commitId}\ngold ${gold.length} (excluded ${rows.length - gold.length})\n`);
}

/** recall = gold items matched by ≥1 audit finding / gold size; extra = audit findings matched to nothing. */
function score({ gold: goldFile, match: matchFile }) {
  const { gold } = JSON.parse(readFileSync(goldFile, 'utf8'));
  const { matches, auditTotal } = JSON.parse(readFileSync(matchFile, 'utf8'));
  const byFid = new Map(matches.map((m) => [m.fid, m.auditIds]));
  const matched = gold.filter((g) => (byFid.get(g.fid) ?? []).length > 0).map((g) => g.fid);
  const missed = gold.filter((g) => !matched.includes(g.fid)).map(({ fid, dimension, summary }) => ({ fid, dimension, summary }));
  const used = new Set(matches.flatMap((m) => m.auditIds));
  const recall = gold.length ? Math.round((matched.length / gold.length) * 1000) / 1000 : 0;
  process.stdout.write(JSON.stringify({ recall, matched, missed, extra: auditTotal - used.size }, null, 2) + '\n');
}

const [cmd, ...rest] = process.argv.slice(2);
const { values } = parseArgs({ args: rest, options: { pr: { type: 'string' }, 'profile-dir': { type: 'string' }, out: { type: 'string' }, gold: { type: 'string' }, match: { type: 'string' } } });
if (cmd === 'prepare') prepare(values);
else if (cmd === 'score') score(values);
else { console.error('usage: backtest.mjs prepare --pr N --profile-dir DIR --out DIR | score --gold FILE --match FILE'); process.exit(2); }
