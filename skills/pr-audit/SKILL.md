---
name: pr-audit
description: Pre-push, per-dimension self-review of a PR. Use when the user says "self-review", "pr-audit", 「自审」「pr-audit」「推送前帮我审一下」, or is about to submit a PR in a configured repo. It first runs deterministic checks, then dispatches dimension-specific readers (test strength including mutation testing, text matches implementation, text quality, sibling reuse, correctness, repo rules, design and scope, plus repo-specific readers), and finally verifies every finding, printing a graded checklist in the conversation only.
---

# pr-audit

Run a per-dimension self-review of the current repo before pushing. Results are printed in the conversation only; nothing is written to any remote and no code is changed automatically.

## Paths and data

- The directory containing this file is called `<skill>`: scripts are in `<skill>/scripts/`, the generic readers in `<skill>/readers/`.
- The user data root is `$PR_AUDIT_HOME` (`~/.config/pr-audit` when unset). Each repo's profile lives in `$PR_AUDIT_HOME/profiles/<owner>__<repo>/`: `profile.json`, `patterns.md`, and optional `findings.jsonl`, `learned.txt` and `readers/*.md`.
- Profiles and data may only be written to `$PR_AUDIT_HOME`, never into `<skill>`: a plugin update would overwrite them.
- Scripts run on Node >= 24; when `node` is not on PATH, use the absolute path of a version installed by nvm or similar.
- Temporary directory: when the environment variable `CLAUDE_JOB_DIR` exists use `$CLAUDE_JOB_DIR/tmp/pr-audit-<timestamp>`, otherwise use `mktemp -d`. It is called `<tmp>` below.

## Adapting to the runtime

- When sub-agents are available, dispatch the stage 2 readers in parallel, one sub-agent per reader; dispatch the verifier as a separate sub-agent.
- When sub-agents are not available, run the readers one by one in the current context, and the verifier last. The output format does not change.
- When dispatching, hand the full text of the reader file to the sub-agent as its instructions, and tell it the path of `<tmp>` and the audited repo path.

## Audit flow

Usage: `pr-audit [PR number] [--issue N]`. Run on a feature branch of the audited repo.

### Stage 0: context

1. `git fetch origin <base branch>` (the base branch is `baseBranch` in the profile; when the profile is not known yet, fetch the repo's default branch).
2. Run `node <skill>/scripts/context.mjs --repo <repo> --out <tmp> [--pr-base <target branch>]` (`--pr-base` is explained in step 3; running without it first is fine).
   - Exit code 3: the current repo has no profile; tell the user to run `/pr-audit:init` first (in Codex, the `init` skill of this plugin), and stop.
   - Exit code 2: follow the stderr hint (usually `git fetch origin <base branch>` first), then rerun.
3. When a PR number is given, read the PR body, all comments and the target branch from Gitea (read-only). If the target branch is not the base branch, run `git fetch origin <target branch>` first, then rerun step 2 with `--pr-base <target branch>`, so a stacked PR is audited for its own layer only. Save the PR body as `<tmp>/pr-body.md`.
4. Find the linked issue: look in order at the `--issue` argument, the branch name, the PR body and commit messages for `#N`. Read the issue body and all comments; if it belongs to an Epic, read the rulings in the Epic that relate to this change. Write the PR body, issue and rulings into `<tmp>/intent.md`.
5. Read `<tmp>/context.json`: when `noChanges` is true, tell the user there is nothing to audit, and stop.

### Stage 1: deterministic checks

Run `node <skill>/scripts/checks.mjs --repo <repo> --base <base> --head <head> [--pr-body <tmp>/pr-body.md] > <tmp>/checks.json`. Exit code 1 means some check failed; that is a normal result, so continue.

### Stage 2: dimension readers

For each reader in `readers` of `context.json`:
- Find the reader file first at `<skill>/readers/<reader>.md`, and if absent at `readers/<reader>.md` in the profile directory. The generic readers are `readers/test-strength.md`, `readers/text-impl.md` (text matches implementation), `readers/text-quality.md`, `readers/sibling-reuse.md`, `readers/correctness.md`, `readers/rules-compliance.md`, `readers/design-scope.md` (design and scope).
- Give the reader: the full text of the reader file, the `<tmp>` path (which holds `context.json`, `rules.md`, `intent.md`), the path of `patterns.md` in the profile directory, and the `test` config from `profile.json` (the test-strength reader needs it).
- The reader writes its results to `<tmp>/readers/<reader>.jsonl` itself (one finding per line, the last line being `{"done":true,...}`); the dispatcher tells it this path when dispatching.

When the test-strength reader does mutation testing, it may modify code only in a temporary worktree under `<tmp>`, and must run `git worktree remove --force` to clean up whether it succeeds or fails.

### Stage 3: verification

Hand `readers/verifier.md` to the verifier, together with all `<tmp>/readers/*.jsonl`, `<tmp>/checks.json` and the `<tmp>` path. When a reader returned no result file, or the last line of the file is not `{"done":true,...}`, tell the verifier to list that reader under "Not run".

After the verifier returns, and whenever the flow is interrupted at any step, run `git worktree list`: if `<tmp>/mut` is still there, run `git worktree remove --force <tmp>/mut`.

### Output

Give the verifier's report as it is: verdict, the action groups, then "Run info" at the end. Add to "Run info" the profile key, `base..head` (short sha), number of changed files, `baseNote` (if any) and the status of each stage 1 check. Also add to "Run info" a "Profile may be out of date" line for each entry of `profileDrift` in `context.json` and for each test-strength `notRun` item that starts with "test setup failed:" or "test command failed:" (the `test` commands in `profile.json` may need updating), each with its suggested change. After the report, offer to apply those changes; only after the user agrees, edit `profile.json` in the profile directory, run `lint-profiles.mjs --key <key>`, and commit when `$PR_AUDIT_HOME` is a git repo. The whole report is in the user's language. When the user asks about an entry, answer from its evidence in `<tmp>/evidence.md`.

## Related skills

- `init` (`/pr-audit:init`): generate a profile for a new repo.
- `learn` (`/pr-audit:learn [PR number]`): add real reviews to the checklist; without a number it picks recent merged PRs not learned yet.
- `plan-review` (`/pr-audit:plan-review [file]`): check a spec or plan before writing code: design soundness, rulings included, and DRY, YAGNI, KISS and the Boy Scout Rule.

## Hard constraints

- Read-only on the audited repo: do not change the author's working tree or the main checkout; mutation testing happens only in temporary worktrees under `<tmp>`, deleted after use.
- Gitea is read-only: write no comments, reviews or labels. Audit results are printed in the conversation only.
- Never modify code automatically; the author decides what to change after reading the checklist.
