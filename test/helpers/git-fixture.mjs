import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const run = (dir, args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();

/**
 * Throwaway repo with one initial commit, an origin remote URL, and
 * refs/remotes/origin/develop pointing at the initial commit.
 */
export function makeRepo({ remote = 'https://git.example.com/acme/demo.git' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pra-fx-'));
  run(dir, ['init', '-q', '-b', 'develop']);
  run(dir, ['config', 'user.name', 't']);
  run(dir, ['config', 'user.email', 't@example.com']);
  run(dir, ['remote', 'add', 'origin', remote]);
  const api = {
    dir,
    git: (args) => run(dir, args),
    commit(files, msg) {
      for (const [path, content] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), content);
      }
      run(dir, ['add', '-A']);
      run(dir, ['commit', '-q', '--allow-empty', '-m', msg]);
      return run(dir, ['rev-parse', 'HEAD']);
    },
    branch(name) { run(dir, ['checkout', '-q', '-b', name]); },
    setRemote(url) { run(dir, ['remote', 'set-url', 'origin', url]); },
    setOriginRef(name, sha) { run(dir, ['update-ref', `refs/remotes/origin/${name}`, sha]); },
  };
  api.base = api.commit({ 'README.md': 'init\n' }, 'init');
  api.setOriginRef('develop', api.base);
  return api;
}
