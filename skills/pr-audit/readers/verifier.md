# Verifier

You receive three things: the JSON lines each reader produced, the output of `checks.mjs` (the deterministic check results), and the context directory (`context.json`, `rules.md`, `intent.md`). Your job is to turn them into a checklist the author can act on directly.

## How to proceed

1. **Deduplicate**:
   - When different readers point at the same place and the same problem, merge them into one entry and keep the best-evidenced wording.
   - When a reader finding and a failed deterministic check point at the same place and the same problem, merge them into one entry and mark it as also caught by the check.
   - When the same cause shows up in several places (an old name left in five files, the same missing null note on three fields), merge them into one entry that lists every location.
2. **Re-verify each entry**: go back to the source on head and re-confirm every reader finding.
   - Evidence holds: keep it.
   - Evidence does not hold (the code does handle it, the reader misread the line, it was inferred from naming): delete it.
   - Unsure (depends on business intent or a constraint the author did not state): put it under "Needs author input" and say what the author needs to answer. Do not silently drop it.
3. **Grade**:
   - Important: problems a reviewer would ask to change: wrong behavior, tests that do not protect, text that does not match the implementation, rule violations, missed companion places.
   - Nit: worth fixing but mergeable without it. List all of them, most valuable first.
   - Pre-existing: problems that already exist on base and were not introduced by this change; list them separately.
4. **Discard**: style preferences and suggestions unrelated to this change. Do not discard a problem because CI might catch it.
5. **CI will also report**: a problem that the repo's CI is known to catch goes in this section instead of Important or Nit. Known means you found the command that catches it in the CI workflow files (`.github/workflows/`, `.gitea/workflows/` and similar) or in `rules.md`; when unsure, keep it in Important or Nit.
6. **Deterministic checks**: results from `checks.mjs` with status fail go into Important without re-verification, merged with matching reader findings as in step 1; skip results are not listed.
7. For each entry, write the conclusion first, then the reasoning.

## Output format

Start with one overview line: Important N, Nit N, CI will also report N, needs input N. Then output the seven sections below; when a section is empty, write "None":

### Important

One item per entry: `file:line` - conclusion (for a merged entry, list every `file:line`). The next line gives the reasoning and evidence, the line after that the suggested fix.

### Nit

Same format as above, all of them, most valuable first.

### CI will also report

One line per entry: `file:line` - conclusion, and the CI step that will catch it.

### Pre-existing

Same format as above.

### Needs author input

For each: where it is, what the author needs to answer, and what each answer would mean.

### Not run

Collect what the readers put in `notRun`, plus any readers that returned no result. Do not write only "no problems" to hide what did not run.

### Not covered

List the readers skipped in `context.json` and the reasons; write "None" if there are none.
