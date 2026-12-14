#!/usr/bin/env bash
# Usage: scripts/mainnet.sh
# Writes the mainnet copy of the package and realm to .dev/mainnet and tests it.
# On gno.land mainnet a package lives under its deployer's address, and the
# hackathon asks for the same key that deployed on Onyx, so only the paths
# change: the code is the code that runs on Onyx.
set -euo pipefail
cd "$(dirname "$0")/.."
ADDR=g1ydmspz5zf5pntusfym3zkdlfw3jz2zhelapxat
P=gno.land/p/$ADDR/tune
R=gno.land/r/$ADDR/jukebox
OUT=.dev/mainnet
rm -rf "$OUT" && mkdir -p "$OUT/p" "$OUT/r"
cp gno/gnowork.toml "$OUT/"
cp -r gno/p/tune "$OUT/p/tune"
cp -r gno/r/jukebox "$OUT/r/jukebox"
find "$OUT" -type f \( -name '*.gno' -o -name 'gnomod.toml' \) -exec sed -i \
  -e "s#gno.land/p/nym-jukebox777/tune#$P#g" -e "s#gno.land/r/nym-jukebox777/jukebox/v2#$R#g" {} +
if grep -rn "nym-jukebox777" "$OUT"; then echo "an old path is left over" >&2; exit 1; fi
GNO=${GNO:-$HOME/.gnotools/gopath-mainnet/bin/gno}
(cd "$OUT" && "$GNO" test ./p/tune ./r/jukebox && "$GNO" lint ./p/tune ./r/jukebox)
echo "package: $P"
echo "realm:   $R"
