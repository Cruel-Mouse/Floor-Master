#!/bin/bash
set -euo pipefail

PROJECT_DIR="$HOME/Downloads/FloorMaster-Web"
AGENT_DIR="$HOME/Library/LaunchAgents"
SUPPORT_DIR="$HOME/Library/Application Support/FloorMaster"
LABEL="com.cruelmouse.floormaster.autoupdate"
PLIST="$AGENT_DIR/$LABEL.plist"
UPDATER="$SUPPORT_DIR/auto-update.sh"

if [ ! -d "$PROJECT_DIR/.git" ]; then
  echo "Не найдена Git-папка: $PROJECT_DIR"
  echo "Проверь, что FloorMaster-Web находится в Downloads."
  exit 1
fi

mkdir -p "$AGENT_DIR" "$SUPPORT_DIR" "$SUPPORT_DIR/logs"

cat > "$UPDATER" <<'SCRIPT'
#!/bin/bash
set -u
PROJECT_DIR="$HOME/Downloads/FloorMaster-Web"
LOG_DIR="$HOME/Library/Application Support/FloorMaster/logs"
mkdir -p "$LOG_DIR"
exec >> "$LOG_DIR/auto-update.log" 2>&1
echo "---- $(date) ----"
if [ ! -d "$PROJECT_DIR/.git" ]; then
  echo "Project Git directory not found."
  exit 0
fi
if [ -n "$(git -C "$PROJECT_DIR" status --porcelain)" ]; then
  echo "Skipped: local working tree has changes; refusing to overwrite local work."
  exit 0
fi
git -C "$PROJECT_DIR" pull --ff-only origin main || echo "Update failed; will retry on next run."
SCRIPT
chmod 700 "$UPDATER"

cat > "$PLIST" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.cruelmouse.floormaster.autoupdate</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>-lc</string>
    <string>"$HOME/Library/Application Support/FloorMaster/auto-update.sh"</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>StartInterval</key>
  <integer>60</integer>
  <key>StandardOutPath</key>
  <string>/tmp/floormaster-autoupdate.out</string>
  <key>StandardErrorPath</key>
  <string>/tmp/floormaster-autoupdate.err</string>
</dict>
</plist>
PLIST

/bin/launchctl bootout "gui/$(id -u)" "$PLIST" >/dev/null 2>&1 || true
/bin/launchctl bootstrap "gui/$(id -u)" "$PLIST"
/bin/launchctl kickstart -k "gui/$(id -u)/$LABEL"

echo ""
echo "Автообновление FloorMaster включено."
echo "Проверка GitHub выполняется раз в 60 секунд."
echo "Лог: $SUPPORT_DIR/logs/auto-update.log"
echo "Если в проекте есть незакоммиченные изменения, обновление пропускается."
