#!/usr/bin/env bash
# The switch day (scene-description S4e, decided 2026-12-15): every step in order, each its own script with its own dry
# run. Without --apply every step runs as a dry run (later steps then do not see the earlier ones' writes — read each
# report on its own). With --apply: make the backup first (bash scripts/tenant-backup.sh <tenant>).
#
#   bash scripts/scene-switch-day-2026-12.sh <tenant|default> [--apply] [report-dir]
set -euo pipefail
TENANT="${1:?usage: scene-switch-day-2026-12.sh <tenant|default> [--apply] [report-dir]}"
APPLY=""; DIR="${TMPDIR:-/tmp}/switch-day-$TENANT"
for a in "${@:2}"; do if [ "$a" = "--apply" ]; then APPLY="--apply"; else DIR="$a"; fi; done
mkdir -p "$DIR"
run() { echo; echo "════ $1"; shift; npx tsx "$@" 2>&1 | grep -v "Loaded Prisma\|injecting env" | tee "$DIR/$(basename "$1" .ts).log" | head -40; }

run "1/6 names and inverse verbs (S4b)"       scripts/scene-catalogue-s4b-2026-12.ts "$TENANT" $APPLY
run "2/6 solo names and poses"                 scripts/scene-catalogue-solo-poses-2026-12.ts "$TENANT" $APPLY
run "3/6 person marks, port Body, ways"        scripts/scene-catalogue-marks-2026-12.ts "$TENANT" $APPLY
run "4/6 presets → templates"                  scripts/scene-templates-from-presets-2026-12.ts "$TENANT" "$DIR/templates.md" $APPLY
run "5/6 the migration (S3) — to-re-rate tag"  scripts/scene-description-migrate-2026-12.ts "$TENANT" "$DIR/s3.md" $APPLY
run "6/6 references + model → description"     scripts/scene-switch-finish-2026-12.ts "$TENANT" $APPLY
echo; echo "Reports and logs: $DIR"
