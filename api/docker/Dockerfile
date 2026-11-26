# Multi-stage build for poente-api.
# Build context = api/ directory:
#   docker build -f docker/Dockerfile -t poente-api .

FROM eclipse-temurin:25-jdk-ubi10-minimal AS build
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn/ .mvn/
RUN chmod +x mvnw && ./mvnw -ntp -B dependency:go-offline
COPY src/ src/
RUN ./mvnw -ntp -B -DskipTests clean package

FROM eclipse-temurin:25-jre-ubi10-minimal

ENV TZ=America/Sao_Paulo

WORKDIR /app
COPY --from=build /workspace/target/*.jar /app/poente-api.jar
COPY docker/app.sh /app/app.sh

RUN chmod +x /app/app.sh \
    && chown -R 1000:1000 /app
USER 1000

ENV JAVA_OPTS="-XX:+UseG1GC -XX:+UseStringDeduplication"

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://127.0.0.1:${SERVER_PORT:-8080}/actuator/health || exit 1

CMD ["/app/app.sh"]
