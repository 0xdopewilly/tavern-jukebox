#!/usr/bin/env bash
# Usage: NET=local|onyx|mainnet scripts/addpkg.sh <pkgpath> <dir>
# Deploys a package with the jukebox deployer key (the same key on every network).
set -euo pipefail
cd "$(dirname "$0")/.."
source .dev/deployer.env
GK=${GNOKEY:-$HOME/.gnotools/gopath-mainnet/bin/gnokey}
NET=${NET:-local}
case "$NET" in
  local) REMOTE=127.0.0.1:26657; CHAIN=dev ;;
  onyx)  REMOTE=https://rpc.onyx.testnets.gno.land:443; CHAIN=onyx-1 ;;
  # Mainnet charges 1 ugnot per 1,000 gas; the storage deposit is capped, not spent.
  mainnet) REMOTE=https://rpc.gno.land:443; CHAIN=gnoland-1; : "${GASFEE:=150000ugnot}" "${DEPOSIT:=20000000ugnot}" ;;
  *) echo "unknown NET $NET"; exit 1 ;;
esac
printf '%s\n' "$JUKEBOX_KEYBASE_PASSWORD" | "$GK" maketx addpkg -pkgpath "$1" -pkgdir "$2" \
  -gas-fee ${GASFEE:-10000000ugnot} -gas-wanted ${GASWANTED:-100000000} -max-deposit ${DEPOSIT:-100000000ugnot} \
  -broadcast -chainid "$CHAIN" -remote "$REMOTE" -home "$GNOKEY_HOME" -insecure-password-stdin "${KEY:-jukebox-deployer}"
