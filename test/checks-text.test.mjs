import assert from 'node:assert/strict';
import test from 'node:test';
import { CHECKS } from '../skills/pr-audit/scripts/lib/checks/index.mjs';
import { isProseLine } from '../skills/pr-audit/scripts/lib/prose.mjs';

const HEAD = 'abcdef1' + '0'.repeat(33);
const ctx = (lines, extra = {}) => ({
  repo: '/nonexistent', base: 'b', head: HEAD, baseRef: 'origin/develop',
  diff: { files: [], addedLines: lines.map(([file, text], i) => ({ file, line: i + 1, text })), commitSubjects: [] },
  options: {}, ...extra,
});
const n = (r) => r.findings.length;

test('isProseLine recognises comments per language and whole markdown lines', () => {
  assert.equal(isProseLine('a.ts', '  // x'), true);
  assert.equal(isProseLine('a.ts', ' * x'), true);
  assert.equal(isProseLine('a.ts', 'const x = 1; // y'), false);
  assert.equal(isProseLine('a.py', '# x'), true);
  assert.equal(isProseLine('a.sql', '-- x'), true);
  assert.equal(isProseLine('a.md', 'anything'), true);
  assert.equal(isProseLine('a.json', '// x'), false);
});

test('hardcoded-count flags counts and forward references in prose only', () => {
  const c = CHECKS['hardcoded-count'];
  assert.equal(n(c(ctx([['src/a.ts', '// 共三处调用']]))), 1);
  assert.equal(n(c(ctx([['src/a.py', '# 五个端点返回 None']]))), 1);
  const fwd = c(ctx([['src/a.ts', '/// 下一层 PR 会加分页']]));
  assert.equal(n(fwd), 1);
  assert.match(fwd.findings[0].message, /Forward-looking/);
  assert.equal(n(c(ctx([['src/a.ts', 'const three = 3;']]))), 0);
  assert.equal(c(ctx([['src/a.ts', '// 共三处调用']])).status, 'fail');
  assert.equal(c(ctx([])).status, 'pass');
});

test('hardcoded-count ignores a single 一 used as an article', () => {
  const c = CHECKS['hardcoded-count'];
  assert.equal(n(c(ctx([['src/a.ts', '// 每个桶记一条 warn']]))), 0);
  assert.equal(n(c(ctx([['src/a.ts', '// 只在这一处签发']]))), 0);
  assert.equal(n(c(ctx([['docs/a.md', '- 读路径共十一条']]))), 1);
  assert.equal(n(c(ctx([['docs/a.md', '- 共 1 个端点']]))), 1);
  const big = c(ctx([['docs/a.md', '- 每批 2,000 条']]));
  assert.equal(n(big), 1);
  assert.match(big.findings[0].message, /2,000 条/);
});

test('unsourced-claim requires a date, link or reference on the same line', () => {
  const c = CHECKS['unsourced-claim'];
  assert.equal(n(c(ctx([['src/a.ts', '// 与此前实测一致']]))), 1);
  assert.equal(n(c(ctx([['src/a.ts', '// 2026-12-09 实测 /api/x 返回 204']]))), 0);
  assert.equal(n(c(ctx([['docs/a.md', '- 实测见 https://git.example.com/a']]))), 0);
});

test('history-wording uses profile patterns, skips changesets, and skips without patterns', () => {
  const c = CHECKS['history-wording'];
  const options = { patterns: ['原先', '改为', '本次修复', '#\\d{3,}'] };
  assert.equal(n(c(ctx([['src/a.ts', '// 原先按 UTC，改为业务日']], { options }))), 1);
  assert.equal(n(c(ctx([['.changeset/x.md', '修复 #3482']], { options }))), 0);
  assert.equal(c(ctx([['src/a.ts', '// 原先按 UTC']])).status, 'skip');
});

test('pr-body-sha compares the test section sha against HEAD', () => {
  const c = CHECKS['pr-body-sha'];
  assert.equal(c(ctx([], { prBody: '## 测试\n在 abcdef1 上运行 vitest\n' })).status, 'pass');
  const bad = c(ctx([], { prBody: '## 验证\n在 1234567 上运行\n## 其他\n' }));
  assert.equal(bad.status, 'fail');
  assert.match(bad.findings[0].message, /1234567/);
  assert.match(bad.findings[0].message, /abcdef1/);
  assert.equal(c(ctx([], { prBody: '## 背景\nfoo\n' })).status, 'skip');
  assert.equal(c(ctx([])).status, 'skip');
});

test('counts and claims in the PR body are checked too', () => {
  const r = CHECKS['hardcoded-count'](ctx([], { prBody: '## 改动\n改了五个端点\n' }));
  assert.equal(n(r), 1);
  assert.equal(r.findings[0].file, null);
});
