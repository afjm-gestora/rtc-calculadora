import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Tabela mestra: lista NCMs com benefício/redução, busca sem acento, filtros e
// paginação. Toda a lógica está na função SQL mestra_lista (ver fase2_migracao.sql).
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const filtro = searchParams.get("filtro") ?? "todos";
  const pagina = Math.max(1, parseInt(searchParams.get("pagina") ?? "1", 10) || 1);
  const limite = 50;

  const sb = supabaseServer();
  const { data, error } = await sb.rpc("mestra_lista", {
    q,
    filtro,
    limite,
    deslocamento: (pagina - 1) * limite,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const itens = data ?? [];
  const total = itens.length > 0 ? Number(itens[0].total) : 0;
  return NextResponse.json({ itens, total, pagina, limite });
}
