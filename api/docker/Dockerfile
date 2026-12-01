# Multi-stage build for poente-api.
# Build context = api/ directory:
#   docker build -f docker/Dockerfile -t poente-api .

FROM eclipse-temurin:25-jdk-ubi10-minimal AS build
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn/ .mvn/
RUN chmod +x mvnw && ./mvnw -ntp -B dependency:go-offline
COPY src/ src/
RUN ./mvnw -ntp -B -DskipTests clean package \
    && mv target/*.jar target/poente-api.jar \
    && java -Djarmode=tools -jar target/poente-api.jar extract --destination /workspace/extracted

FROM eclipse-temurin:25-jre-ubi10-minimal

ENV TZ=America/Sao_Paulo

WORKDIR /app
COPY --from=build /workspace/extracted/lib/ /app/lib/
COPY --from=build /workspace/extracted/poente-api.jar /app/poente-api.jar
COPY docker/app.sh /app/app.sh

# Train the Java 25 AOT cache offline (no database during build) to cut cold-start time roughly in half.
RUN java -XX:+UseG1GC -XX:+UseStringDeduplication \
    -XX:AOTCacheOutput=/app/app.aot \
    -Dspring.context.exit=onRefresh \
    -jar /app/poente-api.jar \
    --spring.flyway.enabled=false \
    --spring.jpa.hibernate.ddl-auto=none \
    --spring.jpa.database=POSTGRESQL \
    --spring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
    --spring.datasource.hikari.initialization-fail-timeout=-1 \
    --server.port=0

RUN chmod +x /app/app.sh \
    && chown -R 1000:1000 /app
USER 1000

ENV JAVA_OPTS="-XX:+UseG1GC -XX:+UseStringDeduplication -XX:MaxRAMPercentage=75"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://127.0.0.1:${PORT:-${SERVER_PORT:-8080}}/actuator/health || exit 1

CMD ["/app/app.sh"]
