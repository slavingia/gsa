#!/bin/sh
set -eu

usage() {
  echo "Usage: make-csr.sh apple|google <fully.qualified.domain> <organization> [output folder outside the repository]" >&2
  exit 1
}

[ $# -ge 3 ] || usage
WHO=$1
DOMAIN=$2
ORG=$3
OUT=${4:-"$HOME/.reader-keys/$WHO"}
case "$WHO" in apple | google) ;; *) usage ;; esac

REPO=$(cd "$(dirname "$0")/../.." && pwd -P)
mkdir -p "$OUT"
chmod 700 "$OUT"
OUT_REAL=$(cd "$OUT" && pwd -P)
case "$OUT_REAL/" in
  "$REPO"/*)
    echo "Choose a folder outside the repository, so the private key cannot be committed." >&2
    exit 1
    ;;
esac

KEY="$OUT_REAL/$WHO-reader-key.pem"
CSR="$OUT_REAL/$WHO-reader.csr"
if [ -e "$KEY" ]; then
  echo "$KEY already exists. Move it away first; this script never overwrites a key." >&2
  exit 1
fi

umask 077
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out "$KEY"
openssl req -new -key "$KEY" -subj "/C=US/O=$ORG/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN" -out "$CSR"
openssl req -in "$CSR" -noout -verify -subject

echo
echo "Private key: $KEY (keep it; never upload it, never commit it)"
echo "CSR to submit: $CSR"
