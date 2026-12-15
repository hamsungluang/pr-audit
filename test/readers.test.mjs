import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CORE_READERS, READER_HEADINGS } from '../skills/pr-audit/scripts/lib/schema.mjs';

const dir = new URL('../skills/pr-audit/readers/', import.meta.url).pathname;
const read = (name) => readFileSync(dir + name, 'utf8');

for (const key of CORE_READERS) {
  test(`reader ${key} has the fixed sections and evidence contract`, () => {
    const text = read(`${key}.md`);
    for (const h of READER_HEADINGS) assert.ok(text.includes(h), `${key} missing ${h}`);
    for (const lit of ['"file"', '"line"', 'patterns.md', `## ${key}`, '"done":true']) assert.ok(text.includes(lit), `${key} missing ${lit}`);
  });
}

test('test-strength mutates only in a throwaway worktree and always cleans up', () => {
  const text = read('test-strength.md');
  for (const lit of ['git worktree add', 'git worktree remove --force', 'succeeds or fails', '{files}', 'notRun']) assert.ok(text.includes(lit), lit);
});

test('verifier has the seven output sections, no nit cap and keeps check results', () => {
  const text = read('verifier.md');
  for (const h of ['### Important', '### Nit', '### CI will also report', '### Pre-existing', '### Needs author input', '### Not run', '### Not covered']) assert.ok(text.includes(h), h);
  assert.ok(!text.includes('at most 5'));
  assert.ok(text.includes('every location'));
  assert.ok(text.includes('checks.mjs'));
});
