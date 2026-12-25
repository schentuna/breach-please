#!/usr/bin/env bash
# Runs the skill on the demo projects. Needs Claude Code (signed in), git and jq.
# Usage: ./run.sh [output-folder]
# Pick a model with MODEL, for example: MODEL=haiku ./run.sh
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$here/results}"
mkdir -p "$out"
out="$(cd "$out" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# Copy only the skill, so the reviewer cannot reach the answer key.
mkdir "$work/plugin"
cp -r "$here/../.claude-plugin" "$here/../skills" "$work/plugin/"

for project in cafe-app support-bot static-site; do
  cp -r "$here/$project" "$work/$project"
  cd "$work/$project"
  git init -q
  git add -A
  git -c user.name=benchmark -c user.email=benchmark@example.com commit -qm "Initial version"

  echo "Reviewing $project..."
  claude -p "Do a security review of this project with the breach-please skill. Do not change any files." \
    --plugin-dir "$work/plugin" \
    ${MODEL:+--model "$MODEL"} \
    --allowedTools "Skill" "Read" "Glob" "Grep" "Bash(git grep:*)" "Bash(git log:*)" "Bash(git ls-files:*)" \
    --output-format stream-json --verbose > "$work/$project.jsonl" < /dev/null

  jq -r 'select(.type == "result") | .result' "$work/$project.jsonl" > "$out/$project-report.md"
  # Files the reviewer really opened, not names that only appear in SKILL.md.
  jq -r 'select(.type == "assistant") | .message.content[]? | select(.type == "tool_use") | .input | (.file_path // .command // empty)' \
    "$work/$project.jsonl" | { grep -oE 'references/[a-z-]+\.md' || true; } | sort -u > "$out/$project-references.txt"

  echo "Reference files read:"
  sed 's/^/  /' "$out/$project-references.txt"
done

echo "Reports are in $out. Score them with ANSWERS.md."
