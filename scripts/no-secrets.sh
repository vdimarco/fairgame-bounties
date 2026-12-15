#!/usr/bin/env bash
# Run before each push. Fails if the commits not yet on origin/main, or the staged changes,
# contain something shaped like a key or token.
set -euo pipefail
pattern='(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|fw_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[abprs]-[A-Za-z0-9-]{10,})'
found=0
if git rev-parse --verify -q origin/main >/dev/null; then
  if git log -p origin/main..HEAD | grep -E -q "$pattern"; then echo "Key-shaped text in unpushed commits."; found=1; fi
fi
if git diff --cached | grep -E -q "$pattern"; then echo "Key-shaped text in staged changes."; found=1; fi
if [ "$found" = 1 ]; then exit 1; fi
echo "No keys or tokens found in unpushed commits or staged changes."
