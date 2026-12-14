import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CORE_READERS } from '../skills/pr-audit/scripts/lib/schema.mjs';

const dir = new URL('../skills/pr-audit/readers/', import.meta.url).pathname;
const read = (name) => readFileSync(dir + name, 'utf8');
export const READER_HEADINGS = ['## 输入', '## 只看什么', '## 怎么查', '## 不要报', '## 输出格式'];

for (const key of CORE_READERS) {
  test(`reader ${key} has the fixed sections and evidence contract`, () => {
    const text = read(`${key}.md`);
    for (const h of READER_HEADINGS) assert.ok(text.includes(h), `${key} missing ${h}`);
    for (const lit of ['"file"', '"line"', 'patterns.md', `## ${key}`, '"done":true']) assert.ok(text.includes(lit), `${key} missing ${lit}`);
  });
}

test('test-strength mutates only in a throwaway worktree and always cleans up', () => {
  const text = read('test-strength.md');
  for (const lit of ['git worktree add', 'git worktree remove --force', '无论成败', '{files}', 'notRun']) assert.ok(text.includes(lit), lit);
});

test('verifier has the six output sections, the nit cap and keeps check results', () => {
  const text = read('verifier.md');
  for (const h of ['### Important', '### Nit', '### Pre-existing', '### 待作者确认', '### 未能执行', '### 未覆盖']) assert.ok(text.includes(h), h);
  assert.ok(text.includes('最多 5 条'));
  assert.ok(text.includes('design-scope'));
  assert.ok(text.includes('checks.mjs'));
});
