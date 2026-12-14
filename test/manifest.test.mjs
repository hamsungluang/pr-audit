import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('..', import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(root + p, 'utf8'));

test('three manifests share name and version with package.json', () => {
  const pkg = json('package.json');
  const claude = json('.claude-plugin/plugin.json');
  const market = json('.claude-plugin/marketplace.json');
  const codex = json('.codex-plugin/plugin.json');
  for (const m of [claude, market, codex]) assert.equal(m.name, 'pr-audit');
  assert.equal(claude.version, pkg.version);
  assert.equal(market.plugins[0].version, pkg.version);
  assert.equal(codex.version, pkg.version);
});

test('marketplace points at the repo itself and codex lists the skills dir', () => {
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].source, './');
  const codex = json('.codex-plugin/plugin.json');
  assert.equal(codex.skills, './skills/');
  assert.ok(existsSync(root + 'skills/pr-audit/SKILL.md'));
});

test('codex marketplace lists the plugin from the repo root', () => {
  const m = json('.agents/plugins/marketplace.json');
  assert.equal(m.name, 'pr-audit');
  assert.equal(m.plugins[0].name, 'pr-audit');
  assert.equal(m.plugins[0].source.source, 'local');
  assert.equal(m.plugins[0].source.path, './');
});
