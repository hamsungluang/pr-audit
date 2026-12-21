import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const skillDir = root + 'skills/pr-audit/';
const skill = readFileSync(skillDir + 'SKILL.md', 'utf8');

test('frontmatter names the skill and describes when to use it', () => {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(skill);
  assert.ok(fm, 'frontmatter missing');
  assert.match(fm[1], /^name: pr-audit$/m);
  const desc = /^description: (.+)$/m.exec(fm[1]);
  assert.ok(desc && desc[1].length > 40 && !/Placeholder/.test(desc[1]));
});

test('every referenced reader and script exists', () => {
  const refs = [...skill.matchAll(/\b((?:readers|scripts)\/[\w./-]+\.(?:md|mjs))/g)].map((m) => m[1]);
  assert.ok(refs.length >= 6, `too few references: ${refs}`);
  for (const ref of new Set(refs)) assert.ok(existsSync(skillDir + ref), `missing ${ref}`);
});

test('skill covers related skills, the no-change exit, read-only rule and the data dir', () => {
  for (const lit of ['/pr-audit:init', '/pr-audit:learn', '/pr-audit:backtest', 'noChanges', 'read-only', 'PR_AUDIT_HOME', 'whether it succeeds or fails']) assert.ok(skill.includes(lit), lit);
});

test('init, learn and backtest are skills whose script references exist', () => {
  for (const name of ['init', 'learn', 'backtest', 'plan-review']) {
    const text = readFileSync(root + `skills/${name}/SKILL.md`, 'utf8');
    assert.match(text, new RegExp(`^name: ${name}$`, 'm'));
    for (const m of text.matchAll(/<skill>\/(scripts\/[\w./-]+\.mjs)/g)) assert.ok(existsSync(skillDir + m[1]), `${name}: missing ${m[1]}`);
  }
});

test('README documents plugin install and the data dir', () => {
  const readme = readFileSync(root + 'README.md', 'utf8');
  for (const lit of ['/plugin marketplace add', '/plugin install pr-audit@pr-audit', 'PR_AUDIT_HOME']) assert.ok(readme.includes(lit), lit);
});
