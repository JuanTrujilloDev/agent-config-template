---
name: scope-page
description: "Deliver a scope, plan or design as a markdown companion plus a self-contained story-walkthrough page: user flows step by step on real screens, then (once the design is approved) the slices per flow and a Plan checklist the slice threads tick. Builds offline HTML with build.mjs, checks it in a browser with verify.mjs."
argument-hint: "<design folder>"
---

# scope-page

Every scoping, plan or design task delivers two things before any epic or code exists, both in a design folder outside the repository (never commit the built page or its captures):

1. **The markdown scope**: the technical companion (code read, decisions, estimates).
2. **The page** `scope/index.html`: one self-contained file that works offline, built from `_build/content.mjs`.

```
<design folder>/
  <feature>-scope.md       the markdown (Round N decisions on top)
  design.md                the approved design (architect)
  _build/content.mjs       stories, screens, build, plan, questions (data only)
  _build/captures/*.png    real captures with invented sample data
  _build/progress/<n>.json one per slice, written by collect.mjs in that slice's thread
  _build/progress/runs.json  optional, thread times from whoever runs the slice threads
  _build/evidence/<n>/     reports/, shots, notes.json, review.json for slice n
  qa-results.md            optional, the epic's manual walk (the close-out reads it)
  _build/round<N>/         earlier rounds, copied before each rebuild
  scope/                   the built page, plan-checklist.md, report.md, verification
```

## The order

1. **Flows.** The scope holds the user flows only: each story is a step-by-step walk, one screen per step, the last step showing the outcome. No slices yet.
2. The user approves the scope. Then `architect` designs it and the user approves the design.
3. **Plan.** Only now add `plan` to `content.mjs`: the design's slices, each naming the flow steps it builds. The page then shows "Built by" chips on each step, a flow → slices diagram per story and a Plan checklist with every slice `todo`. Then `/epic`.
4. **Progress.** Each slice's thread runs `collect.mjs` at its checkpoints (`tests-first`, `implement`, `/pr`) and rebuilds the page. One writer per file: only that slice's thread collects into it, and `/slice`'s `--refresh-merged` only sets `done` on a slice that has merged, whose thread is over; so parallel slice threads never collide; the user only reads Build progress, the page's first tab once a plan exists.

Work outside a code repository (`Delivery: guide` in `design.md`) has no slices: after approval, `content.mjs` gets `guide: { steps: [{ id, title, where }] }` instead of `plan`, the step's thread writes `_build/progress/<step id>.json` (`status`, `updated`, optional `check`), and Build progress shows the steps as a numbered checklist. `collect.mjs` does not run there.

## Screens

Every screen is a real capture or is marked: **Today** (a real capture, unchanged), **Approved design** (a capture of a design already approved) or **Proposed** (a capture with HTML overlays on the design tokens; every new element has a dashed outline). A drawn `kind: 'html'` screen says "drawn" in its title and legend. Capture from a local run or staging with invented sample data; never show real client data.

## content.mjs

Start from [example/content.mjs](example/content.mjs). Exports:

| Export | What |
| --- | --- |
| `meta` | `title`, `product`, `heading`, `intro`, `byline`, `codeRead`, `scopeMarkdown`; optional `tokens`: a CSS file of design tokens relative to `content.mjs` (default: this skill's `tokens.css`, same variable names) |
| `images` | captures: `path` relative to `content.mjs`, pixel `w`/`h`, `origin` |
| `screens` | `img`, `crop` `[x, y, w, h]`, `status` (`today`, `approved`, `proposed`), `title`, `overlays`; or `kind: 'html'` with `html` and `legend` |
| `stories` | `id`, `theme`, `actor`, `title`, `goal`, `steps` (`screen`, `action`, `text`), `outcome`, `related`, `questions` |
| `build` | optional `intro`, `diagrams`, `codemap`, `efforts`, `slices`, `order`, `followups` |
| `plan` | after design approval only: `slices: [{ id, layer, name, flows: { <story id>: [step numbers] }, hours }]`; `id` is the slice number `/epic` gives it (`slices/<n>.md`) |
| `decisions`, `assumptions`, `questions` | the Questions tab; every open question has `who`, `why` and a default `def` |
| `css` | optional classes for this scope only, on the design tokens |

A progress file, `_build/progress/<n>.json`, version 2. `collect.mjs` writes every field except the `notes.json` ones; a version 1 file (status, MR, `review`, `dod`) still builds and renders as a checklist.

| Field | From |
| --- | --- |
| `slice`, `layer`, `status`, `branch`, `base`, `head`, `updated` | the slice file's `- Branch:` line and git; `status` from `--status` (`todo`, `tests approved`, `in progress`, `review`, `done`) |
| `mr`, `mr_url` | `--mr <n>` and the `origin` remote |
| `stories`, `includes`, `done_when` | `Stories covered`, `## Expected behaviour`, `## Tests` |
| `commits`, `phases` | `git log <base>..<branch>`; phase kinds `tests` (`add slice <n> tests`), `approved` (`docs(<ID>): approve slice <n> tests`), `built` (`feat… (<ID> slice <n>)`), then `fix` |
| `lines` | `git diff --numstat` grouped by the Placement table's Map row, then the architecture map's globs, else `Other` |
| `db`, `endpoints` | Django migrations the diff adds; added `path(`, `@action(url_path=…)`, `router.<verb>(` and `app.<verb>(` lines in code files |
| `tests` | `_build/evidence/<n>/reports/`: JUnit XML, Vitest or Jest JSON, Playwright JSON, `verify.json`, one entry per file name |
| `fe.shots` | `_build/evidence/<n>/<flow>-<step>-<width>[-<caption>].jpg`; `<flow>` is a story id and `<step>` one of its steps |
| `review`, `access`, `fe.visual`, `tests.suite_note` | copied from `_build/evidence/<n>/notes.json` (`review`, `access`, `visual`, `suite_note`), written by the model |
| `reviews` | copied from `_build/evidence/<n>/review.json` (`code-review` appends a round per axis) |

`_build/progress/runs.json` (`[{ slice, thread, start, end, kind }]`, written by whoever runs the slice threads) draws the timeline when present; otherwise the timeline uses the commit phases. The close-out appears when `qa-results.md` sits in the design folder: its first table with a Result column is counted.

## Build and verify

```bash
node .claude/skills/scope-page/collect.mjs "<design folder>" <ID> <n> [--status <s>] [--mr <n>]   # merges git and evidence into progress/<n>.json
node .claude/skills/scope-page/collect.mjs "<design folder>" --refresh-merged                    # merged slices become done
node .claude/skills/scope-page/build.mjs "<design folder>/_build/content.mjs"   # writes <design folder>/scope/
node .claude/skills/scope-page/verify.mjs "<design folder>/scope"               # needs Playwright
node --test .claude/skills/scope-page/*.test.mjs                              # the scripts' own tests
node .claude/skills/scope-page/roadmap.mjs "<roadmap.json>"                    # roadmap.html beside it
```

`collect.mjs` runs from the repository root and stops, writing nothing, when the slice file, its `- Branch:` line, the branch or the Placement table is missing; it warns on a shot over 300 KB or a report it cannot parse. `roadmap.json` is `{ title, epics: [{ id, title, plane, design }] }`, written by whoever decides which epics are running; each column shows slices done, the estimate, a chip per slice, the latest fe shot and a link to that epic's `scope/index.html`, and a folder with no plan reads "flows only".

`build.mjs` stops with a message naming the broken entry: a missing screen, image, crop, status, related story, question or diagram; a plan slice naming a missing flow or step; a progress file for an unknown slice or status, or a version 2 field of the wrong type, phase kind or flow step (named as `progress/<n>.json: <field>`). It embeds the shots and fails when `index.html` would pass 12 MB, listing the five largest images. It writes `index.html`, `source-mapping.json` and, with a plan, `plan-checklist.md`. `verify.mjs` walks every story and step at 1440 px and 390 px (images decode, captions, outcomes, the checklist lists every slice, no console errors, no horizontal overflow) and saves a screenshot per tab and width. Look at the screenshots too. Then write `scope/report.md` by hand: what the page holds, where each screen came from, the verification result and its gaps, how to rebuild.

## Review rounds

Put the reviewer's answers in a dated `## Round N decisions (<who>, <date>)` block at the top of the markdown; it overrides older text below it. Copy the previous page, `content.mjs` and markdown to `_build/round<N>/`, then rebuild and verify again. Never record an approval the reviewer did not give.
