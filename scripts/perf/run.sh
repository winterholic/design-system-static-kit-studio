#!/bin/sh
# 사용: scripts/perf/run.sh <label> <outdir>  (서버가 127.0.0.1:3100 에 떠 있어야 한다)
cd "$(dirname "$0")/../.." || exit 1
node scripts/perf/measure.mjs http://127.0.0.1:3100 "$1" 3 2>/dev/null | tail -1 > "$2/m-$1.json"
THROTTLE=40,1500,4 node scripts/perf/measure.mjs http://127.0.0.1:3100 "$1-throttled" 3 2>/dev/null | tail -1 > "$2/m-$1-thr.json"
