#!/usr/bin/env bash
# One command for the whole quality report: ./test/run.sh  (about 5 minutes)
set -e
cd "$(dirname "$0")/.."
node build.mjs
mkdir -p test/out
node test/harness/static.mjs 500
python3 test/harness/play.py 4
python3 test/harness/rival.py 32
python3 test/harness/tech.py
python3 test/harness/look.py
python3 test/harness/report.py
echo "Report: test/out/report.html"
