FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
RUN git clone --depth 1 https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional.git .
RUN git clone --depth 1 https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git /tmp/regular \
    && cp -r /tmp/regular/flyway ./flyway
RUN mkdir -p ./calculadora/db
RUN mvn -q flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --batch-mode
RUN mvn -q clean package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/target/api-simples-nacional.jar app.jar
COPY --from=build /app/calculadora ./calculadora
EXPOSE 8082
ENTRYPOINT ["sh","-c","java -Dspring.profiles.active=offline -Dserver.port=${PORT:-8082} -jar app.jar"]
