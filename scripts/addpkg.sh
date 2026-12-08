#!/usr/bin/env bash
# Usage: NET=local|onyx scripts/addpkg.sh <pkgpath> <dir>
# Deploys a package with the jukebox deployer key (testnet only).
set -euo pipefail
cd "$(dirname "$0")/.."
source .dev/deployer.env
GK=${GNOKEY:-$HOME/.gnotools/gopath-mainnet/bin/gnokey}
NET=${NET:-local}
case "$NET" in
  local) REMOTE=127.0.0.1:26657; CHAIN=dev ;;
  onyx)  REMOTE=https://rpc.onyx.testnets.gno.land:443; CHAIN=onyx-1 ;;
  *) echo "unknown NET $NET"; exit 1 ;;
esac
printf '%s\n' "$JUKEBOX_KEYBASE_PASSWORD" | "$GK" maketx addpkg -pkgpath "$1" -pkgdir "$2" \
  -gas-fee ${GASFEE:-10000000ugnot} -gas-wanted ${GASWANTED:-100000000} -max-deposit ${DEPOSIT:-100000000ugnot} \
  -broadcast -chainid "$CHAIN" -remote "$REMOTE" -home "$GNOKEY_HOME" -insecure-password-stdin "${KEY:-jukebox-deployer}"
