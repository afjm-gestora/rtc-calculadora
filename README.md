# RTC Calculadora — CBS · IBS · Imposto Seletivo

Sistema de cálculo dos tributos da Reforma Tributária do Consumo (EC 132/2023, LC 214/2025, LC 227/2026),
ancorado no **motor oficial da Receita Federal** (código aberto, licença MIT).

## Arquitetura
- **web/** — aplicação Next.js (hospedada na Vercel): interface + API de orquestração.
- **supabase/** — banco Postgres: tabelas oficiais de referência, histórico e autenticação.
- **engine (infra/)** — motor oficial `calculadora-rtc-regime-regular` (Java/Spring Boot),
  rodando como contêiner num host próprio. Expõe `POST /api/calculadora/regime-geral`.

```
Navegador → Vercel (Next.js) → [Supabase: dados/historico] + [Motor oficial Java: calculo]
```

## Fontes oficiais
- Motor: https://github.com/ReceitaFederal/calculadora-rtc-regime-regular (MIT)
- Tabelas de referência: extraídas dos scripts Flyway do repositório oficial.

> Ferramenta de apoio. Não substitui o contador responsável, que valida e assina.
