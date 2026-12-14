#!/usr/bin/env bash
# Usage: NET=local|onyx|mainnet PKG=<realm path> scripts/seed.sh
# Presses the seven house records in order, so they get numbers 1 to 7.
# Record 3 is a remix of record 1. Same tunes as web/src/lib/demo.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
call() { GASWANTED=${GASWANTED:-40000000} scripts/call.sh "$@" | grep -E "^(GAS USED|OK!|--= Error|Data:)" || true; }
call Publish -- "Last Orders" "bpm=96;key=A;scale=minor;kick=x.....x...x.....x.....x...x.....;snare=....x.......x.......x.......x...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1-----1-4---5---1-----1-4---5---;lead=5-3-1---3-5-6-5-8-6-5-3-2---1---"
call Publish -- "Gnome Shuffle" "bpm=124;key=G;scale=penta;kick=x...x...x...x...x...x...x...x...;snare=....x.......x.......x.......x...;hat=..x...x...x...xx..x...x...x...xx;bass=1.1.5.5.6.6.5.4.1.1.5.5.6.6.5.4.;lead=1-2-3-5-6---5-3-2-1-2-3-1-------"
call Remix -- 1 "Last Orders (Closing Time)" "bpm=104;key=A;scale=minor;kick=x...x...x...x...x...x...x...x...;snare=....x.......x..x....x.......x..x;hat=xxx.xxx.xxx.xxx.xxx.xxx.xxx.xxx.;bass=1-1-1---4-4-5-5-1-1-1---4-4-5-5-;lead=5-3-1---3-5-6-5-8-6-5-3-2---1---"
call Publish -- "Cellar Door" "bpm=84;key=D;scale=dorian;kick=x.......x.x.....x.......x.x.....;snare=....X.......X.......X.......X...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1---1---3---4---1---1---3---4---;lead=........5-6-7-5-4---3---2---1---"
call Publish -- "Copper Kettle" "bpm=110;key=E;scale=minpenta;kick=x.....x.x.......x.....x.x.......;snare=....x.......x.......x.......x.x.;hat=..x...x...x...x...x...x...x...x.;bass=1-..1-..3-..4-5-1-..1-..5-4-3-2-;lead=6---5-3-4---3-1-3-4-5---6-8-6---"
call Publish -- "Lamp Oil" "bpm=92;key=F;scale=major;kick=x.......x.x.....x.......x.x.....;snare=....x.......x.......x.......x...;hat=x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.;bass=1---5---6---4---1---5---4---5---;lead=5---3-4-5-6-5---4-3-2---3-2-1---"
call Publish -- "Harbour Lights" "bpm=118;key=A#;scale=dorian;kick=x...x...x...x...x...x...x...x...;snare=....x.......x.......x.......x.xx;hat=..x...x...x...x...x...x...x...x.;bass=1.1.1.1.4.4.5.5.1.1.1.1.6.6.5.5.;lead=8-7-5---8-7-5-3-4---3---2-3-1---"
