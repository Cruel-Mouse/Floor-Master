#!/bin/bash
set -e
cd "$(dirname "$0")"
echo "FloorMaster: checking GitHub for updates..."
git pull --ff-only origin main
echo "FloorMaster is up to date. Vite will reload changed files automatically."
