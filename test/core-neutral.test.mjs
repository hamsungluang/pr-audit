import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

/** Names of specific repositories, organisations or people: these belong in user profiles, never in the plugin. */
const FORBIDDEN = ['ADR-0033'];

function violations(dir) {
  const out = [];
  const walk = (d) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        for (const word of FORBIDDEN) if (line.includes(word)) out.push(`${p}:${i + 1}: ${word}`);
      });
    }
  };
  walk(dir);
  return out;
}

test('the guard detects a repo-specific word', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pra-neutral-'));
  mkdirSync(join(dir, 'readers'));
  writeFileSync(join(dir, 'readers', 'x.md'), 'check ADR-0033 here\n');
  assert.deepEqual(violations(dir).map((v) => v.split(': ')[1]), ['ADR-0033']);
});

test('the plugin skill directory names no specific repository, org or person', () => {
  assert.deepEqual(violations(new URL('../skills', import.meta.url).pathname), []);
});
