#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
echo "FloorMaster: checking the configured upstream..."
BRANCH="$(git symbolic-ref --quiet --short HEAD || true)"
if [ -z "$BRANCH" ]; then echo "Detached HEAD: refusing to guess the update branch."; exit 1; fi
UPSTREAM="$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)"
if [ -z "$UPSTREAM" ]; then echo "Branch $BRANCH has no configured upstream."; exit 1; fi
echo "Updating $BRANCH from $UPSTREAM"
git pull --ff-only
echo "FloorMaster is up to date. Vite will reload changed files automatically."
