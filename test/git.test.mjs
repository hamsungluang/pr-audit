import assert from 'node:assert/strict';
import test from 'node:test';
import { collectDiff } from '../skills/pr-audit/scripts/lib/git.mjs';
import { makeRepo } from './helpers/git-fixture.mjs';

test('collectDiff keeps non-ASCII paths with spaces verbatim', () => {
  const r = makeRepo();
  r.branch('feat/x');
  const head = r.commit({ 'docs/中文 文件.md': 'a\nb\n' }, 'docs: add');
  const d = collectDiff(r.dir, r.base, head);
  assert.equal(d.files[0].path, 'docs/中文 文件.md');
  assert.equal(d.files[0].status, 'A');
  assert.deepEqual(d.addedLines.map((l) => [l.file, l.line, l.text]), [['docs/中文 文件.md', 1, 'a'], ['docs/中文 文件.md', 2, 'b']]);
  assert.deepEqual(d.commitSubjects, ['docs: add']);
});

test('collectDiff numbers added lines from the hunk header', () => {
  const r = makeRepo();
  const mid = r.commit({ 'src/a.ts': 'one\ntwo\nthree\n' }, 'chore: a');
  const head = r.commit({ 'src/a.ts': 'one\ntwo\nNEW\nthree\n' }, 'feat: b');
  const d = collectDiff(r.dir, mid, head);
  assert.deepEqual(d.addedLines, [{ file: 'src/a.ts', line: 3, text: 'NEW' }]);
  assert.equal(d.files[0].status, 'M');
});
