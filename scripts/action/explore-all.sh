#!/usr/bin/env bash
# Run `tabquest explore` + `tabquest codegen` for every task file the `tasks` input matches.
# Used by action.yml; runnable by hand with the same four variables:
#
#   TQ_TASKS       whitespace/newline separated globs, relative to the current directory (supports **)
#   TQ_BASE_URL    base URL the tasks' repo-relative startUrl is resolved under
#   TQ_OUT_DIR     output directory: <id>.trace.json, tests/<id>.spec.ts, results.tsv
#   TQ_ACTION_PATH checkout of TabQuest with packages/cli/dist built
#
# This script never fails the job itself. It records each explore/codegen exit code in
# results.tsv (the CLI's 0 = no trap/blocked, 1 = trap or blocked, 2 = usage error or crash, 3 = inconclusive/truncated run) and
# summarize.mjs makes the pass/fail decision from the traces. No exploration is simulated: every
# trace comes from the real CLI driving real Chromium.
set -uo pipefail
shopt -s globstar nullglob

: "${TQ_TASKS:?}" "${TQ_BASE_URL:?}" "${TQ_OUT_DIR:?}" "${TQ_ACTION_PATH:?}"
cli="$TQ_ACTION_PATH/packages/cli/dist/bin.js"
helper="$TQ_ACTION_PATH/scripts/action/summarize.mjs"

mkdir -p "$TQ_OUT_DIR/tests"
results="$TQ_OUT_DIR/results.tsv"
: > "$results"

# Unquoted on purpose: the shell expands each pattern against the caller's workspace.
# shellcheck disable=SC2206
matched=($TQ_TASKS)
files=()
if [ "${#matched[@]}" -gt 0 ]; then
  mapfile -t files < <(printf '%s\n' "${matched[@]}" | sort -u)
fi

if [ "${#files[@]}" -eq 0 ]; then
  echo "::error title=TabQuest::No task files matched: $TQ_TASKS"
  exit 0
fi

for task in "${files[@]}"; do
  if [ ! -f "$task" ]; then
    # A typo'd path must fail the gate, not vanish: record it as an explorer error (exit 2).
    echo "::error file=$task,title=TabQuest::task file not found: $task"
    printf '%s\t\t2\t\n' "$task" >> "$results"
    continue
  fi
  if ! id=$(node "$helper" id "$task"); then
    echo "::error file=$task,title=TabQuest::cannot read a task id from $task"
    printf '%s\t\t2\t\n' "$task" >> "$results"
    continue
  fi
  trace="$TQ_OUT_DIR/$id.trace.json"
  if [ -e "$trace" ]; then
    echo "::error file=$task,title=TabQuest::task id \"$id\" is used by more than one matched task file"
    printf '%s\t\t2\t\n' "$task" >> "$results"
    continue
  fi

  echo "::group::tabquest explore $task"
  node "$cli" explore "$task" --base "$TQ_BASE_URL" --out "$trace"
  explore_code=$?
  echo "::endgroup::"

  codegen_code=""
  if { [ "$explore_code" -le 1 ] || [ "$explore_code" -eq 3 ]; } && [ -f "$trace" ]; then
    echo "::group::tabquest codegen $trace"
    node "$cli" codegen "$trace" --out "$TQ_OUT_DIR/tests"
    codegen_code=$?
    echo "::endgroup::"
  elif [ "$explore_code" -eq 2 ] || [ "$explore_code" -gt 3 ]; then
    echo "::error file=$task,title=TabQuest::tabquest explore exited $explore_code (usage error or crash) for $task"
  fi
  printf '%s\t%s\t%s\t%s\n' "$task" "$trace" "$explore_code" "$codegen_code" >> "$results"
done
exit 0
