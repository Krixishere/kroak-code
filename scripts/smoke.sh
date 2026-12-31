#!/bin/bash
# Starts the app out of its .dmg on a Mac of GitHub's, takes pictures and says what memory it needs.
set -euo pipefail
mkdir -p pictures
sw_vers
# As somebody sees it who opens it: with the picture, the arrow and both icons in their places.
hdiutil attach "$1" > /dev/null
disk="/Volumes/Kroak Code"
ls -A "$disk" "$disk/.background"
test -f "$disk/.DS_Store" -a -f "$disk/.background/dmg.tiff" -a -L "$disk/Applications"
open "$disk"
sleep 4
screencapture -x pictures/dmg.png || true
hdiutil detach "$disk" -force > /dev/null
hdiutil attach "$1" -nobrowse -mountpoint /tmp/kroak-dmg > /dev/null
cp -R /tmp/kroak-dmg/*.app /tmp/
hdiutil detach /tmp/kroak-dmg > /dev/null
app="/tmp/Kroak Code.app"
bin="$app/Contents/MacOS/kroak-code"
codesign --verify --deep --strict "$app"
codesign -d --entitlements - "$app" 2>&1 | grep audio-input
lipo -archs "$bin"
du -sh "$app"

# GitHub's Macs show no transparency, and glass would be a flat grey there.
echo "Reduced transparency: $(defaults read com.apple.universalaccess reduceTransparency 2> /dev/null || echo unset)"
defaults write com.apple.universalaccess reduceTransparency -bool false || sudo defaults write com.apple.universalaccess reduceTransparency -bool false || true
echo "Now: $(defaults read com.apple.universalaccess reduceTransparency 2> /dev/null || echo unset)"
killall cfprefsd Dock ControlCenter 2> /dev/null || true
sleep 3

KROAK_MACOS=14 "$bin" &
old=$!
sleep 4
kill -0 $old # The message waits for its button.
screencapture -x pictures/too-old.png || true
kill $old
wait $old 2> /dev/null || true
# The system shows it for us and would leave it standing.
killall UserNotificationCenter 2> /dev/null || true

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
