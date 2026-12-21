---
name: plan-review
description: Review a design spec or an implementation plan against DRY, YAGNI, KISS and the Boy Scout Rule before any code is written, checking the codebase for what already exists. Use when the user runs pr-audit plan-review [file], or asks to check a spec or plan for over-design, duplication or scope creep.
---

# pr-audit plan-review: check a spec or plan against four principles

Catch over-design and duplication while they are still a paragraph, before they become code. Results are printed in the conversation only; the document and the repo are not changed.

## Input

Usage: `/pr-audit:plan-review [file]`.

- With a file, review that file.
- Without one, take the most recently modified Markdown file under `.superpowers/specs/`, `.superpowers/plans/`, `docs/superpowers/specs/` or `docs/superpowers/plans/` of the current repo, and say which file you picked.
- Decide whether it is a **spec** (intent, goals, non-goals, approaches, decisions) or a **plan** (tasks with files, signatures, tests and commands). When a plan names its spec, read the spec too: it is the authority the plan argues from.
- Read the repo's rules: the `rulesFiles` of its pr-audit profile when one exists (see `../pr-audit/SKILL.md`, "Paths and data"), otherwise `AGENTS.md` and `CLAUDE.md` at the repo root and the documents they link that bear on the change.
- When the profile has a `patterns.md`, read its `## design-scope` and `## sibling-reuse` sections: problems reviewers raise often in this repo.

Do the review yourself in the current context; do not dispatch sub-agents.

## How to check

### YAGNI: nothing that is not needed now

- Spec: every goal traces back to a need the document or its linked issue states. Features, switches, config options, extension points or generality added "for later" are findings. Requirements that are missing from the non-goals but obviously out of scope should be named there.
- Plan: every task, field, parameter and export serves a goal of the spec. Work the spec does not ask for is a finding.

### KISS: the simplest approach that works

- Spec: among the approaches it lists, is the chosen one the simplest that meets the goals? Name the simpler option when one exists (reuse an existing table instead of a new one, add a field instead of a module, a function instead of a service), and say what it would give up.
- Plan: data structures, layers and interfaces that are more complex than the spec requires; new abstractions with a single caller; state that can be derived from other state.

### DRY: no second copy

- Mostly a plan check; for a spec, only where it names concrete components.
- For every new function, type, constant, table, endpoint, job or component the plan creates, search the repo by name and purpose (shared directories such as common, shared, utils and lib first, then two sibling modules). An existing equivalent is a finding: give its path and how the plan's version differs.
- Tasks in the plan that build nearly the same thing twice are a finding.

### Boy Scout Rule: leave touched code a little better, within bounds

- Spec: does it state how far incidental cleanup may go (only the files the change touches, no interface changes, no unrelated refactors)? When it does not, suggest one sentence that sets the boundary.
- Plan: every cleanup it includes stays inside that boundary; a cleanup that grows into a refactor of its own belongs in a separate change and is a finding.
- Plan: read the files the plan modifies. Small, cheap cleanups in or right next to the code being changed (a dead branch, a stale comment, a duplicated literal the change already touches) are suggestions, not findings; list at most a few, each with the cost of doing it.
- When Boy Scout and YAGNI pull against each other, the boundary in the spec decides; without one, prefer the smaller change.

## Do not report

- Wording, formatting or structure of the document itself.
- Problems the rules or the spec already rule on, unless the plan departs from that ruling.
- Implementation details the plan rightly leaves to the implementer.
- Guesses: a "this already exists" claim needs the path you found; a "nothing needs this" claim needs the search you ran.

## Output

Start with one line: the file reviewed, whether it is a spec or a plan, and the counts per section. Then these sections, in the user's language; write "None" for an empty one:

1. **Should change**: findings that would make the change bigger, more complex or duplicated if left. For each: where in the document (section or task), the principle, the conclusion, the evidence (path, search result or quoted line), and the suggested change.
2. **Worth considering**: smaller findings, same format.
3. **Boy Scout suggestions**: cheap cleanups next to the change, each with its location and cost.
4. **Needs author input**: points that depend on intent the document does not state; say what the author needs to answer.
