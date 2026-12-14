import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { prAuditHome, profilesDir } from '../skills/pr-audit/scripts/lib/home.mjs';
import {
  AmbiguousProfileError, NoProfileError, normalizeRemote, resolveProfile, validateProfile,
} from '../skills/pr-audit/scripts/lib/profile.mjs';

export const minimalProfile = (remotes = ['acme/demo']) => ({
  remotes, gitea: { host: 'git.example.com', owner: 'acme', repo: 'demo' }, baseBranch: 'develop',
  rulesFiles: [], topicRules: [], test: { setup: [], focused: 'run {files}' }, checks: {}, readers: { extra: [] },
});

test('PR_AUDIT_HOME overrides the data root', () => {
  const old = process.env.PR_AUDIT_HOME;
  process.env.PR_AUDIT_HOME = '/x';
  assert.equal(profilesDir(), '/x/profiles');
  delete process.env.PR_AUDIT_HOME;
  assert.match(profilesDir(), /\/\.config\/pr-audit\/profiles$/);
  assert.match(prAuditHome(), /\/\.config\/pr-audit$/);
  if (old !== undefined) process.env.PR_AUDIT_HOME = old;
});

test('normalizeRemote strips host, scheme, credentials and .git', () => {
  for (const url of [
    'https://x@git.example.com/acme/web-server.git',
    'http://git.example.org:23000/acme/web-server.git',
    'git@git.example.com:acme/web-server.git',
  ]) assert.equal(normalizeRemote(url), 'acme/web-server');
});

test('validateProfile accepts a minimal profile and names a bad focused command', () => {
  assert.deepEqual(validateProfile(minimalProfile()), []);
  const bad = minimalProfile();
  bad.test.focused = 'run all';
  assert.ok(validateProfile(bad).some((e) => /focused/.test(e)));
});

function repoWithRemote(url) {
  const dir = mkdtempSync(join(tmpdir(), 'pra-repo-'));
  execFileSync('git', ['init', '-q', dir]);
  execFileSync('git', ['-C', dir, 'remote', 'add', 'origin', url]);
  return dir;
}

function profiles(entries) {
  const dir = mkdtempSync(join(tmpdir(), 'pra-prof-'));
  for (const [key, prof] of Object.entries(entries)) {
    mkdirSync(join(dir, key));
    writeFileSync(join(dir, key, 'profile.json'), JSON.stringify(prof));
  }
  return dir;
}

test('resolveProfile finds the profile whose remotes match origin', () => {
  const repo = repoWithRemote('https://git.example.com/acme/demo.git');
  const r = resolveProfile(repo, profiles({ acme__demo: minimalProfile(), acme__other: minimalProfile(['acme/other']) }));
  assert.equal(r.key, 'acme__demo');
});

test('resolveProfile throws NoProfileError when nothing matches', () => {
  const repo = repoWithRemote('https://git.example.com/acme/none.git');
  assert.throws(() => resolveProfile(repo, profiles({ acme__demo: minimalProfile() })), NoProfileError);
});

test('resolveProfile throws AmbiguousProfileError naming every match', () => {
  const repo = repoWithRemote('https://git.example.com/acme/demo.git');
  assert.throws(
    () => resolveProfile(repo, profiles({ a: minimalProfile(), b: minimalProfile() })),
    (e) => e instanceof AmbiguousProfileError && /\ba\b/.test(e.message) && /\bb\b/.test(e.message),
  );
});
