import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const CLI = new URL('../skills/pr-audit/scripts/backtest.mjs', import.meta.url).pathname;
const C1 = 'a'.repeat(40);
const row = (fid, over = {}) => ({
  pr: 7, reviewId: 1, reviewer: 'r', round: 1, commitId: C1, fid, dimension: 'correctness',
  severity: 'must', summary: `s-${fid}`, url: 'https://x/7', excludeFromRecall: false, ...over,
});

function profileDir(rows) {
  const dir = mkdtempSync(join(tmpdir(), 'pra-bt-'));
  writeFileSync(join(dir, 'profile.json'), JSON.stringify({ dimensions: ['caliber'] }));
  writeFileSync(join(dir, 'findings.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return dir;
}
const cli = (args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });

test('prepare keeps round-1 findings that count toward recall', () => {
  const dir = profileDir([row('F1'), row('F2', { excludeFromRecall: true, dimension: 'text-impl' }), row('F3', { dimension: 'caliber' }), row('F4'), row('F5', { round: 2, commitId: 'b'.repeat(40) })]);
  const out = mkdtempSync(join(tmpdir(), 'pra-out-'));
  const p = cli(['prepare', '--pr', '7', '--profile-dir', dir, '--out', out]);
  assert.equal(p.status, 0, p.stderr);
  const gold = JSON.parse(readFileSync(join(out, 'gold.json'), 'utf8'));
  assert.equal(gold.pr, 7);
  assert.equal(gold.commitId, C1);
  assert.deepEqual(gold.gold.map((g) => g.fid), ['F1', 'F3', 'F4']);
});

test('prepare exits 2 when the PR has no round-1 findings', () => {
  const dir = profileDir([row('F1')]);
  assert.equal(cli(['prepare', '--pr', '8', '--profile-dir', dir, '--out', mkdtempSync(join(tmpdir(), 'o-'))]).status, 2);
});

test('score computes recall, missed findings and extra audit findings', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pra-sc-'));
  const goldFile = join(dir, 'gold.json');
  const matchFile = join(dir, 'match.json');
  writeFileSync(goldFile, JSON.stringify({ pr: 7, commitId: C1, gold: [row('F1'), row('F3'), row('F4')] }));
  writeFileSync(matchFile, JSON.stringify({
    matches: [{ fid: 'F1', auditIds: ['a-1'] }, { fid: 'F3', auditIds: [] }, { fid: 'F4', auditIds: ['a-2', 'a-3'] }],
    auditTotal: 6,
  }));
  const p = cli(['score', '--gold', goldFile, '--match', matchFile]);
  assert.equal(p.status, 0, p.stderr);
  const s = JSON.parse(p.stdout);
  assert.equal(s.recall, 0.667);
  assert.deepEqual(s.matched, ['F1', 'F4']);
  assert.deepEqual(s.missed, [{ fid: 'F3', dimension: 'correctness', summary: 's-F3' }]);
  assert.equal(s.extra, 3);
});
