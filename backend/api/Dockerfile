# ── Stage 1: Build ────────────────────────────────────────────────────────
# Use the official Maven image which bundles both Maven and the JDK.
# The previous image (eclipse-temurin:21-jdk-alpine) did not include Maven,
# which would cause the build to fail with "mvn: not found".
FROM maven:3.9.6-eclipse-temurin-21-alpine AS builder

WORKDIR /build

# Copy the POM first so Maven can download dependencies as a cached layer.
# This layer is only invalidated when pom.xml changes, not on source changes.
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 \
    mvn dependency:go-offline -B --no-transfer-progress

COPY src ./src
RUN --mount=type=cache,target=/root/.m2 \
    mvn clean package -DskipTests --no-transfer-progress

# ── Stage 2: Runtime ──────────────────────────────────────────────────────
# Slim JRE-only image — the JDK and Maven are not needed at runtime.
FROM eclipse-temurin:21-jre-alpine

WORKDIR /app

RUN addgroup -S app && adduser -S app -G app
USER app

COPY --from=builder /build/target/*.jar app.jar

EXPOSE 8080

ENTRYPOINT ["java", "-XX:+UseContainerSupport", "-XX:MaxRAMPercentage=75.0", "-jar", "app.jar"]
