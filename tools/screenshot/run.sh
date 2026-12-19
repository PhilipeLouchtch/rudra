#!/bin/bash
# Regenerates media/launcher.png: runs Rudra in a headless GNOME Shell inside
# a Fedora container, types a query and crops the screenshot around the
# launcher.
#
# Usage: tools/screenshot/run.sh [query]
#
# Needs docker or podman. Set EXTRA_CA_CERT to a PEM file if the build has to
# go through a TLS-intercepting proxy.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
query=${1:-te}
image=rudra-screenshot
engine=$(command -v podman || command -v docker)

ctx=$(mktemp -d)
out=$(mktemp -d)
trap 'rm -rf "$ctx" "$out"' EXIT

cp "$here/Containerfile" "$ctx/"
mkdir "$ctx/extra-ca"
if [ -n "${EXTRA_CA_CERT:-}" ]; then
    cp "$EXTRA_CA_CERT" "$ctx/extra-ca/extra-ca.crt"
fi

build_args=()
for var in HTTPS_PROXY https_proxy; do
    [ -n "${!var:-}" ] && build_args+=(--build-arg "$var=${!var}")
done
"$engine" build --network host "${build_args[@]}" -t "$image" -f "$ctx/Containerfile" "$ctx"

chmod 777 "$out"
"$engine" run --rm \
    -e RUDRA_SHOT_QUERY="$query" \
    -e RUDRA_SHOT_MONITOR=1600x1000 \
    -v "$repo:/src:ro" -v "$here:/tools:ro" -v "$out:/out" \
    "$image" bash -c '
        set -e
        mkdir -p /run/dbus && dbus-daemon --system --fork
        # GNOME Shell needs logind on the system bus; a mock is enough.
        python3 -m dbusmock --system --template logind > /out/logind.log 2>&1 &
        sleep 2
        su shot -w RUDRA_SHOT_QUERY,RUDRA_SHOT_MONITOR -c /tools/inside.sh
        python3 /tools/crop.py /out/full.png /out/box.json /out/launcher.png
    '

if [ -e "$out/error.txt" ] || [ ! -e "$out/launcher.png" ]; then
    cat "$out/error.txt" 2>/dev/null || true
    echo "Screenshot failed; GNOME Shell log:" >&2
    tail -n 40 "$out/shell.log" >&2
    exit 1
fi

cp "$out/launcher.png" "$repo/media/launcher.png"
echo "Wrote media/launcher.png"
