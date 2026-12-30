# ---------- Stage 1: build the jar ----------
FROM eclipse-temurin:25-jdk-alpine AS build

WORKDIR /build

# Maven wrapper and pom first: the dependency layer stays cached until pom.xml changes.
COPY mvnw pom.xml ./
COPY .mvn/ .mvn/
RUN ./mvnw -B -q dependency:go-offline

# Tests run in CI before the image is built (Testcontainers needs Docker, absent during a build).
COPY src/ src/
RUN ./mvnw -B -q -DskipTests package \
    && cp target/*.jar /build/app.jar

# ---------- Stage 2: a Java runtime with only the modules the app uses ----------
FROM eclipse-temurin:25-jdk-alpine AS jre

COPY --from=build /build/app.jar /tmp/app.jar

# jdeps lists the JDK modules the classes and libraries need; jlink assembles a JRE with only those.
RUN mkdir /tmp/app && cd /tmp/app && jar xf /tmp/app.jar \
    && jdeps --ignore-missing-deps -q --recursive --multi-release 25 --print-module-deps \
        --class-path 'BOOT-INF/lib/*' BOOT-INF/classes > /tmp/modules.txt \
    && jlink --add-modules "$(cat /tmp/modules.txt),jdk.management" \
        --strip-debug --no-man-pages --no-header-files --compress=zip-6 \
        --output /opt/jre

# ---------- Stage 3: runtime image ----------
FROM alpine:3.23 AS runtime

ENV JAVA_HOME=/opt/jre \
    PATH="/opt/jre/bin:$PATH"

RUN addgroup -S orders && adduser -S -G orders -H -s /sbin/nologin orders

COPY --from=jre /opt/jre /opt/jre

WORKDIR /app

COPY --from=build /build/app.jar app.jar

USER orders

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=30s --retries=3 \
    CMD ["wget", "-qO-", "http://127.0.0.1:8080/actuator/health"]

ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
