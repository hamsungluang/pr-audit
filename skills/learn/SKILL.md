---
name: learn
description: Add one real PR review to the pr-audit profile of the current repo: sort its findings into already covered, new checklist entries and scriptable checks, then update the profile after the user confirms. Use when the user runs pr-audit learn <PR number>.
---

# pr-audit learn: add a real review to the checklist

## Paths

- This skill shares its scripts and data with the `pr-audit` skill. `<skill>` below means that skill's directory: the `pr-audit` directory next to this one (`<this directory>/../pr-audit`).
- Data root, Node version and `<tmp>` are as described in `<skill>/SKILL.md` under "Paths and data".
- Gitea is read-only: write no comments, reviews or labels.

## Steps

Usage: `/pr-audit:learn <PR number>`.
1. Read all reviews of that PR from Gitea (read-only) and convert them into findings rows.
2. Compare them one by one with `patterns.md` in the profile directory, and show the user three groups: already covered, new problems (entries suggested for the checklist), and scriptable (suggested as deterministic checks).
3. After the user confirms, append the new rows to `findings.jsonl`, add the new entries to `patterns.md`, run `lint-profiles.mjs --key <key>`, and commit once it passes.
