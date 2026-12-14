import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CHECKS } from '../skills/pr-audit/scripts/lib/checks/index.mjs';
import { collectDiff } from '../skills/pr-audit/scripts/lib/git.mjs';
import { makeRepo } from './helpers/git-fixture.mjs';

const MIG = { dir: 'prisma/migrations', pattern: '^\\d{14}_[a-z0-9_]+$' };
const run = (id, r, head, options) =>
  CHECKS[id]({ repo: r.dir, base: r.base, head, baseRef: 'origin/develop', diff: collectDiff(r.dir, r.base, head), options });

function repoWithMigration() {
  const r = makeRepo();
  r.base = r.commit({ 'prisma/migrations/20261213065600_a/migration.sql': 'select 1;\n' }, 'chore: m');
  r.setOriginRef('develop', r.base);
  r.branch('feat/x');
  return r;
}

test('migration-order fails when a new directory sorts before the base branch newest', () => {
  const r = repoWithMigration();
  const head = r.commit({ 'prisma/migrations/20261212000000_b/migration.sql': 'select 2;\n' }, 'feat: b');
  const res = run('migration-order', r, head, MIG);
  assert.equal(res.status, 'fail');
  assert.match(res.findings[0].message, /20261212000000_b/);
  assert.match(res.findings[0].message, /20261213065600_a/);
});

test('migration-order passes a later directory and rejects a malformed name', () => {
  const r = repoWithMigration();
  assert.equal(run('migration-order', r, r.commit({ 'prisma/migrations/20261214000000_b/migration.sql': 'x\n' }, 'feat: b'), MIG).status, 'pass');
  const bad = run('migration-order', r, r.commit({ 'prisma/migrations/2026_bad/migration.sql': 'x\n' }, 'feat: c'), MIG);
  assert.equal(bad.status, 'fail');
  assert.match(bad.findings[0].message, /2026_bad/);
});

test('migration-order skips when no migration was added', () => {
  const r = repoWithMigration();
  assert.equal(run('migration-order', r, r.commit({ 'src/a.ts': 'x\n' }, 'feat: a'), MIG).status, 'skip');
});

test('changeset is required for feat/fix/refactor/perf and must name the package', () => {
  const r = makeRepo();
  r.branch('feat/x');
  const noCs = r.commit({ 'src/a.ts': 'x\n' }, 'feat(x): ✨ y');
  assert.equal(run('changeset', r, noCs, { package: 'server' }).status, 'fail');
  const wrong = r.commit({ '.changeset/a.md': "---\n'client': minor\n---\n\nx\n" }, 'chore: cs');
  const w = run('changeset', r, wrong, { package: 'server' });
  assert.equal(w.status, 'fail');
  assert.match(w.findings[0].message, /server/);
  const ok = r.commit({ '.changeset/b.md': "---\n'server': minor\n---\n\nx\n" }, 'chore: cs2');
  assert.equal(run('changeset', r, ok, { package: 'server' }).status, 'pass');
});

test('changeset skips docs/test/chore-only branches', () => {
  const r = makeRepo();
  r.branch('feat/x');
  r.commit({ 'docs/a.md': 'x\n' }, 'docs: a');
  const head = r.commit({ 'test/a.test.ts': 'x\n' }, 'test: a');
  assert.equal(run('changeset', r, head, { package: 'server' }).status, 'skip');
});

test('checks.mjs runs only the checks the profile enables and exits 1 on failure', () => {
  const r = makeRepo();
  r.branch('feat/x');
  const head = r.commit({ 'src/a.ts': '// 共三处调用\n' }, 'feat(x): ✨ y');
  const profiles = mkdtempSync(join(tmpdir(), 'pra-prof-'));
  mkdirSync(join(profiles, 'acme__demo'));
  writeFileSync(join(profiles, 'acme__demo', 'profile.json'), JSON.stringify({
    remotes: ['acme/demo'], gitea: { host: 'h', owner: 'acme', repo: 'demo' }, baseBranch: 'develop', rulesFiles: [],
    topicRules: [], test: { setup: [], focused: 'x {files}' }, checks: { changeset: { package: 'server' } }, readers: { extra: [] },
  }));
  const cli = new URL('../skills/pr-audit/scripts/checks.mjs', import.meta.url).pathname;
  const p = spawnSync(process.execPath, [cli, '--repo', r.dir, '--base', r.base, '--head', head, '--profiles', profiles], { encoding: 'utf8' });
  assert.equal(p.status, 1, p.stderr);
  const out = JSON.parse(p.stdout);
  assert.deepEqual(out.checks.map((c) => [c.id, c.status]), [['changeset', 'fail']]);
  assert.doesNotMatch(out.checks[0].findings[0].message, /unknown check/);
});
