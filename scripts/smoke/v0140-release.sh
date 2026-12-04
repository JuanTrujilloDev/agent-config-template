# v0.14.0 release: every version pin says 0.14.0 and the README sha256 matches bootstrap.sh.
# Sourced by scripts/smoke.sh; also runs standalone: bash scripts/smoke/v0140-release.sh
if [ -z "${ROOT:-}" ]; then
  ROOT=$(cd "$(dirname "$0")/../.." && pwd); WORK=$(mktemp -d); FAIL=0; V0140_ALONE=1
  trap 'rm -rf "$WORK"' EXIT
  . "$ROOT/scripts/smoke/lib.sh"
fi

for m in plugin/.claude-plugin/plugin.json .claude-plugin/marketplace.json .cursor-plugin/plugin.json codex/.codex-plugin/plugin.json; do
  grep_case "v0.14.0 $m at 0.14.0" "$ROOT/$m" '"version": *"0\.14\.0"'
done
for f in setup.sh plugin/setup.sh; do
  grep_case "v0.14.0 $f TEMPLATE_VERSION 0.14.0" "$ROOT/$f" '^TEMPLATE_VERSION="0\.14\.0"$'
done
grep_case "v0.14.0 bootstrap.sh DEFAULT_REF v0.14.0" "$ROOT/bootstrap.sh" '^DEFAULT_REF="v0\.14\.0"$'
for f in README.md docs/install/README.md; do
  grep_case "v0.14.0 $f install command pins v0.14.0" "$ROOT/$f" 'agent-config-template/v0\.14\.0/bootstrap\.sh'
done
V140_SHA=$(shasum -a 256 "$ROOT/bootstrap.sh" | cut -d' ' -f1)
grep_case "v0.14.0 README sha256 matches bootstrap.sh" "$ROOT/README.md" "^\`bootstrap\.sh\` at \`v0\.14\.0\`: sha256 \`$V140_SHA\`"
check "v0.14.0 README: v0.14.0 is the first release section" "## v0.14.0 — slice evidence on the scope page" "$(grep -m1 '^## v0\.' "$ROOT/README.md")"
V140_UG=$(section "$ROOT/docs/upgrade-guide.md" '^## Upgrading from v0\.13\.2 to v0\.14\.0')
for t in 'collect.mjs' 'version 2' 'Node 20.17' 'Who needs to act' 'update-config'; do
  grep_case "v0.14.0 upgrade guide names $t" <(printf '%s\n' "$V140_UG") "$t"
done
grep_case "v0.14.0 README keeps the v0.13.2 section" "$ROOT/README.md" '^## v0\.13\.2 — depth 1 and reuse$'

[ -n "${V0140_ALONE:-}" ] && exit $FAIL
