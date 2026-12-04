# ADHOC-31 — slice evidence: collect.mjs and its tests on a temporary git repo.
# Sourced by scripts/smoke.sh; also runs standalone: bash scripts/smoke/adhoc31-slice-evidence.sh
if [ -z "${ROOT:-}" ]; then
  ROOT=$(cd "$(dirname "$0")/../.." && pwd); WORK=$(mktemp -d); FAIL=0
  trap 'rm -rf "$WORK"' EXIT
  . "$ROOT/scripts/smoke/lib.sh"
fi

A31_SP="$ROOT/core/.claude/skills/scope-page"
check "adhoc31 rendered collect.mjs" "present" "$([ -f "$WORK/.claude/skills/scope-page/collect.mjs" ] && echo present || echo absent)"
if command -v node >/dev/null 2>&1; then
  check "adhoc31 collect.mjs tests pass" "0" "$(node --test "$A31_SP/collect.test.mjs" >/dev/null 2>&1; echo $?)"
else
  echo "SKIP adhoc31 node not installed; collector not exercised"
fi
if command -v node >/dev/null 2>&1; then
  check "adhoc31 page tests pass or skip without Playwright" "0" "$(node --test "$A31_SP/page.test.mjs" >/dev/null 2>&1; echo $?)"
fi
if command -v node >/dev/null 2>&1; then
  check "adhoc31 roadmap tests pass" "0" "$(node --test "$A31_SP/roadmap.test.mjs" >/dev/null 2>&1; echo $?)"
fi

A31_R="$WORK/adhoc31-verify"
mkdir -p "$A31_R/src"
(
  cd "$A31_R" && git init -q -b feature/DEMO-core-be && git config user.email smoke@example.com && git config user.name smoke
  printf 'def ok():\n    return 1\n' > src/base.py && git add . && git commit -qm base
)
printf 'def ok():\n    return 1\n\n\ndef load(rows):\n    try:\n        return rows[0]\n    except IndexError:\n        return None\n' > "$A31_R/src/base.py"
A31_JSON="$WORK/adhoc31-verify.json"
(cd "$A31_R" && python3 "$WORK/tools/verify_changed.py" --json "$A31_JSON" >/dev/null 2>&1)
A31_FIELD() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(d[sys.argv[2]] if sys.argv[2] != 'findings' else len(d['findings']))" "$A31_JSON" "$1" 2>/dev/null; }
check "test_S22_verify_json_reports_an_unlisted_try: passed" "False" "$(A31_FIELD passed)"
check "test_S22_verify_json_reports_an_unlisted_try: one finding" "1" "$(A31_FIELD findings)"
check "test_S22_verify_json_reports_an_unlisted_try: files" "1" "$(A31_FIELD files)"
grep_case "test_S23_tests_first_names_the_approval_commit" "$WORK/.claude/skills/tests-first/SKILL.md" 'docs\(<ID>\): approve slice <n> tests'
grep_case "test_S24_pr_runs_the_collector_with_mr" "$WORK/.claude/commands/pr.md" 'collect\.mjs[^`]*--mr'
check "test_S25_slice_step_1_refreshes_merged" "1" "$(awk '/^## 1\./{on=1;next} /^## /{on=0} on' "$WORK/.claude/skills/slice/SKILL.md" | grep -c 'collect\.mjs[^`]*--refresh-merged')"
grep_case "test_S26_code_review_appends_review_json" "$WORK/.claude/skills/code-review/SKILL.md" '_build/evidence/<n>/review\.json'
