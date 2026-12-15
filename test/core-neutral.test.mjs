import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

/**
 * Names of specific repositories, organisations or people belong in user profiles, never in the plugin.
 * The list is private, so it lives in the untracked file `.forbidden-words` (one word per line); without it the repo check is skipped.
 */
const WORDS_FILE = new URL('../.forbidden-words', import.meta.url).pathname;
const FORBIDDEN = existsSync(WORDS_FILE) ? readFileSync(WORDS_FILE, 'utf8').split('\n').map((w) => w.trim()).filter(Boolean) : [];

function violations(dir, words = FORBIDDEN) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        for (const word of words) if (line.includes(word)) out.push(`${p}:${i + 1}: ${word}`);
      });
    }
  };
  walk(dir);
  return out;
}

test('the guard detects a repo-specific word', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pra-neutral-'));
  mkdirSync(join(dir, 'readers'));
  writeFileSync(join(dir, 'readers', 'x.md'), 'check acme-internal here\n');
  assert.deepEqual(violations(dir, ['acme-internal']).map((v) => v.split(': ')[1]), ['acme-internal']);
});

test('the plugin skill directory names no specific repository, org or person', () => {
  assert.deepEqual(violations(new URL('../skills', import.meta.url).pathname), []);
});
