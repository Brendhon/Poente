#!/bin/bash
# Builds the poente-api Docker image.
#
#   api/docker/scripts/build.sh [tag] [--no-cache]
#
# Without a tag, reads the project version from api/pom.xml anchored on <artifactId>poente-api</artifactId>.

set -euo pipefail

API_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPOSITORY="poente-api"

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
    TAG="$(awk '/<artifactId>poente-api<\/artifactId>/{found=1; next} found && /<version>/{gsub(/.*<version>|<\/version>.*/, ""); print; exit}' "$API_ROOT/pom.xml")"
fi
if [ -z "$TAG" ]; then
    echo "Could not read version from api/pom.xml; pass a tag explicitly." >&2
    exit 1
fi

IMAGE="$REPOSITORY:$TAG"
echo "Building $IMAGE"
# shellcheck disable=SC2086
docker build $NO_CACHE -f "$API_ROOT/docker/Dockerfile" -t "$IMAGE" "$API_ROOT"
echo "Built $IMAGE"
