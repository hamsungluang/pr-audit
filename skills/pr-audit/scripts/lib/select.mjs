import { CORE_READERS } from './schema.mjs';

const SOURCE_EXT = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|vue|py|go|rs|java|kt|sql|sh)$/;
const TEST_PATH = /(?:^|\/)(?:test|tests|__tests__)\/|\.(?:spec|test)\.[^./]+$|(?:^|\/)test_[^/]*\.py$|_test\.py$/;
const DOC_PATH = /\.md$|^\.changeset\//;

const SOURCE_READERS = ['correctness', 'sibling-reuse', 'test-strength', 'text-impl', 'text-quality', 'rules-compliance', 'design-scope'];
const TEST_READERS = ['test-strength', 'rules-compliance'];
const DOC_READERS = ['text-impl', 'text-quality', 'rules-compliance'];
const OTHER_READERS = ['rules-compliance'];

/** Minimal glob: `**` spans directories, `*` stays within one, `?` one char, `{a,b}` alternation. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      i++;
      if (glob[i + 1] === '/') { i++; re += '(?:.*/)?'; } else re += '.*';
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{') {
      const end = glob.indexOf('}', i);
      re += '(?:' + glob.slice(i + 1, end).split(',').map((s) => s.replace(/[.+^$()|[\]\\]/g, '\\$&')).join('|') + ')';
      i = end;
    } else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

function readersForPath(path) {
  if (TEST_PATH.test(path)) return TEST_READERS;
  if (DOC_PATH.test(path)) return DOC_READERS;
  if (SOURCE_EXT.test(path)) return SOURCE_READERS;
  return OTHER_READERS;
}

/** Which readers to dispatch and which rule docs to load for a set of changed paths. */
export function selectReaders(paths, profile) {
  const chosen = new Set();
  const docs = new Set(profile.rulesFiles);
  for (const path of paths) {
    for (const r of readersForPath(path)) chosen.add(r);
    for (const rule of profile.topicRules) {
      if (!rule.globs.some((g) => globToRegExp(g).test(path))) continue;
      for (const r of rule.readers) chosen.add(r);
      for (const d of rule.docs) docs.add(d);
    }
  }
  const all = [...CORE_READERS, ...profile.readers.extra];
  return {
    readers: all.filter((r) => chosen.has(r)),
    docs: [...docs],
    skipped: all.filter((r) => !chosen.has(r)).map((key) => ({ key, reason: 'not touched by this change' })),
  };
}
