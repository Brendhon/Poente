#!/bin/sh
set -e

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"; }

log "Starting poente-api..."
log "Java: $(java -version 2>&1 | head -n 1)"

if [ -n "${PORT:-}" ]; then
    export SERVER_PORT="$PORT"
fi
if [ -z "${JAVA_OPTS:-}" ]; then
    JAVA_OPTS="-XX:+UseG1GC -XX:+UseStringDeduplication -XX:MaxRAMPercentage=75"
fi
case " $JAVA_OPTS " in
    *" -XX:AOTCache="*) ;;
    *)
        if [ -f /app/app.aot ]; then
            JAVA_OPTS="$JAVA_OPTS -XX:AOTCache=/app/app.aot"
        fi
        ;;
esac
log "JAVA_OPTS: $JAVA_OPTS"
log "Port: ${PORT:-${SERVER_PORT:-8080}} | DB_HOST: ${DB_HOST:-localhost}"

# shellcheck disable=SC2086
exec java $JAVA_OPTS -jar /app/poente-api.jar
