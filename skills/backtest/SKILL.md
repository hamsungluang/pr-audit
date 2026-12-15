---
name: backtest
description: Measure pr-audit recall against a historical PR: rerun the self-review on the commit the reviewer first saw and match the result against the reviewer findings. Use when the user runs pr-audit backtest <PR number>.
---

# pr-audit backtest: measure recall against a historical PR

## Paths

- This skill shares its scripts and data with the `pr-audit` skill. `<skill>` below means that skill's directory: the `pr-audit` directory next to this one (`<this directory>/../pr-audit`).
- Data root, Node version and `<tmp>` are as described in `<skill>/SKILL.md` under "Paths and data".
- Gitea is read-only: write no comments, reviews or labels.

## Steps

Usage: `/pr-audit:backtest <PR number>`.
1. Run `node <skill>/scripts/backtest.mjs prepare --pr <PR number> --profile-dir <profile directory> --out <tmp>/bt` to get `gold.json` and the commit at the time of the first-round review.
2. Run `git worktree add <tmp>/bt/wt <commit>` and run the complete audit flow of `<skill>/SKILL.md` inside that worktree. Run it without a PR number, because the PR body of that time cannot be restored. Afterwards, whether it succeeds or fails, run `git worktree remove --force <tmp>/bt/wt`.
3. Number each finding the verifier outputs `a-1`, `a-2`, ..., match each against the reviewer findings in `gold.json`, and write `<tmp>/bt/match.json` in the format `{"matches":[{"fid":"F1","auditIds":["a-2"]}],"auditTotal":N}`. Give the match table to the user to spot-check and correct.
4. Run `node <skill>/scripts/backtest.mjs score --gold <tmp>/bt/gold.json --match <tmp>/bt/match.json`, and report recall, the missed findings (by dimension) and extras.
