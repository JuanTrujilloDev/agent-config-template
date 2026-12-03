---
name: implement
description: "Implement the current slice to green against its approved tests, in this thread: load the layer's style skill, never edit approved tests, paste the Definition of Done outputs, then run code-review and commit."
argument-hint: "[<ID> <n>]"
disable-model-invocation: true
---

# implement

> **On Codex (no subagents):** run every step in this thread, in sequence.
> `code-review` runs its Standards axis, then its Spec axis, and reports them
> separately; `security-reviewer` becomes a read-only pass you announce in one
> line. Same files under `docs/epics/<ID>/`, same user gates (epic draft, slice
> brief, approved tests), same Definition of Done.


Input: the slice file `docs/epics/<ID>/slices/<n>.md` (the current branch's slice when no argument is given) with a non-empty `## Approved tests` section. No approved tests yet: run `tests-first` first.

1. **Load context.** Read the slice file, its stories and TS lines in `epic.md`, and every approved test file. Load the style skill for the layer: `backend-style` for `db` and `be`, `frontend-style` for `fe`. The language skill for each file you touch (`lang-python`, `lang-javascript`, `lang-typescript`, `lang-css`) loads by path; read it if your host does not load it.
2. **Check the branch** against the slice's `- Branch:` line.
   **UI code:** before writing it, read `docs/design-system/MASTER.md` (and `docs/design-system/pages/<page>.md` when the page has one; it wins where it deviates) and its value source `docs/design-system/tokens.json`. Cite tokens, never raw values: no hardcoded color, spacing, radius or font size. If MASTER.md is missing, stop and ask for `/design`.
3. **Read before you write.** For each file you will change, read it end to end and check its callers (`code-query` skill: graph first, grep second).
4. **Implement to green.** Minimum code for the approved tests and the slice's Expected behaviour; follow the slice's pattern decision (`patterns` skill). Run the single test file often, typecheck when the project has one.
5. **Deslop pass.** Once green, re-read your own diff against the Deslop section of the principles and remove: comments, any try the slice does not list under `## Last-resort error handling`, nested ifs (use guard clauses), any block inside a block (extract it to a named function, after checking with `code-query` that no existing helper already does it), re-checks of what the caller or the type already rules out, wrappers that only delegate. A guard that only hides a crash is not a fix: find why the value is wrong. Every file must match its `## Placement` row. Behaviour stays the same: rerun the slice's tests, then `python3 tools/verify_changed.py --base <the slice's base branch>` until it passes.
6. **Never edit an approved test.** If one looks wrong or cannot pass without changing it, stop and ask; do not work around it (no skips, no xfail, no weakened fixture). The hook blocks the edit anyway.
7. **Definition of Done** (`.claude/rules/principles.md`), in order, pasting each command and its output: format, lint, the changed-lines verifier, the slice's test files, then the full suite with coverage. When the epic's Request cites a design, write the reports into `<design folder>/_build/evidence/<n>/reports/`: `slice.xml` and `suite.xml` (pytest `--junitxml=<file>`) or `slice.json` and `suite.json` (Vitest `--reporter=json --outputFile=<file>`, Jest `--json --outputFile=<file>`), and `verify.json` (`tools/verify_changed.py --json <file>`). On fe slices, save the browser walk's JPEG shots at 1280 and 390 px wide as `_build/evidence/<n>/<flow>-<step>-<width>.jpg` (about 60 KB at quality 72; the collector warns over 300 KB).
8. **Review.** Run `code-review` against the slice's base branch, fix its blockers in one round, rerun the suite.
9. **Commit** on the slice branch (`feat(<scope>): <slice name> (<ID> slice <n>)`) and set `- Status: done` in the slice file (or on the sub-issue, then `/epic render <ID>`). Push and `/pr` stay gated: ask first.
10. **Progress.** When the epic's Request cites a design (`Design: <design folder>/design.md`), the collector writes `<design folder>/_build/progress/<n>.json`. First write `_build/evidence/<n>/notes.json`: `review` (the files to review from the Placement rows, approved tests last, each `{file, lines?, why}`), `visual` (fe: one line on built against approved), `suite_note` (only when the suite has failures) and, when the stories name roles, `access`. Then run `node .claude/skills/scope-page/collect.mjs <design folder> <ID> <n> --status review` and rebuild with `scope-page`'s `build.mjs`. `/pr` adds the MR, and the next `/slice` marks the slice `done` once it merges.
