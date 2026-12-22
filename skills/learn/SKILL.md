---
name: learn
description: Add real PR reviews to the pr-audit profile of the current repo: sort their findings into already covered, new checklist entries and scriptable checks, then update the profile after the user confirms. Use when the user runs pr-audit learn [PR number]; without a number it picks recent merged PRs that have not been learned yet.
---

# pr-audit learn: add real reviews to the checklist

## Paths

- This skill shares its scripts and data with the `pr-audit` skill. `<skill>` below means that skill's directory: the `pr-audit` directory next to this one (`<this directory>/../pr-audit`).
- Data root, Node version and `<tmp>` are as described in `<skill>/SKILL.md` under "Paths and data".
- Gitea is read-only: write no comments, reviews or labels.

## Which PRs

Usage: `/pr-audit:learn [PR number]`.

- **With a PR number**: learn that PR.
- **Without one**: pick the PRs yourself.
  1. A PR counts as learned when its number appears in `findings.jsonl` or in `learned.txt` of the profile directory (either file may be missing).
  2. List the repo's merged PRs through Gitea (read-only), newest merge first, page by page. Keep a PR when it is not learned and has at least one review written by someone other than its author. Stop at 10 PRs, or after scanning 100 merged PRs.
  3. Show the user the list (number, title, merge date, reviewers, number of reviews) and let them drop PRs before going on. When nothing is left, say so and stop.

## Steps

For each chosen PR:

1. Read all its reviews from Gitea (read-only), keep those written by someone other than the PR author, and convert them into findings rows (fields as in the `init` skill, step 2).
2. Compare the rows one by one with `patterns.md` in the profile directory.

Then show the user, for all chosen PRs together, three groups: already covered, new problems (entries suggested for the checklist), and scriptable (suggested as deterministic checks). Give each item its PR number.

After the user confirms:

1. Append the new rows to `findings.jsonl` and add the new entries to `patterns.md`.
2. Append the number of every PR processed, including those that produced no rows, to `learned.txt`, one per line.
3. Run `lint-profiles.mjs --key <key>` and fix what it reports; when `$PR_AUDIT_HOME` is a git repo, commit once it passes.
