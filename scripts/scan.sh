#!/usr/bin/env bash
# ClamAV looks at every file in a folder, packed and unpacked, and what it says goes into a small report: scan.sh <folder> <report>
# It first has to find the test virus every scanner knows.
set -euo pipefail
folder=$1
report=$2
work=$(mktemp -d)
# Anything too large or too deep to be read whole counts as found.
look() { clamscan --recursive --infected --alert-exceeds-max=yes --max-filesize=1000M --max-scansize=4000M --max-files=200000 --max-recursion=60 --max-scantime=0 "$@"; }

printf '%s%s' 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-' 'ANTIVIRUS-TEST-FILE!$H+H*' > "$work/test-virus"
said=0
look --no-summary "$work/test-virus" || said=$?
# 0: nothing found, 1: something found, 2: it couldn't look.
if [ "$said" != 1 ]; then
  echo "ClamAV didn't find the test virus, so it can't be trusted here."
  exit 1
fi

mkdir "$work/inside"
for f in "$folder"/*; do
  to="$work/inside/$(basename "$f")"
  mkdir "$to"
  case "$f" in
    *.exe | *.dmg) 7z x -y -bso0 -bsp0 -o"$to" "$f" || echo "Not all of it was unpacked, which can be the link to Applications: $(basename "$f")" ;;
    *.tar.gz) tar -xzf "$f" -C "$to" ;;
  esac
done
echo "Unpacked: $(find "$work/inside" -type f | wc -l) files"
look "$folder" "$work/inside"

# "ClamAV 1.4.3/27800/Tue Dec 30 …": the engine, then the number of its signatures.
IFS=/ read -r engine signatures _ <<< "$(clamscan --version)"
export ENGINE=${engine#ClamAV } SIGNATURES=$signatures
node -e '
const fs = require("fs"), path = require("path"), { createHash } = require("crypto");
const [folder, report] = process.argv.slice(1);
const files = Object.fromEntries(fs.readdirSync(folder).sort().map((f) => [f, createHash("sha256").update(fs.readFileSync(path.join(folder, f))).digest("hex")]));
fs.writeFileSync(report, JSON.stringify({ by: "ClamAV", engine: process.env.ENGINE, signatures: process.env.SIGNATURES, at: new Date().toISOString().slice(0, 19) + "Z", found: 0, files }, null, 2));
' "$folder" "$report"
cat "$report"
