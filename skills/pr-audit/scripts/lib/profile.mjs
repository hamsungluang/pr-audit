import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export class NoProfileError extends Error {}
export class AmbiguousProfileError extends Error {}

const strArr = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** @returns {string[]} one message per invalid field; empty when valid */
export function validateProfile(p) {
  if (!p || typeof p !== 'object') return ['profile: not an object'];
  const errs = [];
  const req = (field, ok, why) => { if (!ok) errs.push(`${field}: ${why}`); };
  req('remotes', strArr(p.remotes) && p.remotes.length > 0 && p.remotes.every((r) => /^[^/\s]+\/[^/\s]+$/.test(r)), 'non-empty list of owner/repo');
  req('gitea', p.gitea && ['host', 'owner', 'repo'].every((k) => typeof p.gitea[k] === 'string' && p.gitea[k]), '{host, owner, repo} required');
  req('baseBranch', typeof p.baseBranch === 'string' && p.baseBranch.length > 0, 'non-empty string required');
  req('rulesFiles', strArr(p.rulesFiles), 'string list required');
  req('topicRules', Array.isArray(p.topicRules) && p.topicRules.every((r) => r && strArr(r.globs) && strArr(r.docs) && strArr(r.readers)), 'list of {globs, docs, readers}');
  req('test.setup', p.test && strArr(p.test.setup), 'string list required');
  req('test.focused', p.test && typeof p.test.focused === 'string' && p.test.focused.includes('{files}'), 'must contain {files}');
  req('checks', p.checks && typeof p.checks === 'object' && !Array.isArray(p.checks), 'object required');
  req('readers.extra', p.readers && strArr(p.readers.extra), 'string list required');
  if (p.dimensions !== undefined) req('dimensions', strArr(p.dimensions), 'string list required');
  if (p.ignoredDocs !== undefined) req('ignoredDocs', strArr(p.ignoredDocs), 'string list required');
  return errs;
}

/** https / http / scp-style remote → "owner/repo" */
export function normalizeRemote(url) {
  const path = url.trim()
    .replace(/^[a-z+]+:\/\/[^/]+\//i, '')
    .replace(/^[^@\s]+@[^:\s]+:/, '')
    .replace(/\.git$/, '')
    .replace(/\/+$/, '');
  return path.split('/').slice(-2).join('/');
}

export function resolveProfile(repoPath, profilesDir) {
  const remote = normalizeRemote(execFileSync('git', ['-C', repoPath, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }));
  const matches = [];
  if (existsSync(profilesDir)) {
    for (const key of readdirSync(profilesDir)) {
      const file = join(profilesDir, key, 'profile.json');
      if (!existsSync(file)) continue;
      const profile = JSON.parse(readFileSync(file, 'utf8'));
      if (Array.isArray(profile.remotes) && profile.remotes.includes(remote)) matches.push({ key, dir: join(profilesDir, key), profile });
    }
  }
  if (matches.length === 0) throw new NoProfileError(`no profile for ${remote} in ${profilesDir}; run pr-audit init`);
  if (matches.length > 1) throw new AmbiguousProfileError(`${remote} matches several profiles: ${matches.map((m) => m.key).join(', ')}`);
  return matches[0];
}
