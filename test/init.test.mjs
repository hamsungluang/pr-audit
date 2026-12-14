import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync , mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { validateProfile } from '../skills/pr-audit/scripts/lib/profile.mjs';
import { makeRepo } from './helpers/git-fixture.mjs';

const CLI = new URL('../skills/pr-audit/scripts/init-profile.mjs', import.meta.url).pathname;
function init(repo) {
  const out = mkdtempSync(join(tmpdir(), 'pra-init-'));
  const p = spawnSync(process.execPath, [CLI, '--repo', repo, '--out', out], { encoding: 'utf8' });
  assert.equal(p.status, 0, p.stderr);
  return { profile: JSON.parse(readFileSync(join(out, 'profile.json'), 'utf8')), report: p.stdout };
}

test('TypeScript repo with vitest, changesets and linked rules', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/client.git' });
  r.commit({
    'package.json': JSON.stringify({ name: 'client', devDependencies: { vitest: '^5' } }),
    '.changeset/config.json': '{}',
    'AGENTS.md': 'See [style](docs/a.md) and [web](https://example.com).\n',
    'docs/a.md': 'rules\n',
  }, 'chore: setup');
  const { profile } = init(r.dir);
  assert.deepEqual(validateProfile(profile), []);
  assert.deepEqual(profile.remotes, ['acme/client']);
  assert.match(profile.test.focused, /^\.\/node_modules\/\.bin\/vitest run /);
  assert.equal(profile.checks.changeset.package, 'client');
  assert.ok(profile.rulesFiles.includes('AGENTS.md'));
  assert.ok(profile.rulesFiles.includes('docs/a.md'));
  assert.equal(profile.checks['history-wording'], undefined);
});

test('JS repo without installed deps installs them in the temp worktree, without git hooks', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/web.git' });
  r.commit({ 'package.json': JSON.stringify({ name: 'web', devDependencies: { vitest: '^5' } }), 'pnpm-lock.yaml': 'lockfileVersion: 9\n' }, 'chore: setup');
  const { profile } = init(r.dir);
  assert.deepEqual(profile.test.setup, ['HUSKY=0 pnpm install --frozen-lockfile --prefer-offline']);
});

test('JS repo with installed deps links them', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/web.git' });
  r.commit({ 'package.json': JSON.stringify({ name: 'web', devDependencies: { vitest: '^5' } }), 'pnpm-lock.yaml': 'lockfileVersion: 9\n' }, 'chore: setup');
  mkdirSync(join(r.dir, 'node_modules'));
  const { profile } = init(r.dir);
  assert.match(profile.test.setup[0], /^ln -sfn .*\/node_modules node_modules$/);
});

test('Python repo uses pytest and has no changeset check', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/py.git' });
  r.commit({ 'pyproject.toml': '[project]\nname = "py"\n', 'CLAUDE.md': 'x\n' }, 'chore: setup');
  const { profile } = init(r.dir);
  assert.equal(profile.test.focused, 'uv run pytest {files}');
  assert.equal(profile.checks.changeset, undefined);
  assert.ok(profile.rulesFiles.includes('CLAUDE.md'));
});

test('base branch follows origin/HEAD, and prisma migrations enable migration-order', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/m.git' });
  const sha = r.commit({ 'prisma/migrations/20260101000000_a/migration.sql': 'x\n' }, 'chore: m');
  r.setOriginRef('main', sha);
  r.git(['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
  const { profile, report } = init(r.dir);
  assert.equal(profile.baseBranch, 'main');
  assert.equal(profile.checks['migration-order'].dir, 'prisma/migrations');
  assert.match(report, /history-wording/);
});

test('unknown test runner leaves a TODO the report flags', () => {
  const r = makeRepo({ remote: 'https://git.example.com/acme/x.git' });
  const { profile, report } = init(r.dir);
  assert.equal(profile.test.focused, 'TODO {files}');
  assert.match(report, /TODO/);
});
