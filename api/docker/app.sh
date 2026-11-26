#!/bin/sh
set -e

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

log "Starting poente-api..."
log "Java: $(java -version 2>&1 | head -n 1)"

if [ -z "${JAVA_OPTS:-}" ]; then
    JAVA_OPTS="-XX:+UseG1GC -XX:+UseStringDeduplication"
fi
log "JAVA_OPTS: $JAVA_OPTS"
log "Port: ${SERVER_PORT:-8080} | DB_HOST: ${DB_HOST:-localhost}"

# shellcheck disable=SC2086
exec java $JAVA_OPTS -jar /app/poente-api.jar
