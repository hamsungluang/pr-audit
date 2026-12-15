---
name: pr-audit
description: Pre-push, per-dimension self-review of a PR. Use when the user says "self-review", "pr-audit", 「自审」「pr-audit」「推送前帮我审一下」, or is about to submit a PR in a configured repo. It first runs deterministic checks, then dispatches dimension-specific readers (test strength including mutation testing, text matches implementation, text quality, sibling reuse, correctness, repo rules, design and scope, plus repo-specific readers), and finally verifies every finding, printing a graded checklist in the conversation only. Also used for init (generate a profile for a new repo), learn (add a real review to the checklist) and backtest (measure recall against historical PRs).
---

# pr-audit

Run a per-dimension self-review of the current repo before pushing. Results are printed in the conversation only; nothing is written to any remote and no code is changed automatically.

## Paths and data

- The directory containing this file is called `<skill>`: scripts are in `<skill>/scripts/`, the generic readers in `<skill>/readers/`.
- The user data root is `$PR_AUDIT_HOME` (`~/.config/pr-audit` when unset). Each repo's profile lives in `$PR_AUDIT_HOME/profiles/<owner>__<repo>/`: `profile.json`, `patterns.md`, and optional `findings.jsonl` and `readers/*.md`.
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
   - Exit code 3: the current repo has no profile; tell the user to run `pr-audit init` first, and stop.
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

Write the header first: profile key, `base..head` (short sha), number of changed files, `baseNote` (if any), skipped readers and reasons, and the status of each stage 1 check. Then give the verifier's six sections as they are: Important, Nit, Pre-existing, Needs author input, Not run, Not covered. Write the final report in the user's language.

## init: generate a profile for the current repo

1. Run `node <skill>/scripts/init-profile.mjs --repo <repo> --out $PR_AUDIT_HOME/profiles/<owner>__<repo>.draft` and show its stdout (the detection results) to the user.
2. Read, read-only through Gitea, the reviews of about the last 30 merged PRs of the repo, keeping only those written by people other than the author, and write each as a `findings.jsonl` draft row. Fields per row: `pr, reviewId, reviewer, round, commitId, fid, dimension, severity, summary, url, excludeFromRecall`. The dimension is one of `test-strength`, `text-impl`, `text-quality`, `sibling-reuse`, `correctness`, `rules-compliance`, `design-scope`.
3. Distill a `patterns.md` draft by dimension: one `## <dimension>` section per dimension, each entry written as `- check: ... (e.g. #PR-number F-number)`. When a dimension has no history, write one generic check item without citing a PR.
4. Give the three drafts to the user to confirm and edit. After confirmation rename the directory from `.draft` to the final name and run `node <skill>/scripts/lint-profiles.mjs --key <owner>__<repo>` until the exit code is 0. When `$PR_AUDIT_HOME` is a git repo, commit once.

## learn: add a real review to the checklist

Usage: `pr-audit learn <PR number>`.
1. Read all reviews of that PR from Gitea (read-only) and convert them into findings rows.
2. Compare them one by one with `patterns.md` in the profile directory, and show the user three groups: already covered, new problems (entries suggested for the checklist), and scriptable (suggested as deterministic checks).
3. After the user confirms, append the new rows to `findings.jsonl`, add the new entries to `patterns.md`, run `lint-profiles.mjs --key <key>`, and commit once it passes.

## backtest: measure recall against a historical PR

Usage: `pr-audit backtest <PR number>`.
1. Run `node <skill>/scripts/backtest.mjs prepare --pr <PR number> --profile-dir <profile directory> --out <tmp>/bt` to get `gold.json` and the commit at the time of the first-round review.
2. Run `git worktree add <tmp>/bt/wt <commit>` and run the complete audit flow inside that worktree. Run it without a PR number, because the PR body of that time cannot be restored. Afterwards, whether it succeeds or fails, run `git worktree remove --force <tmp>/bt/wt`.
3. Number each finding the verifier outputs `a-1`, `a-2`, ..., match each against the reviewer findings in `gold.json`, and write `<tmp>/bt/match.json` in the format `{"matches":[{"fid":"F1","auditIds":["a-2"]}],"auditTotal":N}`. Give the match table to the user to spot-check and correct.
4. Run `node <skill>/scripts/backtest.mjs score --gold <tmp>/bt/gold.json --match <tmp>/bt/match.json`, and report recall, the missed findings (by dimension) and extras.

## Hard constraints

- Read-only on the audited repo: do not change the author's working tree or the main checkout; mutation testing and backtests happen only in temporary worktrees under `<tmp>`, deleted after use.
- Gitea is read-only: write no comments, reviews or labels. Audit results are printed in the conversation only.
- Never modify code automatically; the author decides what to change after reading the checklist.
