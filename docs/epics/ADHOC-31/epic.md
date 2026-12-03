<!-- source=local; docs/epics/ADHOC-31/ is the source of truth; edit here, then run validate-epics.py -->
# ADHOC-31 — Slice evidence on the scope page

## Request
Juan's five wishes, as `options.md` records them (his words, shortened), 2026-12-03: "See the step by step: the slices, what is running, what is done" · "See graphically what is changing: a DB diagram on db slices, code changes as a picture, the frontend structure" · "See the designs and the frontend that got built" · "A test report on each slice, visual testing on fe slices, and at the end of an epic the manual testing, e2e and Playwright results" · "Answer design questions on the page itself".

Design: `agent-config-research/2026-12-03-slice-evidence/design.md`, approved 2026-12-03 (rounds 3 to 5; Round 5 is the build handoff). Epic approved by Juan on 2026-12-03 with the defaults to its four questions (Round 6 in the design).

## Description
Each slice thread runs a new collector that reads the slice file, git and the Definition of Done reports and writes that slice's progress file. The scope page opens on Build progress (header, timeline, one card per slice with its evidence by layer, close-out), and a roadmap page spans the epics the orchestrator lists. Flows-only pages and version 1 progress files render as today.

## Capability groups
| Group | Tracker | Stories |
| --- | --- | --- |
| collect | — | S1, S2, S3, S8, S9 |
| evidence | — | S4, S5, S6, S7 |
| build | — | S10, S11, S12, S13, S16 |
| progress | — | S14, S15, S17, S18, S19 |
| roadmap | — | S20, S21 |
| workflow | — | S22, S23, S24, S25, S26 |

## User Stories
### collect
- **S1** As a slice thread, I want the collector to copy the slice file's stories, expected behaviour and tests so that the card costs no model tokens.
- **S2** As Juan, I want each slice's phases dated from its commit subjects so that the timeline shows when tests, approval and code landed.
- **S3** As Juan, I want lines changed grouped by Placement row so that I see where the code went.
- **S8** As a slice thread, I want a clear stop when the slice file is missing so that no empty card is written.
- **S9** As the next slice thread, I want merged slices marked done so that the plan shows the truth.
### evidence
- **S4** As Juan, I want a db slice's tables read from its Django migrations so that the card draws them.
- **S5** As Juan, I want a be slice's new routes listed so that I see its endpoints.
- **S6** As Juan, I want the slice's JUnit report counted so that the card shows its test result.
- **S7** As Juan, I want captures named by flow step so that each lands beside its approved screen.
### build
- **S10** As Juan, I want the page to open on Build progress once a plan exists so that progress comes first.
- **S11** As Juan, I want version 1 progress files to render as today's checklist so that older epics keep working.
- **S12** As a slice thread, I want a wrong version 2 field to stop the build with its file and field so that I fix it at once.
- **S13** As Juan, I want the build to fail over 12 MB so that the page stays openable on the phone.
- **S16** As Juan, I want the close-out to appear when qa-results.md exists so that the epic's manual walk is on the page.
### progress
- **S14** As Juan, I want the timeline built from commit phases when runs.json is absent so that it is never empty after a slice starts.
- **S15** As Juan, I want a db card to draw its tables so that schema changes are visible at a glance.
- **S17** As Juan, I want a flow step with a capture to show the approved screen beside the built one so that I compare them without a toggle.
- **S18** As Juan, I want Copy answers to build the next Round block so that I answer in one paste.
- **S19** As Juan, I want a guide's steps as a numbered checklist so that work outside a repository is tracked too.
### roadmap
- **S20** As Juan, I want one roadmap page with a column per listed epic so that I see which waits on me.
- **S21** As Juan, I want a listed epic with no plan shown as flows only so that the roadmap never breaks on it.
### workflow
- **S22** As a slice thread, I want `verify_changed.py --json` so that the collector reads the Deslop result.
- **S23** As Juan, I want tests-first to commit its approval with a fixed subject so that the approval is dated.
- **S24** As Juan, I want `/pr` to record the MR on the card so that every card links to its MR.
- **S25** As Juan, I want each `/slice` start to refresh merged slices so that done needs no extra step.
- **S26** As Juan, I want each code-review round appended to the slice's review.json so that the card shows review rounds.

## Acceptance Criteria
- **S1** `progress/1.json` has `stories: "S1"`, `includes` equal to the Expected behaviour text and `done_when: [{test: "test_S1_case", ts: ["TS1"]}]`.
- **S2** `phases` kinds are `["tests", "approved", "built"]` in commit order.
- **S3** `lines.rows` has row `Model` with `apps/demo/models/fund.py` and its add count; a file outside Placement and the map goes under `Other`.
- **S4** `db.tables` has `Fund` with state `new` and column `status`; `db.migrations` lists `0002_fund`.
- **S5** `endpoints` is `[{method: "GET", path: "funds/", file: "apps/demo/urls.py"}]`.
- **S6** `tests.slice` is `{passed: 5, failed: 1, skipped: 0}`.
- **S7** `fe.shots` has `{file: "accept-2-1280.jpg", step: 2, width: 1280}`; a 400 KB shot prints a warning and still lands.
- **S8** Exit code 1, the message names `docs/epics/DEMO/slices/9.md`, and no progress file is written.
- **S9** `progress/1.json` status becomes `done`; `progress/2.json` stays `review`.
- **S10** The first tab is `Build progress`; a page without a plan keeps `User stories` first.
- **S11** The Post-commit-editing-shaped fixture builds with no error and no warning, and its card shows status, MR, review list and `dod`.
- **S12** The build exits 1 with `progress/1.json: phases[0].kind "deploy"`.
- **S13** The build exits 1, names the size, and lists the five largest images.
- **S14** The slice 1 row shows tests, approved and built segments at their commit times.
- **S15** The card shows table `Fund` with a dashed outline and column `status` marked new.
- **S16** The close-out shows `15 pass, 1 not walked` from the fixture's table.
- **S17** Step 2 of flow `accept` shows the approved screen and `accept-2-1280.jpg` side by side at 1440 px and stacked at 390 px.
- **S18** The copied text starts with `## Round 6 decisions (Juan, ` when the page's round is 5.
- **S19** Steps `g1` and `g2` render as `1.` and `2.`, with g1 `done` from `progress/g1.json`.
- **S20** `roadmap.html` has two columns, `EXCH-459` and `ADHOC-31`, each linking to its `scope/index.html`.
- **S21** The column for a plan-less folder reads `flows only`.
- **S22** The JSON has `passed`, `files` and `findings`, and `passed` is false when there is a finding.
- **S23** tests-first names the commit `docs(<ID>): approve slice <n> tests`.
- **S24** After the MR opens, `/pr` runs `collect.mjs --mr <n>` and `build.mjs`.
- **S25** `/slice` step 1 runs `collect.mjs --refresh-merged` before it picks the slice.
- **S26** code-review appends `{round, by, axis, blockers, fixed, note}` to `_build/evidence/<n>/review.json`.

## Test Scenarios
- **TS1** Given a temporary repo with `docs/epics/DEMO/slices/1.md` whose Tests line is `test_S1_case` → TS1, When `collect.mjs <folder> DEMO 1` runs, Then `progress/1.json` has `done_when: [{test: "test_S1_case", ts: ["TS1"]}]`.
- **TS2** Given commits `test(demo): add slice 1 tests for DEMO`, `docs(DEMO): approve slice 1 tests`, `feat(demo): fund list (DEMO slice 1)`, When the collector runs, Then `phases` kinds are `["tests", "approved", "built"]`.
- **TS3** Given Placement row `apps/demo/models/fund.py` → `Model` and a diff adding 12 lines there, When the collector runs, Then `lines.rows` has `{row: "Model", add: 12}`.
- **TS4** Given a migration `0002_fund.py` with `CreateModel("Fund")` and field `status`, When the collector runs, Then `db.tables[0]` is `Fund`, state `new`, with column `status`.
- **TS5** Given `apps/demo/urls.py` gains `path("funds/", fund_list)`, When the collector runs, Then `endpoints` is `[{method: "GET", path: "funds/", file: "apps/demo/urls.py"}]`.
- **TS6** Given `_build/evidence/1/reports/slice.xml` with 6 tests and 1 failure, When the collector runs, Then `tests.slice` is `{passed: 5, failed: 1, skipped: 0}`.
- **TS7** Given `_build/evidence/1/accept-2-1280.jpg` of 400 KB, When the collector runs, Then `fe.shots` holds it with step 2 and stderr warns `over 300 KB`.
- **TS8** Given no `slices/9.md`, When `collect.mjs <folder> DEMO 9` runs, Then it exits 1 naming `docs/epics/DEMO/slices/9.md` and writes no file.
- **TS9** Given `progress/1.json` whose head is merged into the default branch and `progress/2.json` whose head is not, When `collect.mjs --refresh-merged` runs, Then only slice 1 is `done`.
- **TS10** Given a content.mjs with a plan, When `build.mjs` runs, Then the first tab is `Build progress`.
- **TS11** Given a version 1 progress file with `dod: "suite green"`, When `build.mjs` runs, Then it prints no warning and the card shows `suite green`.
- **TS12** Given `progress/1.json` with `phases: [{kind: "deploy"}]`, When `build.mjs` runs, Then it exits 1 with `progress/1.json: phases[0].kind "deploy"`.
- **TS13** Given shots that make the page 13 MB, When `build.mjs` runs, Then it exits 1 and lists five image paths.
- **TS14** Given no `runs.json` and slice 1 phases at 10:00, 12:00 and 15:00, When the page renders, Then slice 1's row has three segments starting at those times.
- **TS15** Given `progress/1.json` with table `Fund` state `new`, When the page renders, Then the db card shows a dashed `Fund` box with `status` marked new.
- **TS16** Given `qa-results.md` with 15 `pass` rows and 1 `not walked`, When the page renders, Then the close-out reads `15 pass, 1 not walked`.
- **TS17** Given a shot for flow `accept` step 2, When User stories opens at 390 px, Then the approved screen and the shot stack with no horizontal overflow.
- **TS18** Given `meta.round: 5` and one answered question, When Copy answers is pressed, Then the clipboard starts with `## Round 6 decisions (Juan, `.
- **TS19** Given a `guide` export with steps `g1`, `g2` and `progress/g1.json` status `done`, When `build.mjs` runs, Then Build progress lists `1.` done and `2.` todo.
- **TS20** Given `roadmap.json` listing `EXCH-459` and `ADHOC-31` design folders, When `roadmap.mjs` runs, Then `roadmap.html` has two columns linking to each `scope/index.html`.
- **TS21** Given a listed folder whose content.mjs has no plan, When `roadmap.mjs` runs, Then its column reads `flows only`.
- **TS22** Given a diff adding a `try:` not listed in the slice, When `verify_changed.py --json out.json` runs, Then `out.json` has `passed: false` and one finding.
- **TS23** Given the rendered template, When smoke greps `tests-first/SKILL.md`, Then it holds `docs(<ID>): approve slice <n> tests`.
- **TS24** Given the rendered template, When smoke greps `commands/pr.md`, Then it holds `collect.mjs` with `--mr`.
- **TS25** Given the rendered template, When smoke greps `slice/SKILL.md`, Then step 1 holds `collect.mjs` with `--refresh-merged`.
- **TS26** Given the rendered template, When smoke greps `code-review/SKILL.md`, Then it holds `review.json`.

## Technical tasks
| # | Layer | Name | Stories | Hours |
| --- | --- | --- | --- | --- |
| 1 | script | collect.mjs core: slice file, commits and phases, lines by row, merge, missing-file stop, refresh-merged | S1, S2, S3, S8, S9 | 6 |
| 2 | script | collect.mjs layer evidence: db from migrations, endpoints, test reports, shots | S4, S5, S6, S7 | 6 |
| 3 | script | build.mjs: version 2 validation, 12 MB budget, Build progress tab first, close-out sources | S10, S11, S12, S13, S16 | 4 |
| 4 | page | page.js: timeline, cards by layer, Built beside each step, answer box, guide checklist | S14, S15, S17, S18, S19 | 11 |
| 5 | script | roadmap.mjs across the listed epics | S20, S21 | 4 |
| 6 | docs | Skills, /pr and verify_changed.py --json call the collector; plugin and codex copies | S22, S23, S24, S25, S26 | 3 |

Review per slice: `code-review`, then `adversarial-code-review`; slices 3, 4 and 5 (they change a page) also `adversarial-ux`.

## Estimate
34 h (the design's 36 h less the 2 h EXCH-459 backfill, which Round 5 moves to the 351 Exchange follow-up)
