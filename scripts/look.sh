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
# The bar at the top, and what it opens. A click on a menu waits until the menu closes, so it goes on its own.
menu() { osascript -e 'tell application "System Events" to tell (first process whose unix id is '$now') to click menu bar item '"$1"' of menu bar 1' & sleep 4; }
osascript -e 'tell application "System Events" to tell (first process whose unix id is '$now') to get name of every menu item of menu 1 of every menu bar item of menu bar 1' | tee pictures/menus.txt || true
# By number: a build that isn't packed goes by the name of its file. 1 is the apple.
for n in 2 5 7; do
  menu $n
  screencapture -x -R 0,0,1100,560 "pictures/menu-$n.png" || true
  osascript -e 'tell application "System Events" to key code 53' || true
  sleep 1
done
osascript -e 'tell application "System Events" to tell (first process whose unix id is '$now') to click menu item "About Kroak Code" of menu 1 of menu bar item 2 of menu bar 1' || true
sleep 4
screencapture -x -R 60,40,1400,920 pictures/about.png || true
for part in models page liquid frozen chat drops account new; do
  node tests/tour.mjs "$part" > "$KROAK_DRIVE"
  sleep 7
  screencapture -x -R 60,40,1400,920 "pictures/$part.png" || true
done
kill -0 $now
kill $now
cat pictures/log.txt
