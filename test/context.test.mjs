import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { globToRegExp, selectReaders } from '../skills/pr-audit/scripts/lib/select.mjs';
import { makeRepo } from './helpers/git-fixture.mjs';

const CLI = new URL('../skills/pr-audit/scripts/context.mjs', import.meta.url).pathname;
const baseProfile = (over = {}) => ({
  remotes: ['acme/demo'], gitea: { host: 'h', owner: 'acme', repo: 'demo' }, baseBranch: 'develop', rulesFiles: ['AGENTS.md'],
  topicRules: [], test: { setup: [], focused: 'x {files}' }, checks: {}, readers: { extra: [] }, ...over,
});

function profilesWith(profile) {
  const dir = mkdtempSync(join(tmpdir(), 'pra-prof-'));
  mkdirSync(join(dir, 'acme__demo'));
  writeFileSync(join(dir, 'acme__demo', 'profile.json'), JSON.stringify(profile));
  return dir;
}

function runCli(repo, profiles, extra = []) {
  const out = mkdtempSync(join(tmpdir(), 'pra-out-'));
  const p = spawnSync(process.execPath, [CLI, '--repo', repo, '--profiles', profiles, '--out', out, ...extra], { encoding: 'utf8' });
  const ctx = p.status === 0 ? JSON.parse(readFileSync(join(out, 'context.json'), 'utf8')) : null;
  return { p, ctx, out };
}

test('globToRegExp supports **, * and braces', () => {
  assert.ok(globToRegExp('prisma/**').test('prisma/migrations/x/migration.sql'));
  assert.ok(globToRegExp('**/*.sql').test('a.sql'));
  assert.ok(globToRegExp('**/*.sql').test('db/x/a.sql'));
  assert.ok(globToRegExp('src/**/{finance,profit}/**').test('src/modules/finance/a.ts'));
  assert.ok(!globToRegExp('src/*.ts').test('src/a/b.ts'));
});

test('docs-only change selects text-impl and rules-compliance', () => {
  const r = selectReaders(['docs/x.md'], baseProfile());
  assert.deepEqual(r.readers, ['text-impl', 'rules-compliance']);
  assert.equal(r.skipped.length, 3);
  assert.ok(r.docs.includes('AGENTS.md'));
});

test('source change selects all core readers but no profile extras', () => {
  const r = selectReaders(['src/a.py'], baseProfile({ readers: { extra: ['sql-migration'] } }));
  assert.ok(r.readers.includes('correctness'));
  assert.ok(!r.readers.includes('sql-migration'));
  assert.deepEqual(r.skipped, [{ key: 'sql-migration', reason: 'not touched by this change' }]);
});

test('topic rules add readers and docs', () => {
  const profile = baseProfile({
    readers: { extra: ['sql-migration'] },
    topicRules: [{ globs: ['prisma/**'], readers: ['sql-migration'], docs: ['docs/agents/prisma-migrations.md'] }],
  });
  const r = selectReaders(['prisma/x.sql'], profile);
  assert.ok(r.readers.includes('sql-migration'));
  assert.ok(r.docs.includes('docs/agents/prisma-migrations.md'));
});

test('missing origin base branch exits 2 with a fetch hint', () => {
  const r = makeRepo();
  r.git(['update-ref', '-d', 'refs/remotes/origin/develop']);
  const { p } = runCli(r.dir, profilesWith(baseProfile()));
  assert.equal(p.status, 2);
  assert.match(p.stderr, /git fetch origin develop/);
});

test('no changes against base reports noChanges and no readers', () => {
  const r = makeRepo();
  const { p, ctx } = runCli(r.dir, profilesWith(baseProfile()));
  assert.equal(p.status, 0, p.stderr);
  assert.equal(ctx.noChanges, true);
  assert.deepEqual(ctx.readers, []);
});

test('a target branch missing from origin falls back to the base branch with a note', () => {
  const r = makeRepo();
  r.branch('feat/x');
  r.commit({ 'src/a.ts': 'x\n' }, 'feat: a');
  const { ctx } = runCli(r.dir, profilesWith(baseProfile()), ['--pr-base', 'feat/gone']);
  assert.match(ctx.baseNote, /feat\/gone/);
  assert.equal(ctx.base, r.base);
});

test('stacked PR reviews only its own layer', () => {
  const r = makeRepo();
  r.branch('feat/lower');
  const lower = r.commit({ 'src/lower.ts': 'x\n' }, 'feat: lower');
  r.setOriginRef('feat/lower', lower);
  r.branch('feat/upper');
  r.commit({ 'src/upper.ts': 'y\n' }, 'feat: upper');
  const { ctx } = runCli(r.dir, profilesWith(baseProfile()), ['--pr-base', 'feat/lower']);
  assert.deepEqual(ctx.files.map((f) => f.path), ['src/upper.ts']);
  assert.equal(ctx.baseNote, null);
});

test('rules.md concatenates docs read from origin base branch', () => {
  const r = makeRepo();
  r.setOriginRef('develop', r.commit({ 'AGENTS.md': 'RULE-ONE\n' }, 'docs: rules'));
  r.branch('feat/x');
  r.commit({ 'AGENTS.md': 'LOCAL-EDIT\n', 'src/a.ts': 'x\n' }, 'feat: a');
  const { out } = runCli(r.dir, profilesWith(baseProfile()));
  const rules = readFileSync(join(out, 'rules.md'), 'utf8');
  assert.match(rules, /<!-- AGENTS.md -->/);
  assert.match(rules, /RULE-ONE/);
  assert.doesNotMatch(rules, /LOCAL-EDIT/);
});

test('profileDrift reports missing listed docs and unlisted linked docs on the base branch', () => {
  const r = makeRepo();
  r.setOriginRef('develop', r.commit({
    'AGENTS.md': 'See [api](docs/api.md), [ignored](docs/old.md), [web](https://x.dev/a.md) and @docs/new.md\n',
    'docs/api.md': 'a\n', 'docs/old.md': 'o\n', 'docs/new.md': 'n\n',
  }, 'docs: rules'));
  r.branch('feat/x');
  r.commit({ 'src/a.ts': 'x\n' }, 'feat: a');
  const profile = baseProfile({ rulesFiles: ['AGENTS.md', 'docs/gone.md'], topicRules: [{ globs: ['src/**'], docs: ['docs/api.md'], readers: [] }], ignoredDocs: ['docs/old.md'] });
  const { out } = runCli(r.dir, profilesWith(profile));
  const { profileDrift } = JSON.parse(readFileSync(join(out, 'context.json'), 'utf8'));
  assert.deepEqual(profileDrift.map((d) => [d.kind, d.path]), [['missing-rule-doc', 'docs/gone.md'], ['unlisted-rule-doc', 'docs/new.md']]);
});

test('missing profile exits 3 pointing at init', () => {
  const r = makeRepo({ remote: 'https://h/acme/unknown.git' });
  const { p } = runCli(r.dir, profilesWith(baseProfile()));
  assert.equal(p.status, 3);
  assert.match(p.stderr, /init/);
});
