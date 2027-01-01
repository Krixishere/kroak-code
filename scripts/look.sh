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
for part in start build settings tip folded; do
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
# The switches, sliders, rows and lists are the system's own, so the mouse of the Mac has to press them.
swiftc -o /tmp/press scripts/press.swift
ask() { : > /tmp/asked; before=$(grep -c "drive:" pictures/log.txt || true); node tests/tour.mjs "$1" "$RANDOM" > "$KROAK_DRIVE"; for i in $(seq 20); do sleep 0.5; [ "$(grep -c "drive:" pictures/log.txt || true)" -gt "$before" ] && break; done; grep "drive:" pictures/log.txt | tail -1; }
for page in settings chat; do
  node tests/tour.mjs $page > "$KROAK_DRIVE"
  sleep 7
  ask where; sleep 1; at=$(ask where)
  echo "$at"
  for kind in row slider switch list; do
    spot=$(python3 - "$at" "$kind" <<'PY'
import json, re, sys
said = sys.argv[1].split("drive: ", 1)[-1]
said = json.loads(said)
at = (json.loads(said) if isinstance(said, str) else said).get(sys.argv[2])
if at:
    x = 120 + at["x"]
    a, b = {"row": (x + 30, x + at["w"] / 2), "slider": (x + at["w"] / 2, x + at["w"] * 0.7), "switch": (x + 12, x + at["w"] - 16), "list": (x + 30, x + 30)}[sys.argv[2]]
    print(a, 90 + at["y"], b)
PY
)
    [ -n "$spot" ] || continue
    if [ $kind = list ]; then
      /tmp/press $spot 0
      sleep 1
    else
      /tmp/press $spot 3 &
      pressing=$!
      sleep 2.4
    fi
    screencapture -x -R 60,40,1400,920 "pictures/$page-$kind.png" || true
    [ $kind = list ] && osascript -e 'tell application "System Events" to key code 53'
    [ -z "${pressing:-}" ] || wait "$pressing" || true
    pressing=
    sleep 2
    ask said
  done
  screencapture -x -R 60,40,1400,920 "pictures/$page-after.png" || true
done
for part in models page liquid frozen account new; do
  node tests/tour.mjs "$part" > "$KROAK_DRIVE"
  sleep 7
  screencapture -x -R 60,40,1400,920 "pictures/$part.png" || true
done
kill -0 $now
kill $now
cat pictures/log.txt
