import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca por linguagem natural: a IA interpreta a descrição e escolhe os
// cClassTrib mais prováveis APENAS entre os códigos da lista oficial.
// Depois, filtramos a resposta para descartar qualquer código inexistente.
export async function POST(req: Request) {
  const { q } = await req.json();
  const termo = String(q ?? "").trim();
  const sb = supabaseServer();

  const { data: lista, error } = await sb
    .from("classificacao_tributaria")
    .select("cltr_cd, cltr_descricao, cltr_anexo, cltr_nomenclatura")
    .limit(2000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const mapa = new Map((lista ?? []).map((c: any) => [String(c.cltr_cd), c]));

  function porTexto() {
    const t = termo.toLowerCase();
    return (lista ?? [])
      .filter(
        (c: any) =>
          String(c.cltr_cd).includes(t) ||
          (c.cltr_descricao ?? "").toLowerCase().includes(t)
      )
      .slice(0, 10);
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!termo) return NextResponse.json({ itens: [], modo: "vazio" });
  if (!key) {
    return NextResponse.json({
      itens: porTexto(),
      modo: "texto",
      erroIa: "ANTHROPIC_API_KEY não está configurada na Vercel (ou faltou Redeploy).",
    });
  }

  const catalogo = (lista ?? [])
    .map((c: any) => `${c.cltr_cd}\t${c.cltr_descricao}`)
    .join("\n");

  const system =
    "Você ajuda a classificar operações na Reforma Tributária do Consumo (LC 214/2025). " +
    "Receberá a descrição de uma operação e a LISTA OFICIAL de classificações (cClassTrib<TAB>descrição). " +
    "Retorne os 5 códigos mais prováveis, do mais ao menos provável. " +
    "Use EXCLUSIVAMENTE códigos presentes na lista; nunca invente um código. " +
    'Responda SOMENTE um JSON: [{"cClassTrib":"...","motivo":"..."}].';

  const user = `Descrição da operação: "${termo}"\n\nLISTA OFICIAL:\n${catalogo}`;

  try {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-haiku-5-5",
        max_tokens: 2048,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    const raw = await resp.text();
    if (!resp.ok) {
      return NextResponse.json({
        itens: porTexto(),
        modo: "erro-ia",
        erroIa: `HTTP ${resp.status}: ${raw.slice(0, 400) || "(corpo vazio)"}`,
      });
    }
    let j: any;
    try {
      j = JSON.parse(raw);
    } catch {
      return NextResponse.json({
        itens: porTexto(),
        modo: "erro-ia",
        erroIa: `Resposta não-JSON (status ${resp.status}, ${raw.length} bytes): ${raw.slice(0, 300) || "(vazio)"}`,
      });
    }
    // o modelo pode responder com bloco "thinking" antes do "text": pegamos o de texto
    const blocoTexto = (j?.content ?? []).find((b: any) => b?.type === "text");
    const txt = (blocoTexto?.text ?? "").replace(/```json|```/g, "").trim();
    if (!txt) {
      return NextResponse.json({
        itens: porTexto(),
        modo: "erro-ia",
        erroIa: `IA retornou vazio. Resposta: ${JSON.stringify(j).slice(0, 400)}`,
      });
    }
    let codigos: { cClassTrib: string; motivo: string }[];
    try {
      codigos = JSON.parse(txt);
    } catch {
      return NextResponse.json({
        itens: porTexto(),
        modo: "erro-ia",
        erroIa: `JSON do modelo inválido: ${txt.slice(0, 300)}`,
      });
    }

    // anti-alucinação: só códigos que existem na lista oficial
    const itens = codigos
      .filter((c) => mapa.has(String(c.cClassTrib)))
      .map((c) => ({ ...(mapa.get(String(c.cClassTrib)) as any), motivo: c.motivo }));

    return NextResponse.json({ itens, modo: "ia" });
  } catch (e: any) {
    return NextResponse.json({ itens: porTexto(), modo: "erro-ia", erroIa: "fetch falhou: " + String(e) });
  }
}
