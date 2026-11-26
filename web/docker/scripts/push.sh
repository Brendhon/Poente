#!/bin/bash
# Pushes an already built poente-web image to a registry namespace.
#
#   web/docker/scripts/push.sh <namespace> [tag]
#
# Publishes <namespace>/poente-web:<tag>; without a tag, reads "version" from web/package.json.
# Authenticates with DOCKER_USERNAME and DOCKER_TOKEN when both are set, otherwise reuses the
# active `docker login` session. Never prompts interactively.

set -euo pipefail

WEB_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
REPOSITORY="poente-web"

NAMESPACE="${1:-}"
TAG="${2:-}"
if [ "$NAMESPACE" = "-h" ] || [ "$NAMESPACE" = "--help" ]; then
    sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
fi
if [ -z "$NAMESPACE" ]; then
    sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//' >&2
    exit 1
fi

if [ -z "$TAG" ]; then
    TAG="$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$WEB_ROOT/package.json")"
fi
if [ -z "$TAG" ]; then
    echo "Could not read version from web/package.json; pass a tag explicitly." >&2
    exit 1
fi

LOCAL="$REPOSITORY:$TAG"
REMOTE="$NAMESPACE/$REPOSITORY:$TAG"

if ! docker image inspect "$LOCAL" >/dev/null 2>&1; then
    echo "$LOCAL does not exist locally; run web/docker/scripts/build.sh first." >&2
    exit 1
fi

if [ -n "${DOCKER_USERNAME:-}" ] && [ -n "${DOCKER_TOKEN:-}" ]; then
    echo "$DOCKER_TOKEN" | docker login --username "$DOCKER_USERNAME" --password-stdin
fi

docker tag "$LOCAL" "$REMOTE"
docker push "$REMOTE"
echo "Pushed $REMOTE"
