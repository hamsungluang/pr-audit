import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const CLI = new URL('../skills/pr-audit/scripts/lint-profiles.mjs', import.meta.url).pathname;
const FIXTURE = new URL('./fixtures/home/profiles', import.meta.url).pathname;

function copy() {
  const dir = mkdtempSync(join(tmpdir(), 'pra-lint-'));
  cpSync(FIXTURE, dir, { recursive: true });
  return { dir, p: (f) => join(dir, 'acme__demo', f) };
}
const lint = (dir, extra = []) => spawnSync(process.execPath, [CLI, '--profiles', dir, ...extra], { encoding: 'utf8' });
const edit = (file, fn) => writeFileSync(file, fn(readFileSync(file, 'utf8')));

test('a valid profile lints clean and prints stats', () => {
  const r = lint(FIXTURE);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /acme__demo/);
  assert.match(r.stdout, /rows 2/);
});

test('an extra reader without a prompt file fails', () => {
  const { dir, p } = copy();
  edit(p('profile.json'), (s) => s.replace('"extra": ["extra-one"]', '"extra": ["extra-one", "ghost"]'));
  const r = lint(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /ghost/);
});

test('an unknown check id fails', () => {
  const { dir, p } = copy();
  edit(p('profile.json'), (s) => s.replace('"hardcoded-count": {}', '"hardcoded-count": {}, "nope": {}'));
  const r = lint(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /nope/);
});

test('a topic rule naming an unknown reader fails', () => {
  const { dir, p } = copy();
  edit(p('profile.json'), (s) => s.replace('"readers": ["extra-one"], "docs"', '"readers": ["mystery"], "docs"'));
  const r = lint(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /mystery/);
});

test('patterns citing a PR absent from findings fails', () => {
  const { dir, p } = copy();
  edit(p('patterns.md'), (s) => s + '- check: another (e.g. #9999 F1)\n');
  const r = lint(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /#9999/);
});

test('a dimension without a patterns section fails', () => {
  const { dir, p } = copy();
  edit(p('patterns.md'), (s) => s.replace('## correctness', '## something-else'));
  const r = lint(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /correctness/);
});

test('--require-round1 fails when round-1 rows disagree on commitId', () => {
  const { dir, p } = copy();
  edit(p('findings.jsonl'), (s) => s.replace(/("fid":"F2".*?)/, '$1').replace(/"commitId":"a{40}"(?=,"fid":"F2")/, `"commitId":"${'b'.repeat(40)}"`));
  const r = lint(dir, ['--require-round1', '1']);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /commitId/);
  assert.equal(lint(FIXTURE, ['--require-round1', '1']).status, 0);
  assert.equal(lint(FIXTURE, ['--require-round1', '2']).status, 1);
});

test('--key limits linting to one profile', () => {
  const r = lint(FIXTURE, ['--key', 'acme__demo']);
  assert.equal(r.status, 0);
  assert.equal(lint(FIXTURE, ['--key', 'missing']).status, 1);
});
