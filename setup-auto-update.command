#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
AGENT_DIR="$HOME/Library/LaunchAgents"
SUPPORT_DIR="$HOME/Library/Application Support/FloorMaster"
LABEL="com.cruelmouse.floormaster.autoupdate"
PLIST="$AGENT_DIR/$LABEL.plist"
UPDATER="$SUPPORT_DIR/auto-update.sh"

if [ ! -d "$PROJECT_DIR/.git" ]; then
  echo "Не найдена Git-папка проекта: $PROJECT_DIR"
  exit 1
fi

mkdir -p "$AGENT_DIR" "$SUPPORT_DIR/logs"

# Embed the exact project path so launchd does not depend on Terminal's cwd.
{
  printf '#!/bin/bash\nset -u\nPROJECT_DIR=%q\n' "$PROJECT_DIR"
  cat <<'SCRIPT'
LOG_DIR="$HOME/Library/Application Support/FloorMaster/logs"
mkdir -p "$LOG_DIR"
exec >> "$LOG_DIR/auto-update.log" 2>&1
echo "---- $(date) ----"
if [ ! -d "$PROJECT_DIR/.git" ]; then
  echo "Project Git directory not found: $PROJECT_DIR"
  exit 0
fi
if [ -n "$(git -C "$PROJECT_DIR" status --porcelain --untracked-files=no)" ]; then
  echo "Skipped: tracked local changes detected; refusing to overwrite local work."
  exit 0
fi
BRANCH="$(git -C "$PROJECT_DIR" symbolic-ref --quiet --short HEAD || true)"
if [ -z "$BRANCH" ]; then echo "Skipped: detached HEAD; refusing to guess the update branch."; exit 0; fi
UPSTREAM="$(git -C "$PROJECT_DIR" rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)"
if [ -z "$UPSTREAM" ]; then echo "Skipped: branch $BRANCH has no configured upstream."; exit 0; fi
echo "Updating branch $BRANCH from $UPSTREAM"
git -C "$PROJECT_DIR" pull --ff-only || echo "Update failed; will retry on next run."
SCRIPT
} > "$UPDATER"
chmod 700 "$UPDATER"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$UPDATER</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$PROJECT_DIR</string>
  <key>RunAtLoad</key>
  <true/>
  <key>StartInterval</key>
  <integer>30</integer>
  <key>StandardOutPath</key>
  <string>$SUPPORT_DIR/logs/launchd.out.log</string>
  <key>StandardErrorPath</key>
  <string>$SUPPORT_DIR/logs/launchd.err.log</string>
</dict>
</plist>
PLIST

plutil -lint "$PLIST"
/bin/launchctl bootout "gui/$(id -u)/$LABEL" >/dev/null 2>&1 || true
/bin/launchctl bootstrap "gui/$(id -u)" "$PLIST"
/bin/launchctl kickstart -k "gui/$(id -u)/$LABEL"

echo ""
echo "Автообновление FloorMaster настроено."
echo "Проверка GitHub выполняется каждые 30 секунд."
echo "Проект: $PROJECT_DIR"
echo "Лог: $SUPPORT_DIR/logs/auto-update.log"
echo "Локальные изменения отслеживаемых файлов не перезаписываются."
