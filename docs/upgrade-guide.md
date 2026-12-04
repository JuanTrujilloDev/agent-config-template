# Upgrade guide

How to pull updates from the template into a project that's already configured.

## Upgrading from v0.13.2 to v0.14.0

No breaking change; re-run `update-config`, or the one-command install with `--ref v0.14.0`.

- **What changed.** The scope-page skill gains `collect.mjs` and `roadmap.mjs`; the scope page opens on Build progress when the design has a plan or a guide. Progress files move to version 2; version 1 files and flows-only pages render as before. `tests-first`, `implement`, `code-review`, `slice` and `/pr` call the collector, and `tools/verify_changed.py` takes `--json <file>`.
- **Who needs to act.** Projects that build scope pages. `collect.mjs` needs Node 20.17 or later. `--refresh-merged` counts a slice done when its head is on the default branch or on the branch the epic stacks on.
- **Command.** `update-config`.

## Upgrading from v0.13.1 to v0.13.2

No breaking change; re-run `update-config`, or the one-command install with `--ref v0.13.2`.

- **What changed.** The changed-lines verifier allows block depth 1 instead of 2, the principles and `implement` ask for a named function instead of a nested block, and `code-review` blocks a new helper that repeats an existing one. The scope page decodes each capture once.
- **Who needs to act.** Every project that runs `tools/verify_changed.py`. Only added lines are checked, so existing code keeps passing; the first change to a nested block will ask for an extraction.
- **Command.** `update-config`.

## Upgrading from v0.13.0 to v0.13.1

No breaking change; re-run `update-config`, or the one-command install with `--ref v0.13.1`.

- **What changed.** The `orchestrator-init` skeleton follows the v0.13 flow (flows, design, plan, `/epic`, slices; the epic thread, the owner gate, scope pages, the Slice gates, Epic orders and High-level orders, optional `design_folder` and `stage` in state files). `architect` asks you to pick one model per provider before it briefs them.
- **Who needs to act.** Only users of `orchestrator-init` or `architect`. `update-config` refreshes the project's `architect`; `orchestrator-init` ships with the plugin, so update the plugin on your host (Claude Code: `claude plugin update agent-config-template@juantrujillodev`). `orchestrator-init` never overwrites: an orchestrator folder made before v0.13.1 keeps its old `AGENTS.md`, standing orders and schedules; render a fresh skeleton elsewhere and copy the v0.13 sections over by hand.
- **Command.** `update-config`.

## Upgrading from v0.12.1 to v0.13.0

No breaking change to existing epics or slices; re-run `update-config`, or the one-command install with `--ref v0.13.0`. New and changed files arrive as `STALE-MANAGED` (overwrite) or new; then:

- **Architecture map.** `.claude/rules/architecture-map.md` is new and yours (`CUSTOMIZED` once edited, never overwritten). It ships with one starter row; draft the rest with `/setup-template` step 9 (it measures the code and proposes rows), or by hand.
- **Changed-lines verifier.** `tools/verify_changed.py` is new and registered as a Claude Code `Stop` hook (merged into `.claude/settings.json`). It checks only added lines; ruff and ESLint add their rules when installed. A project with its own changed-lines hook keeps one of the two: point yours at `tools/verify_changed.py`, or drop the new `Stop` entry.
- **Principles.** A Deslop section and Definition of Done step 3 (the verifier). `principles.md` grows to ≤90 lines; reconcile a `CUSTOMIZED` copy by hand.
- **Slices.** New slices carry `## Placement` and `## Last-resort error handling`; old slices without them still validate. `code-review` checks Placement only when the slice has it.
- **New skills.** `architect`, `scope-page`, `lang-python`, `lang-javascript`, `lang-typescript`, `lang-css`. `scope-page`'s `verify.mjs` needs Playwright where you run it.

## Upgrading from v0.12.0 to v0.12.1

No breaking change; re-run `update-config`, or the one-command install with `--ref v0.12.1`.

- `bootstrap.sh --orchestrator <dir> --tracker <name> --approver <name>` (opt-in): after the apply, scaffolds an orchestrator folder with the `orchestrator-init` skill's `render.py`. Needs `uv` on `PATH`, checked before the clone only with this option.
- `bootstrap.sh` drops `setup.sh`'s "Regenerate the STALE-MANAGED files" hint from its preview (it named the temp clone); direct `setup.sh` runs keep it.

## Upgrading from v0.11.1 to v0.12.0

No breaking change; re-run `update-config`, or the one-command install with `--ref v0.12.0`.

- `bootstrap.sh`: one command installs the template into any git repo, `curl -fsSL <raw URL at a tag> | sh -s -- --host claude|cursor|codex`. It clones the pinned tag, previews, asks `Apply? (y/N)`, then runs `setup.sh --merge` and refreshes the `STALE-MANAGED` files. See [Install](install/README.md).
- `setup.sh --abort` now prints the plan and writes nothing on a fresh target too (it used to render everything).
- `setup.sh --merge --legacy` brings a repo rendered before `agent-config.lock.json` under the lock: unrecorded files under `.claude/`, `.cursor/` and `.agents/` that the template renders or once shipped get their current hash as a `legacy` baseline, so the next preview shows `STALE-MANAGED` or `OBSOLETE` instead of `LEGACY`, and `--prune` can remove retired files.
- `migrate.py` reports a scenario under a heading it cannot map to a mini-feature as an `ERROR` row instead of dropping it.
- `orchestrator-init`: `bin/state.py` accepts the `tests` run kind, validates `tracker.state` (case-insensitive, common Jira/Linear/GitHub columns) and reads `plane.<x>` as `tracker.<x>`. The skeleton gains `plans/launch-standing-orders.md` and the fresh-thread, owner-round and epic → story → slice rules.
- `/slice <ID> <n> cold-review` (opt-in): two fresh reviewers, Comprehension and Readiness, read the epic, the slice draft and the repo before you approve the slice. The draft stays outside `slices/` until your yes.

## Upgrading from v0.11.0 to v0.11.1

Patch release; no new steps beyond re-running `update-config` (or `setup.sh --merge`). Fixes from the v0.11.0 review:

- `validate-epics.py` checks only `slices/<n>.md` (security and mutation reports beside them no longer fail it), warns on an epic with no stories, and exits 2 on a mistyped path.
- `setup.sh --merge --prune` drops `settings.json` hook entries that run a file it pruned (v0.10's `coding-reminder.sh`). `update-config` lists that cleanup and a `CLAUDE.md` reconcile step.
- `code-review` fails when a line under the slice's `## Approved tests` or its `- Branch:` line is removed or changed; `tests-first` locks every file in the tests commit, fixtures included.
- `migrate.py` reads the older `- @sN **(tag)**` scenario grammar, renders open specs in plan mode, reports render errors as `ERROR` rows, and writes each epic atomically.
- The approved-tests lock compares resolved paths (case-insensitive on macOS), and its `PreToolUse` matcher is `Edit|Write|MultiEdit|NotebookEdit`.
- `/epic` asks before creating tracker cards; no is the default.

## Upgrading from v0.10.0 to v0.11.0 — breaking

v0.11.0 replaces the spec-driven flow with **epic → story → slice**
(design: `docs/design/epic-story-slice.md`; how it runs: `docs/epic-story-slice.md`).
Scripts or habits that call the old names break:

| Removed | Use instead |
| --- | --- |
| `/spec` | `/epic <ticket or ask>`, then `/slice <ID> <n>` |
| `/feature` | `tests-first` → `implement` → `code-review` → `/pr`, in your thread |
| agents `pmo`, `orchestrator`, `judge`, `backend-dev`, `frontend-dev`, `core-dev`, `desktop-dev`, `mobile-dev`, `game-dev` | the skills above; `code-review` replaces `judge` |
| `coding-reminder.sh` (`UserPromptSubmit` hook) | nothing: principles are one ≤80-line always-loaded file |
| `.claude/rules/{backend-style,frontend-style,code-query,patterns}.md`, `.claude/patterns/` | skills under `.claude/skills/` (loaded on demand) |
| `docs/specs/<slug>/` (spec, contract, `features.json`) | `docs/epics/<ID>/epic.md` + `slices/<n>.md`; old folders go to `docs/epics/archive/` |
| `scripts/validate-specs.py`, `scripts/migrate-specs.py` | `.claude/skills/epic/validate-epics.py`, `.claude/skills/update-config/migrate.py` |
| answers keys `workflow_mode`, `use_gherkin`, `enforce_layer_split` | none: tests always come first, slices are always layered, Gherkin tags are gone. `setup.sh` warns once and ignores them |
| `agent_style` local preference | none: subagent report formats are gone |

New: approved tests are locked. After you approve a slice's tests,
`tests-first` lists them under `## Approved tests` in the slice file;
`agent-enforcement.sh` blocks edits to them on that slice's branch
(`AGENT_CONFIG_UNLOCK_TESTS=1` lifts it) and `code-review` fails on any diff to
them. `/pr` targets the previous layer's branch while it is open. `council` is an
opt-in single-round review by three providers. The optional `orchestrator-init`
skill (scaffolds an orchestrator folder) also ships in this release.

**How to upgrade.** Run the `update-config` skill in the project (from the
plugin, or `<template>/core/.claude/skills/update-config/`). It previews the
re-render, lists `OBSOLETE` files (the dropped agents, commands, hook and rules)
for `--prune`, plans the `docs/specs/` migration, and applies only what you
approve by number. By hand:

```bash
~/code/agent-config-template/setup.sh --target . --answers ./answers.env                 # plan
~/code/agent-config-template/setup.sh --target . --answers ./answers.env --merge \
  --overwrite-files <STALE-MANAGED paths> --prune                                        # apply
python3 .claude/skills/update-config/migrate.py           # plan the docs/specs/ migration
python3 .claude/skills/update-config/migrate.py --apply   # archive done specs, convert open ones
python3 .claude/skills/epic/validate-epics.py docs/epics
```

`--merge --prune` (v0.11.1+) also drops the `UserPromptSubmit` entry for the
pruned `coding-reminder.sh` from `.claude/settings.json`; without `--prune`,
delete that entry by hand. v0.11 rewrote the Workflow, Agents and Commands
sections of `CLAUDE.md`, which `--merge` never touches (`CUSTOMIZED`): diff it
against a fresh render and fold those sections in, since it is always loaded and
the old one names the dropped agents and commands. Delete the three retired keys
from `answers.env`. Edited copies of dropped files are
`CUSTOMIZED-OBSOLETE` and stay until you remove them.


## The model

As of **v0.4.0**, `setup.sh` is **non-destructive**. Run against a project that
already has a Claude config, it renders to a staging dir, detects your existing
`.claude/` (and root `CLAUDE.md`), and **writes nothing** until you pick a mode:

- `--merge` — add files that don't exist, **union-merge `.claude/settings.json`**
  (combine `permissions.allow/deny/ask` + additive hooks), and **keep every other
  existing file as-is**. Add `--prune` only after reviewing the plan to remove
  unchanged managed files retired by the template. Never touches
  `.claude/settings.local.json`.
- `--overwrite` — replace template-managed files (still never touches
  `settings.local.json`, never deletes files the template doesn't manage).
- `--abort` — do nothing (the default).

Run with **no mode** first to print a per-file change plan (it writes nothing and
exits non-zero), then re-run with the mode you want.

## Recommended workflow

### Once: keep your `answers.env` in the project

```bash
~/code/agent-config-template/setup.sh --target . --answers ./answers.env
git add answers.env   # the source of truth — re-renders the same config later
```

### To upgrade

```bash
# 1. Pull the latest template (or check out a tag for stability)
cd ~/code/agent-config-template && git pull origin main   # or: git checkout v0.14.0

# 2. Preview what would change in your project
cd ~/code/my-project
~/code/agent-config-template/setup.sh --target . --answers ./answers.env        # prints the plan, writes nothing

# 3. Apply — merge keeps your customizations and your settings.local.json
~/code/agent-config-template/setup.sh --target . --answers ./answers.env --merge

# 4. Commit
git add .claude/ CLAUDE.md docs/ agent-config.lock.json && git commit -m "chore: upgrade agent-config-template to v0.14.0"
```

A template upgrade (`setup.sh --merge`) is its own `chore:` commit — never mixed into a feature PR.

For fine-grained control, render into a temp dir and cherry-pick:

```bash
TMP=$(mktemp -d)
~/code/agent-config-template/setup.sh --target "$TMP" --answers ./answers.env --overwrite
diff -r .claude "$TMP/.claude"
```

---

## Upgrading from v0.9.2 to v0.10.0 (ecosystem)

v0.10.0 adds four opt-in or capability-gated surfaces without changing
`answers.env` or `features.json` schema v2:

- `python3 scripts/evals/run.py validate` checks the six-case model behavior
  catalog without calling a model. Add `--run` to execute a selected host;
  write-capable `/spec` → `/feature` evaluation also requires `--allow-writes`
  and uses a disposable project.
- UI renders add `docs/design-system/tokens.json`. Run `/design` to resolve the
  values used by the feature, generate exactly one stack-native theme target,
  and record both files in `tokens.lock.json`.
- `/setup-companions plan|doctor|install|update|uninstall [list]` reads pinned
  metadata from `companions.lock.json`. Plan/doctor are offline; install, update,
  and removal still stop for per-tool confirmation.
- Cursor now tokenizes direct, chained, path-qualified, and common shell-wrapped
  git commands. It allows quoted/search mentions but remains a guardrail, not a
  security boundary.

Preview and merge as usual. Existing `docs/design-system/` files remain
user-owned; review the new token source instead of overwriting your brand work.

---

## Upgrading to v0.9.2 (upgrade fidelity)

v0.9.2 makes upgrade decisions evidence-based without adding dependencies:

- Each successful render maintains `agent-config.lock.json` with the current
  hosts and SHA-256 baselines for overwrite-managed files.
- Preview labels changed files `STALE-MANAGED`, `CUSTOMIZED-MANAGED`, or
  `LEGACY`. Retired managed paths are `OBSOLETE` when unchanged and
  `CUSTOMIZED-OBSOLETE` when edited or unsafe.
- Ordinary `--merge` deletes nothing. After approving every `OBSOLETE` path,
  `--merge --prune` deletes only those unchanged regular files and updates the
  lock; customized, unrecorded, user-owned, and symlinked paths remain.
- Fully quoted answers are unwrapped, unquoted spaces and `#` remain literal,
  and host lists are case-insensitive and deduplicated. `--host` still wins.
- After a successful write, an existing `.claude/answers.local.env` adds one
  exact rule to `.gitignore`; preview, abort, and parse failures do not touch it.

On the first upgrade from an older release there is no baseline, so differing
managed files are `LEGACY`. Review them and explicitly select only the upstream
files you want with `--merge --overwrite-files <paths>`; that successful write
establishes their v0.9.2 baselines. If they are all unedited template output,
`--merge --legacy` records them as baselines in one step. Then future previews can distinguish stale
template output from user edits exactly.

```bash
# Preview only
./setup.sh --target . --answers ./answers.env --host cursor

# Keep all existing files; establish baselines for additions and identical files
./setup.sh --target . --answers ./answers.env --host cursor --merge

# Optional, only after approving every OBSOLETE line from preview
./setup.sh --target . --answers ./answers.env --host cursor --merge --prune
```

Commit `agent-config.lock.json` with the generated project configuration. Keep
`.claude/answers.local.env` local; setup now protects it automatically.

---

## Upgrading to v0.9.1 (review convergence)

v0.9.1 makes review and TDD decisions reproducible without changing schema v2
or adding dependencies:

- `/verify` uses a pinned review scope, includes untracked paths, rejects empty
  work, and locates the originating spec in a fixed order.
- Judge reports separate `Spec fidelity` and `Standards & health` axes. Only a
  `hard-violation` blocks; a `judgment-call` stays advisory.
- A mini-feature gets at most two review cycles. Continued disagreement records
  both positions and waits for a human instead of looping.
- Gate 2 names public behavior seams and the first failing test. Expected values
  come from an independent source, mocks stop at external boundaries, and work
  advances one vertical test/implementation slice at a time.
- Existing schema v2 ledgers remain valid. New ledgers initialize
  `review_cycles: 0`; the field is optional for old ledgers and limited to 0–2.

A focused check proved every current dispatch command passes `agent_style`
through the central handoff. No per-agent pointers were added.

Pull or update the plugin, restart the host, preview project changes, then merge
only the managed files you want to refresh:

```bash
./setup.sh --target . --answers ./answers.env --host cursor
./setup.sh --target . --answers ./answers.env --host cursor --merge
```

---

## Upgrading to v0.9.0 (explicit SDD grammar)

v0.9.0 makes the on-disk workflow more deterministic across Claude, Cursor,
Grok, and Codex:

- Specs separate numbered FR/SC statements and trace every contract scenario
  to both; unresolved `NEEDS CLARIFICATION:` markers block Gate 1.
- `features.json` now requires schema v2, explicit dependencies, budgets,
  status, and human-verification state. Migrate old ledgers once with
  `python3 scripts/migrate-specs.py`.
- Post-approval amendments reset only affected work and transitive dependents,
  then require a newer approval in `progress/gate1.md`.
- PMO and judge use one principles-deviation table as a planning and review
  gate.
- README is shorter, and `docs/guides/existing-projects.md` adds the safe
  brownfield survey → preview → merge → verify path.

Pull or install v0.9.0, preview the generated diff, then merge it as a separate
tooling commit:

```bash
./setup.sh --target . --answers ./answers.env --host cursor
./setup.sh --target . --answers ./answers.env --host cursor --merge
```

Do not overwrite customized root instructions. Review `STALE-MANAGED` files and
use the printed `--overwrite-files` list only for upstream files you intend to
refresh.

---

## Upgrading to v0.8.3 (review-debt patch)

v0.8.3 fixes setup and hook edge cases without changing the workflow:

- Preference hooks now normalize CRLF and surrounding spaces before applying
  the fixed-value whitelist.
- Stdin merge plans keep `--answers -` and explain that the same answers must be
  piped again; multi-host summaries count each unique skipped path once.
- An installed bundle with a missing generated tree now says to reinstall the
  plugin instead of suggesting the repository-only build script.
- Branch guards prefer `AGENT_CONFIG_PROTECTED_BRANCHES`, with
  `CLAUDE_CONFIG_PROTECTED_BRANCHES` retained as the legacy fallback.
- Optional UI companion installs now default to the reproducible
  `ui-ux-pro-max-cli@2.15.0` pin. The unpinned latest release remains an explicit
  opt-in.

Update an installed Claude Code plugin, then restart or reload plugins:

```bash
claude plugin marketplace update juantrujillodev
claude plugin update agent-config-template@juantrujillodev
```

Preview and apply generated project updates separately:

```bash
./setup.sh --target . --answers ./answers.env
./setup.sh --target . --answers ./answers.env --merge
```

---

## Upgrading to v0.8.2 (adaptive skills + merge reporting)

v0.8.2 adds per-project answer styles, the companions list grammar, and a
`--merge` plan that says *why* a file differs instead of a bare `DIFFERS`.

1. New personal keys in the gitignored `.claude/answers.local.env` (both
   optional; absent = today's behaviour; never committed):

   ```dotenv
   output_style=concise      # what Claude says to you
   agent_style=terse         # what subagents return to the orchestrator
   ```

   `output_style` accepts `output_style=concise|balanced|detailed|terse` (default `concise`).
   Caveat: `terse` is lossy and not for beginners — ask before enabling it on a shared project.
   `agent_style` accepts `agent_style=terse|descriptive` (default `terse`).
   Boundary rule: `agent_style` shapes only the return message a subagent hands
   back to the orchestrator, never the user-facing `output_style`. `companions=yes|not_now|never|<comma list>` (for example
   `companions=graphify,ponytail`) is unchanged from v0.8.1.
2. Run the plan and read the three labels:

   ```bash
   ./setup.sh --target . --answers ./answers.env
   ```

   - `STALE-MANAGED` — a template-managed file (agents, commands, rules, hooks,
     skills, patterns, `.claude/HELP.md`, `mcp.json.example`, `AGENTS.md`,
     `.cursor/`, `.agents/skills/`) differs; usually an old render, sometimes a
     hand edit. Content cannot tell the two apart, so nothing is overwritten
     automatically. `.claude/settings.json` is deep-merged instead and cannot be listed.
   - `CUSTOMIZED` — a user-filled file differs: root `CLAUDE.md`, `docs/CONTEXT.md`,
     `docs/design-system/`. Keep it; `--merge` never touches it and never lists it.
   - `SYMLINK-CONFLICT` — `.claude/CLAUDE.md` is a regular file where the
     template expects a symlink to `../CLAUDE.md`. Never auto-listed.

   The plan ends with one copy-pasteable line:
   `--merge --overwrite-files <every STALE-MANAGED path>`. Delete the entries
   you edited on purpose, then run it. `--overwrite-files` is only valid with
   `--merge`; unknown paths, `.claude/settings.json`, a path that resolves outside
   the target through a symlink, or `.claude/CLAUDE.md` without a regular root
   `CLAUDE.md` exit non-zero before anything is written; `settings.local.json`
   is never touched.

### Portfolio-style resolution (many old renders, one team `CLAUDE.md`)

1. Keep root `CLAUDE.md` — your team conventions live there; the template adds
   nothing to it on merge.
2. Run the plan (no mode) and read the labels file by file.
3. Regenerate the STALE-MANAGED agents/rules with the printed `--merge --overwrite-files` line.
4. Diff `.claude/CLAUDE.md` against root `CLAUDE.md`, fold anything worth keeping into root, then add `.claude/CLAUDE.md` to the list to replace the regular file with the symlink.

Land the tooling upgrade as its own `chore:` commit, separate from feature work.

---

## Upgrading to v0.8.x (setup evolution)

v0.8.1 separates shared project policy from personal agent preferences, batches
setup decisions, and adds safe task-time MCP integration.

1. **Commit `answers.env`.** Run `git check-ignore -v answers.env`, remove the
   matching ignore rule from the file it reports, then add `answers.env`. Keep
   `.claude/answers.local.env` gitignored.
2. Add the workflow policy to `answers.env`:

   ```dotenv
   workflow_mode=SDD
   ```

   `SDD` is the backward-compatible default when absent. Use `SDD+TDD` to make
   test-first + Gate 2 the per-mini-feature default.
3. Create `.claude/answers.local.env` for personal preferences (do not commit it):

   ```dotenv
   autonomy_mode=gated
   companions=not_now
   ```

   `autonomy_mode` accepts `gated` or `autonomous`; session phrases such as
   “just go” and “gate me” override it without changing the file.
   `companions` accepts `companions=yes|not_now|never|<comma list>`; the
   companions are graphify, ponytail and ui-ux-pro-max (only when `has_ui` is
   truthy), so `companions=graphify,ponytail` installs those two and never
   re-recommends the rest.
4. Preview, then merge the new files:

   ```bash
   ./setup.sh --target . --answers ./answers.env
   ./setup.sh --target . --answers ./answers.env --merge
   ```

   Merge preserves existing customized files. Render to a temp directory and
   copy individual upstream updates, or use `--overwrite` only after reviewing
   the plan, when you also want changed existing commands.

Use `/integrate <tool>` (for example `/integrate linear`) to research the
official MCP server, review the exact install/write plan, and approve it before
anything changes.

---

## Upgrading to v0.6.0 (Claude-focused + any-stack)

v0.6.0 refocuses the repo on Claude Code and makes the template stack-agnostic.

- **Multi-host packagings removed** (Codex plugin, Gemini extension, portable
  `skills/` tree, `AGENTS.md`/`GEMINI.md`). To use the workflow on another
  host, run the new **`port-config`** skill — it generates a config for that
  host against its *current* docs instead of shipping packagings that rot.
- **`project_type` added** (`web-app`, `api-service`, `mobile-app`,
  `desktop-app`, `game`, `library-cli`, `data-ml`, `other`). It picks which dev
  agents render: `backend-dev`/`frontend-dev` (web), `mobile-dev`, `game-dev`,
  `desktop-dev`, or `core-dev`.
- **answers.env key changes:** `backend_framework` → `framework`;
  `has_celery` → `has_background_jobs` (the old key is still accepted).
  Omitting `project_type` defaults to `web-app` (old behavior).
- **New principles:** Read Before You Write (bypassable reporting, mandatory
  reading), Code Health (DRY rule-of-three, ~40/~400-line guidelines,
  why-comments), Commits (one logical change per commit).

**Migration:** add `project_type=` to your `answers.env`, rename the two keys,
re-render with `--merge`.

---

## Upgrading to v0.5.0 (rename + multi-host)

v0.5.0 renamed the repo **`claude-config-template` → `agent-config-template`** and briefly added Codex, OpenCode, and Antigravity packaging alongside Claude Code. Nothing about the Claude Code experience changes — same agents, commands, hooks, and `/setup-template`.

GitHub redirects old URLs, so existing `/plugin marketplace add JuanTrujilloDev/claude-config-template` keeps resolving. To move cleanly onto the new name:

```
/plugin marketplace remove juantrujillodev
/plugin marketplace add JuanTrujilloDev/agent-config-template
/plugin install agent-config-template@juantrujillodev
/reload-plugins
```

The plugin identifier is now `agent-config-template@juantrujillodev` (the marketplace handle `juantrujillodev` is unchanged). Other hosts: see the per-host guides under [`docs/install/`](./install/). The canonical source folder is now `core/` (was `template/`); if you maintain a fork, `template/` → `core/` and `scripts/sync-plugin.sh` → `scripts/build.sh`.

## Upgrading to v0.4.0 (from v0.3.x)

v0.4.0 is a big jump. Nothing breaks immediately — old agents/commands remain as
deprecated stubs — but the workflow and several behaviors changed.

**What changed**

- **Hooks are advisory now.** `agent-enforcement.sh` no longer *blocks* non-trivial
  edits — it prints guidance and exits 0. The only hard block is editing on a
  **protected branch**, now configurable via `CLAUDE_CONFIG_PROTECTED_BRANCHES`
  (default `main,master`). The dead `CLAUDE_AGENT_ACTIVE` gate was removed.
- **`auto-format.sh`** runs only targeted lint autofixes inline (`ruff --fix` /
  `eslint --fix`); whole-file formatters (`black`, `prettier`, …) moved to the
  Definition of Done, so per-edit diffs stay surgical.
- **Setup is non-destructive** (see above) — the wipe-on-render footgun is gone.
- **Spec-driven workflow.** New agents `orchestrator`, `pmo` (merges `pm` +
  `po-manager`), and `judge` (renames `code-reviewer`); new `/spec` (replaces
  `/idea` + `/sow`) and `/fix`; `/feature` rebuilt around an approved
  Given/When/Then contract. See [`sdd-workflow.md`](./sdd-workflow.md).
- **New opt-in toggles:** `use_gherkin` (real `.feature` contracts) and
  `enforce_mutation_testing` (adds `tools/mutate.py` + the `mutation-tester`
  agent). Both default `no`.
- **Permissions:** `git commit` and `git checkout` moved from `ask` to `allow`.

**Migration steps**

1. Add the new keys to `answers.env` if you want them: `use_gherkin=no`,
   `enforce_mutation_testing=no` (both optional — omitting them = off).
2. Re-render with `--merge`. This adds the new agents/commands and merges your
   `settings.json`; your customizations and `settings.local.json` stay intact.
3. **Cleanup** — the deprecated files were removed upstream in v0.5.x:
   `pm.md`, `po-manager.md`, `code-reviewer.md` (agents) and `idea.md`, `sow.md`,
   `plan.md` (commands). The renderer never deletes, so remove your local copies
   by hand once you've moved over.
4. If you overrode `CLAUDE_CONFIG_DEFAULT_BRANCH` via env, switch to
   `CLAUDE_CONFIG_PROTECTED_BRANCHES` (the old var is no longer read).

---

## Common upgrade scenarios

### New placeholder added

Re-render with your existing `answers.env`; a new variable renders blank and its
`{{#var}}…{{/var}}` blocks drop. **Fix:** add the new line to `answers.env`.

### Placeholder renamed

Breaking change → noted in the release. Update the key in `answers.env`.

### Agent added or modified

`--merge` adds new agents but **keeps** your existing (possibly customized) ones.
To take the upstream version of a file you've changed, render to a temp dir and
copy that one file over.

### File removed / deprecated

Preview labels a recorded, unchanged retired file `OBSOLETE`. Review it, then
use `--merge --prune`; edited, unrecorded, and older pre-lock files remain for
manual resolution.

---

## When to NOT upgrade

- You've heavily customized an agent to your team's patterns (merge keeps yours;
  overwrite would replace it).
- A new version changes a principle you've already trained your team on.
- You're mid-sprint and don't want to learn new hook behavior right now.

Stay on your current tag and apply specific upstream changes by hand.

## Tracking template version

```markdown
<!-- agent-config-template version: v0.4.0 -->
```
