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
