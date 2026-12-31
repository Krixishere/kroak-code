#!/bin/bash
# Pictures of the app on a Mac, over a desktop with colours: glass shows only what is behind it. The build is one for
# development, so that it asks the played servers of tests/fake.mjs and runs what tests/tour.mjs hands it.
set -euo pipefail
mkdir -p pictures
sw_vers
defaults write com.apple.universalaccess reduceTransparency -bool false || sudo defaults write com.apple.universalaccess reduceTransparency -bool false || true
defaults write com.apple.universalaccess reduceMotion -bool false || sudo defaults write com.apple.universalaccess reduceMotion -bool false || true
echo "Reduced transparency: $(defaults read com.apple.universalaccess reduceTransparency 2> /dev/null || echo unset)"
python3 scripts/wall.py /tmp/wall.png
osascript -e 'tell application "System Events" to tell every desktop to set picture to "/tmp/wall.png"' || true
killall cfprefsd Dock ControlCenter 2> /dev/null || true

node tests/tour.mjs serve &
served=$!
trap 'kill $served 2> /dev/null || true' EXIT
export KROAK_FAKE=http://127.0.0.1:4999 KROAK_DRIVE=/tmp/drive.js KROAK_LOG=1
rm -f "$KROAK_DRIVE"
src-tauri/target/debug/kroak-code 2> pictures/log.txt &
now=$!
# A Mac without a graphics card takes its time.
for i in $(seq 30); do
  node tests/tour.mjs start $i > "$KROAK_DRIVE"
  sleep 3
  grep -q vibrancy pictures/log.txt && break
done
osascript -e 'tell application "System Events" to tell (first process whose unix id is '$now')' -e 'set frontmost to true' -e 'set position of window 1 to {120, 90}' -e 'end tell' || true
for part in start build settings held tip folded; do
  node tests/tour.mjs "$part" > "$KROAK_DRIVE"
  [ $part = build ] && sleep 20 || sleep 6
  [ $part = tip ] && sleep 5
  screencapture -x -R 60,40,1400,920 "pictures/$part.png" || screencapture -x "pictures/$part.png" || true
done
kill -0 $now
kill $now
cat pictures/log.txt
