---
name: init
description: Generate a pr-audit profile for the current repo: detect its base branch, rules files and test commands, then draft findings and a checklist from its past reviews for the user to confirm. Use when the user runs pr-audit init, or pr-audit reports the repo has no profile.
---

# pr-audit init: generate a profile for the current repo

## Paths

- This skill shares its scripts and data with the `pr-audit` skill. `<skill>` below means that skill's directory: the `pr-audit` directory next to this one (`<this directory>/../pr-audit`).
- Data root, Node version and `<tmp>` are as described in `<skill>/SKILL.md` under "Paths and data".
- Gitea is read-only: write no comments, reviews or labels.

## Steps

1. Run `node <skill>/scripts/init-profile.mjs --repo <repo> --out $PR_AUDIT_HOME/profiles/<owner>__<repo>.draft` and show its stdout (the detection results) to the user.
2. Read, read-only through Gitea, the reviews of about the last 30 merged PRs of the repo, keeping only those written by people other than the author, and write each as a `findings.jsonl` draft row. Fields per row: `pr, reviewId, reviewer, fid, dimension, severity, summary, url`. The dimension is one of `test-strength`, `text-impl`, `text-quality`, `sibling-reuse`, `correctness`, `rules-compliance`, `design-scope`.
3. Distill a `patterns.md` draft by dimension: one `## <dimension>` section per dimension, each entry written as `- check: ... (e.g. #PR-number F-number)`. When a dimension has no history, write one generic check item without citing a PR.
4. Give the three drafts to the user to confirm and edit. After confirmation rename the directory from `.draft` to the final name and run `node <skill>/scripts/lint-profiles.mjs --key <owner>__<repo>` until the exit code is 0. Write every PR number read in step 2, including those that produced no rows, to `learned.txt` in the profile directory, one per line, so `learn` does not pick them again. When `$PR_AUDIT_HOME` is a git repo, commit once.
