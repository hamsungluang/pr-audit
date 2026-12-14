import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { CORE_DIMENSIONS, CORE_READERS, readFindings, validateFinding } from '../skills/pr-audit/scripts/lib/schema.mjs';

const good = {
  pr: 3477, reviewId: 10, reviewer: 'r', round: 1, commitId: 'a'.repeat(40), fid: 'F1',
  dimension: 'text-impl', severity: 'must', summary: 's', url: 'https://x/y', excludeFromRecall: false,
};

test('core readers are the core dimensions minus design-scope', () => {
  assert.deepEqual([...CORE_READERS, 'design-scope'].sort(), [...CORE_DIMENSIONS].sort());
});

test('a well-formed finding has no errors', () => {
  assert.deepEqual(validateFinding(good, CORE_DIMENSIONS), []);
});

test('each malformed field is named in an error', () => {
  const { commitId, ...noCommit } = good;
  for (const [obj, field] of [[noCommit, 'commitId'], [{ ...good, dimension: 'style' }, 'dimension'], [{ ...good, fid: '' }, 'fid']]) {
    const errs = validateFinding(obj, CORE_DIMENSIONS);
    assert.equal(errs.length, 1, JSON.stringify(errs));
    assert.match(errs[0], new RegExp(field));
  }
});

test('profile dimensions extend the allowed set', () => {
  assert.notDeepEqual(validateFinding({ ...good, dimension: 'caliber' }, CORE_DIMENSIONS), []);
  assert.deepEqual(validateFinding({ ...good, dimension: 'caliber' }, [...CORE_DIMENSIONS, 'caliber']), []);
});

test('readFindings reports the offending line number', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pra-'));
  const f = join(dir, 'f.jsonl');
  writeFileSync(f, JSON.stringify(good) + '\n' + JSON.stringify({ ...good, fid: '' }) + '\n');
  assert.throws(() => readFindings(f, CORE_DIMENSIONS), /line 2/);
});
