# v0.13.2 release: every version pin says 0.13.2 and the README sha256 matches bootstrap.sh.
# Sourced by scripts/smoke.sh; also runs standalone: bash scripts/smoke/v0132-release.sh
if [ -z "${ROOT:-}" ]; then
  ROOT=$(cd "$(dirname "$0")/../.." && pwd); WORK=$(mktemp -d); FAIL=0; V0132_ALONE=1
  trap 'rm -rf "$WORK"' EXIT
  . "$ROOT/scripts/smoke/lib.sh"
fi

for m in plugin/.claude-plugin/plugin.json .claude-plugin/marketplace.json .cursor-plugin/plugin.json codex/.codex-plugin/plugin.json; do
  grep_case "v0.13.2 $m at 0.13.2" "$ROOT/$m" '"version": *"0\.13\.2"'
done
for f in setup.sh plugin/setup.sh; do
  grep_case "v0.13.2 $f TEMPLATE_VERSION 0.13.2" "$ROOT/$f" '^TEMPLATE_VERSION="0\.13\.2"$'
done
grep_case "v0.13.2 bootstrap.sh DEFAULT_REF v0.13.2" "$ROOT/bootstrap.sh" '^DEFAULT_REF="v0\.13\.2"$'
for f in README.md docs/install/README.md; do
  grep_case "v0.13.2 $f install command pins v0.13.2" "$ROOT/$f" 'agent-config-template/v0\.13\.2/bootstrap\.sh'
done
V132_SHA=$(shasum -a 256 "$ROOT/bootstrap.sh" | cut -d' ' -f1)
grep_case "v0.13.2 README sha256 matches bootstrap.sh" "$ROOT/README.md" "^\`bootstrap\.sh\` at \`v0\.13\.2\`: sha256 \`$V132_SHA\`"
check "v0.13.2 README: v0.13.2 is the first release section" "## v0.13.2 — depth 1 and reuse" "$(grep -m1 '^## v0\.' "$ROOT/README.md")"
V132_UG=$(section "$ROOT/docs/upgrade-guide.md" '^## Upgrading from v0\.13\.1 to v0\.13\.2')
for t in 'depth 1' 'code-review' 'Who needs to act' 'update-config'; do
  grep_case "v0.13.2 upgrade guide names $t" <(printf '%s\n' "$V132_UG") "$t"
done
grep_case "v0.13.2 README keeps the v0.13.1 section" "$ROOT/README.md" '^## v0\.13\.1 — orchestrator-init and architect model pick$'

[ -n "${V0132_ALONE:-}" ] && exit $FAIL
