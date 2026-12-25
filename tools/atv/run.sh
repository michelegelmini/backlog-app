#!/bin/sh
# Compila ed esegue la prova di native/App/AppleTV (macOS con Xcode). Uso: tools/atv/run.sh [host porta]
set -e
D=$(cd "$(dirname "$0")/../.." && pwd)
A="$D/native/App/AppleTV"
swiftc -O "$A/BigUInt.swift" "$A/Opack.swift" "$A/HAPCrypto.swift" "$A/Companion.swift" "$D/tools/atv/main.swift" -o /tmp/atv-test
/tmp/atv-test "$@"
