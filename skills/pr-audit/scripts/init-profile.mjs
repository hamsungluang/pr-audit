#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { git } from './lib/git.mjs';
import { normalizeRemote, validateProfile } from './lib/profile.mjs';

const MD_LINK = /\]\(([^)\s#]+\.md)(?:#[^)]*)?\)/g;

function remoteHost(url) {
  const m = /^[a-z+]+:\/\/(?:[^@/]+@)?([^/:]+)/i.exec(url) ?? /^[^@\s]+@([^:\s]+):/.exec(url);
  return m ? m[1] : 'unknown';
}

function baseBranch(repo) {
  try { return git(repo, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']).trim().replace(/^origin\//, ''); } catch {}
  try { git(repo, ['rev-parse', '--verify', '--quiet', 'refs/remotes/origin/develop']); return 'develop'; } catch {}
  return 'main';
}

function rulesFiles(repo) {
  const out = [];
  for (const top of ['AGENTS.md', 'CLAUDE.md']) {
    if (!existsSync(join(repo, top))) continue;
    out.push(top);
    for (const [, link] of readFileSync(join(repo, top), 'utf8').matchAll(MD_LINK)) {
      const rel = link.replace(/^\.\//, '');
      if (/^https?:/.test(rel) || !rel.startsWith('docs/') || out.includes(rel)) continue;
      if (existsSync(join(repo, rel))) out.push(rel);
    }
  }
  return out;
}

/** Link the checkout's installed deps; with none installed, install into the temp worktree with git hooks off (HUSKY=0) so the shared git config is left alone. */
function jsSetup(repo) {
  if (existsSync(join(repo, 'node_modules'))) return `ln -sfn ${resolve(repo)}/node_modules node_modules`;
  if (existsSync(join(repo, 'pnpm-lock.yaml'))) return 'HUSKY=0 pnpm install --frozen-lockfile --prefer-offline';
  if (existsSync(join(repo, 'yarn.lock'))) return 'HUSKY=0 yarn install --frozen-lockfile';
  if (existsSync(join(repo, 'package-lock.json'))) return 'HUSKY=0 npm ci';
  return `ln -sfn ${resolve(repo)}/node_modules node_modules`;
}

function testCommand(repo) {
  const pkgFile = join(repo, 'package.json');
  if (existsSync(pkgFile)) {
    const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const setup = [jsSetup(repo)];
    if (deps.vitest) return { setup, focused: './node_modules/.bin/vitest run {files}', runner: 'vitest' };
    if (deps.jest) return { setup, focused: './node_modules/.bin/jest {files}', runner: 'jest' };
  }
  if (existsSync(join(repo, 'pyproject.toml'))) return { setup: ['uv sync --frozen'], focused: 'uv run pytest {files}', runner: 'pytest' };
  return { setup: [], focused: 'TODO {files}', runner: null };
}

function main() {
  const { values } = parseArgs({ options: { repo: { type: 'string' }, out: { type: 'string' } } });
  if (!values.repo || !values.out) { console.error('--repo and --out required'); process.exit(2); }
  const repo = values.repo;
  const url = git(repo, ['remote', 'get-url', 'origin']).trim();
  const slug = normalizeRemote(url);
  const [owner, name] = slug.split('/');
  const { runner, ...test } = testCommand(repo);
  const checks = { 'pr-body-sha': {}, 'hardcoded-count': {}, 'unsourced-claim': {} };
  const notes = [];
  if (existsSync(join(repo, '.changeset')) && existsSync(join(repo, 'package.json'))) {
    checks.changeset = { package: JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).name };
  }
  if (existsSync(join(repo, 'prisma', 'migrations'))) checks['migration-order'] = { dir: 'prisma/migrations', pattern: '^\\d{14}_[a-z0-9_]+$' };
  const profile = {
    remotes: [slug], gitea: { host: remoteHost(url), owner, repo: name }, baseBranch: baseBranch(repo),
    rulesFiles: rulesFiles(repo), topicRules: [], test, checks, readers: { extra: [] }, dimensions: [],
  };
  const errs = validateProfile(profile);
  if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
  mkdirSync(values.out, { recursive: true });
  writeFileSync(join(values.out, 'profile.json'), JSON.stringify(profile, null, 2) + '\n');

  notes.push(`Repository: ${slug} (${profile.gitea.host}), base branch: ${profile.baseBranch}`);
  notes.push(`Rules files: ${profile.rulesFiles.join(', ') || '(no AGENTS.md / CLAUDE.md found)'}`);
  notes.push(runner ? `Test command: ${test.focused} (detected as ${runner})` : '⚠ Test command: TODO - no test framework detected; fill in test.focused and test.setup manually, otherwise mutation testing cannot run');
  notes.push(`Enabled checks: ${Object.keys(checks).join(', ')}`);
  notes.push('history-wording is not enabled by default: if the rules files forbid change-history wording in comments, add it to checks and fill in patterns');
  notes.push('topicRules and readers.extra are empty: add the repo-specific rules-doc mapping and repo-specific readers manually');
  process.stdout.write(notes.join('\n') + '\n');
}

main();
