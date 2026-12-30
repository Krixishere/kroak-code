#!/bin/bash
# Starts the app out of its .dmg on a Mac of GitHub's, takes pictures and says what memory it needs.
set -euo pipefail
mkdir -p pictures
sw_vers
hdiutil attach "$1" -nobrowse -mountpoint /tmp/kroak-dmg > /dev/null
cp -R /tmp/kroak-dmg/*.app /tmp/
hdiutil detach /tmp/kroak-dmg > /dev/null
app="/tmp/Kroak Code.app"
bin="$app/Contents/MacOS/kroak-code"
codesign --verify --deep --strict "$app"
codesign -d --entitlements - "$app" 2>&1 | grep audio-input
lipo -archs "$bin"
du -sh "$app"

KROAK_MACOS=14 "$bin" &
old=$!
sleep 4
kill -0 $old # The message waits for its button.
screencapture -x pictures/too-old.png || true
kill $old
wait $old 2> /dev/null || true

KROAK_LOG=1 "$bin" 2> pictures/log.txt &
now=$!
sleep 12
kill -0 $now
screencapture -x pictures/start.png || true
echo "Memory (footprint):"
for p in $now $(pgrep -f com.apple.WebKit || true); do
  ps -o comm= -p "$p" | sed 's|.*/||'
  footprint "$p" 2> /dev/null | grep -m1 -i footprint || true
done | tee pictures/memory.txt
osascript -e 'tell application "System Events" to set frontmost of (first process whose unix id is '$now') to true' -e 'tell application "System Events" to keystroke "," using command down' || true
sleep 2
screencapture -x pictures/settings.png || true
kill -0 $now
kill $now
cat pictures/log.txt
