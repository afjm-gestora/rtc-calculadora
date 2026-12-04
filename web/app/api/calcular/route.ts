import { NextResponse } from "next/server";

// Proxy para o motor oficial (calculadora-rtc-regime-regular).
// Recebe a operação (OperacaoInput) e repassa ao motor Java.
export async function POST(req: Request) {
  const engine = process.env.RTC_ENGINE_URL;
  if (!engine) {
    return NextResponse.json({ error: "RTC_ENGINE_URL não configurada" }, { status: 500 });
  }
  const operacao = await req.json();
  const resp = await fetch(`${engine}/calculadora/regime-geral`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(operacao),
  });
  const data = await resp.json();
  return NextResponse.json(data, { status: resp.status });
}
