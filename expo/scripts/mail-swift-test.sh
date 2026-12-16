#!/bin/sh
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
out=${TMPDIR:-/tmp}/login-mail-vectors
xcrun swiftc -O -parse-as-library "$here/modules/login-device/ios/Mail.swift" "$here/modules/login-device/ios/Tests/MailVectors.swift" -o "$out"
"$out" "$here/src/notify/vectors.json"
rm -f "$out"
