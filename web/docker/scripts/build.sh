#!/bin/bash
# Builds the poente-web Docker image.
#
#   VITE_APP_URL=https://poente.example.com VITE_API_BASE_URL=https://api.example.com VITE_GOOGLE_CLIENT_ID=... web/docker/scripts/build.sh [tag] [--no-cache]
#
# Requires VITE_APP_URL, VITE_API_BASE_URL, and VITE_GOOGLE_CLIENT_ID in the environment (baked at build time).
# Without a tag, reads "version" from web/package.json. Runs from any directory.

set -euo pipefail

WEB_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPOSITORY="poente-web"

TAG=""
NO_CACHE=""
for arg in "$@"; do
    case "$arg" in
        --no-cache) NO_CACHE="--no-cache" ;;
        -h|--help) sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
        *) TAG="$arg" ;;
    esac
done

if [ -z "${VITE_APP_URL:-}" ] || [ -z "${VITE_API_BASE_URL:-}" ] || [ -z "${VITE_GOOGLE_CLIENT_ID:-}" ]; then
    echo "VITE_APP_URL, VITE_API_BASE_URL, and VITE_GOOGLE_CLIENT_ID must be set in the environment." >&2
    exit 1
fi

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
docker build $NO_CACHE \
    --build-arg VITE_APP_URL \
    --build-arg VITE_API_BASE_URL \
    --build-arg VITE_GOOGLE_CLIENT_ID \
    -f "$WEB_ROOT/docker/Dockerfile" \
    -t "$IMAGE" \
    "$WEB_ROOT"
echo "Built $IMAGE"
