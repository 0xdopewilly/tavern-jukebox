#!/usr/bin/env bash
# Usage: NET=local|onyx|mainnet scripts/call.sh <Func> [-send 1000000ugnot] -- <arg> <arg> ...
# Signs with the jukebox deployer key (the same key on every network).
set -euo pipefail
cd "$(dirname "$0")/.."
source .dev/deployer.env
GK=${GNOKEY:-$HOME/.gnotools/gopath-mainnet/bin/gnokey}
NET=${NET:-local}
PKG=${PKG:-gno.land/r/nym-jukebox777/jukebox}
KEY=${KEY:-jukebox-deployer}
case "$NET" in
  local) REMOTE=127.0.0.1:26657; CHAIN=dev ;;
  onyx)  REMOTE=https://rpc.onyx.testnets.gno.land:443; CHAIN=onyx-1 ;;
  # Mainnet charges 1 ugnot per 1,000 gas.
  mainnet) REMOTE=https://rpc.gno.land:443; CHAIN=gnoland-1; : "${GASFEE:=60000ugnot}" ;;
  *) echo "unknown NET $NET"; exit 1 ;;
esac
FUNC=$1; shift
SEND=()
if [[ "${1:-}" == "-send" ]]; then SEND=(-send "$2"); shift 2; fi
[[ "${1:-}" == "--" ]] && shift
ARGS=()
for a in "$@"; do ARGS+=(-args "$a"); done
printf '%s\n' "$JUKEBOX_KEYBASE_PASSWORD" | "$GK" maketx call -pkgpath "$PKG" -func "$FUNC" "${SEND[@]}" "${ARGS[@]}" \
  -gas-fee ${GASFEE:-2000000ugnot} -gas-wanted ${GASWANTED:-30000000} -broadcast -chainid "$CHAIN" -remote "$REMOTE" \
  -home "$GNOKEY_HOME" -insecure-password-stdin "$KEY"
