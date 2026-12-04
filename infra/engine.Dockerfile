FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
RUN git clone --depth 1 https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git .
RUN mkdir -p ./calculadora/db
RUN mvn -q flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --batch-mode
RUN mvn -q clean package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/target/api-regime-geral.jar app.jar
COPY --from=build /app/calculadora ./calculadora
EXPOSE 8080
ENTRYPOINT ["sh","-c","java -Dspring.profiles.active=offline -Dserver.port=${PORT:-8080} -jar app.jar"]
