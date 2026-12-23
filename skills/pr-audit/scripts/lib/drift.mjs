import { posix } from 'node:path';
import { git } from './git.mjs';

const ENTRY_DOCS = ['AGENTS.md', 'CLAUDE.md'];

const fileAt = (repo, ref, path) => { try { return git(repo, ['show', `${ref}:${path}`]); } catch { return null; } };

/** Markdown links (`](x.md)`) and `@x.md` imports, resolved against the linking file and limited to repo .md files. */
export function linkedDocs(from, text) {
  const out = new Set();
  const add = (raw) => {
    const link = raw.split('#')[0].trim();
    if (!link || /^[a-z]+:/i.test(link) || link.startsWith('/') || !link.endsWith('.md')) return;
    const path = posix.normalize(posix.join(posix.dirname(from), link));
    if (!path.startsWith('..')) out.add(path);
  };
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) add(m[1]);
  for (const m of text.matchAll(/(?:^|\s)@([\w./-]+\.md)\b/gm)) add(m[1]);
  return [...out];
}

/**
 * Signs that the profile no longer matches the repo on the base ref:
 * a listed rule doc that is gone, or a doc AGENTS.md / CLAUDE.md links that the profile neither lists nor ignores.
 */
export function profileDrift(repo, baseRef, profile) {
  const listed = new Set([...profile.rulesFiles, ...profile.topicRules.flatMap((r) => r.docs)]);
  const ignored = new Set(profile.ignoredDocs ?? []);
  const drift = [];
  for (const path of listed) {
    if (fileAt(repo, baseRef, path) === null) drift.push({ kind: 'missing-rule-doc', path, fix: `remove or rename ${path} in rulesFiles / topicRules` });
  }
  const seen = new Set();
  for (const from of ENTRY_DOCS) {
    const text = fileAt(repo, baseRef, from);
    if (text === null) continue;
    for (const path of linkedDocs(from, text)) {
      if (listed.has(path) || ignored.has(path) || seen.has(path) || fileAt(repo, baseRef, path) === null) continue;
      seen.add(path);
      drift.push({ kind: 'unlisted-rule-doc', path, from, fix: `add ${path} to rulesFiles or a topicRules entry's docs, or to ignoredDocs` });
    }
  }
  return drift;
}
