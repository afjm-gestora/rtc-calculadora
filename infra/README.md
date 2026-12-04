# Motor oficial — implantação

O motor `calculadora-rtc-regime-regular` é Java/Spring Boot e **não roda na Vercel**.
Ele é publicado como contêiner (Dockerfile em `engine.Dockerfile`) num host que executa containers
— ex.: Google Cloud Run, Fly.io, Railway, Render ou um VPS.

Depois de publicado, a URL dele (ex.: https://motor.seu-dominio.com/api) vai na variável
`RTC_ENGINE_URL` do app na Vercel.

Endpoint principal: `POST /api/calculadora/regime-geral`.
