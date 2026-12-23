# pr-audit

English | [中文](README.zh-CN.md)

A per-dimension PR self-review plugin to run before pushing; works with both Claude Code and Codex.

- **Flow**: run deterministic checks first, then dispatch dimension readers in parallel, and finally have a verifier re-check every finding. The readers cover test strength (including mutation testing), text matches implementation, text quality, sibling reuse, correctness, repo rules, design and scope, plus repo-specific readers.
- **Profile**: one per repo, learned from that repo's past reviews, capturing the problems reviewers raise often.
- **Output**: results are printed in the conversation only.

## Installation

### Claude Code

```
/plugin marketplace add hamsungluang/pr-audit
/plugin install pr-audit@pr-audit
```

Command-line equivalent: `claude plugin marketplace add hamsungluang/pr-audit`, then `claude plugin install pr-audit@pr-audit`. To try a local checkout, pass its path instead.

### Codex

```
git clone https://github.com/hamsungluang/pr-audit.git
codex plugin marketplace add ./pr-audit
codex plugin add pr-audit@pr-audit
```

Codex's marketplace manifest is at `.agents/plugins/marketplace.json` and the plugin manifest at `.codex-plugin/plugin.json`.

## Data directory

Per-repo profiles and learned data are not kept inside the plugin, because a plugin update would overwrite them. They live in `$PR_AUDIT_HOME`, which defaults to `~/.config/pr-audit`:

```
$PR_AUDIT_HOME/profiles/<owner>__<repo>/
  profile.json     # base branch, rules files, test commands, enabled checks, repo-specific readers
  patterns.md      # checklist of problems reviewers raise often, one section per dimension
  findings.jsonl   # per-finding data from past reviews (used by learn)
  learned.txt      # PR numbers already learned, one per line, including those with no findings
  readers/*.md     # repo-specific readers (optional)
```

It is recommended to make `$PR_AUDIT_HOME` a separate private git repo for backup.

## Usage

- **First use in a new repo**: run `/pr-audit:init` in the repo. The generated profile draft is written only after you confirm it.
- **Self-review before pushing**: on a feature branch run `/pr-audit:pr-audit [PR number]`, or just say "self-review" (「自审」).
- **Add real reviews to the checklist**: `/pr-audit:learn <PR number>`, or `/pr-audit:learn` alone to pick up to 10 recent merged PRs that have reviews and have not been learned yet (you confirm the list first).
- **Check a spec or plan before coding**: `/pr-audit:plan-review [file]` reviews its design soundness (requirement coverage, failure cases, data model, fit with sibling modules, migration risk; decisions already ruled on included) and checks it against DRY, YAGNI, KISS and the Boy Scout Rule, searching the codebase for what already exists. Without a file it takes the newest spec or plan under `.superpowers/` or `docs/superpowers/`.
- **Lint profiles**: `node skills/pr-audit/scripts/lint-profiles.mjs [--key <owner>__<repo>]`.

In Codex the same four skills are listed under the plugin; call them by name (for example `pr-audit:init`).

## Development

- **Tests**: `node --test 'test/**/*.test.mjs'`; all run offline.
- **Release**: bump `version` in `package.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` and `.codex-plugin/plugin.json` together (a test guards this), then update with the plugin commands.
