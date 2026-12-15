import { git } from '../git.mjs';

const CHANGESET_TYPES = /^(?:feat|fix|refactor|perf)(?:\([^)]*\))?!?:/;
const result = (id, findings) => ({ id, status: findings.length ? 'fail' : 'pass', findings });

/** options: { dir, pattern } — new migration dirs must match pattern and sort after the base branch's newest. */
export function migrationOrder(ctx) {
  const { dir, pattern } = ctx.options;
  const prefix = dir.replace(/\/+$/, '') + '/';
  const added = [...new Set(ctx.diff.files
    .filter((f) => f.status === 'A' && f.path.startsWith(prefix))
    .map((f) => f.path.slice(prefix.length).split('/')[0])
    .filter((name) => name && !name.includes('.')))];
  if (added.length === 0) return { id: 'migration-order', status: 'skip', findings: [] };
  const re = new RegExp(pattern);
  const existing = git(ctx.repo, ['ls-tree', '--name-only', `${ctx.baseRef}:${dir}`])
    .split('\n').filter((n) => re.test(n)).sort();
  const newest = existing.at(-1);
  const findings = [];
  for (const name of added.sort()) {
    if (!re.test(name)) findings.push({ file: prefix + name, line: null, message: `migration directory ${name} does not match the naming format ${pattern}` });
    else if (newest && name <= newest) findings.push({ file: prefix + name, line: null, message: `migration directory ${name} sorts before the newest one on ${ctx.baseRef} (${newest}): regenerate the timestamp` });
  }
  return result('migration-order', findings);
}

/** options: { package } — feat/fix/refactor/perf commits need an added changeset naming the package. */
export function changeset(ctx) {
  if (!ctx.diff.commitSubjects.some((s) => CHANGESET_TYPES.test(s))) return { id: 'changeset', status: 'skip', findings: [] };
  const pkg = ctx.options.package;
  const files = ctx.diff.files.filter((f) => f.status === 'A' && /^\.changeset\/.+\.md$/.test(f.path) && !/README\.md$/i.test(f.path));
  if (files.length === 0) return result('changeset', [{ file: null, line: null, message: `There are feat/fix/refactor/perf commits but no new changeset (package ${pkg})` }]);
  const names = new RegExp(`^\\s*['"]${pkg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]\\s*:`, 'm');
  const ok = files.some((f) => names.test(git(ctx.repo, ['show', `${ctx.head}:${f.path}`])));
  return result('changeset', ok ? [] : [{ file: files[0].path, line: null, message: `The new changeset does not name the package '${pkg}'` }]);
}
