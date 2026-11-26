#!/bin/bash
# Builds the poente-web Docker image.
#
#   web/docker/scripts/build.sh [tag] [--no-cache]
#
# Without a tag, reads "version" from web/package.json. Runs from any directory.

set -euo pipefail

WEB_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPOSITORY="poente-web"

TAG=""
NO_CACHE=""
for arg in "$@"; do
    case "$arg" in
        --no-cache) NO_CACHE="--no-cache" ;;
        -h|--help) sed -n '2,6p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) TAG="$arg" ;;
    esac
done

if [ -z "$TAG" ]; then
    TAG="$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$WEB_ROOT/package.json")"
fi
if [ -z "$TAG" ]; then
    echo "Could not read version from web/package.json; pass a tag explicitly." >&2
    exit 1
fi

IMAGE="$REPOSITORY:$TAG"
echo "Building $IMAGE"
# shellcheck disable=SC2086
docker build $NO_CACHE -f "$WEB_ROOT/docker/Dockerfile" -t "$IMAGE" "$WEB_ROOT"
echo "Built $IMAGE"
