import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const semCache = { "Cache-Control": "no-store, max-age=0" };

// /api/ncm              -> busca de NCM por nome/código (função buscar_ncm)
// /api/ncm?modo=mestra  -> tabela mestra paginada (função mestra_lista)
// Toda a lógica (busca sem acento, vinculação, filtros) está nas funções SQL.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const modo = searchParams.get("modo");
  const sb = supabaseServer();

  if (modo === "mestra") {
    const q = (searchParams.get("q") ?? "").trim();
    const filtro = searchParams.get("filtro") ?? "todos";
    const pagina = Math.max(1, parseInt(searchParams.get("pagina") ?? "1", 10) || 1);
    const limite = 50;
    const { data, error } = await sb.rpc("mestra_lista", {
      q,
      filtro,
      limite,
      deslocamento: (pagina - 1) * limite,
    });
    if (error)
      return NextResponse.json({ error: error.message }, { status: 500, headers: semCache });
    const itens = data ?? [];
    const total = itens.length > 0 ? Number(itens[0].total) : 0;
    return NextResponse.json({ itens, total, pagina, limite }, { headers: semCache });
  }

  const q = (searchParams.get("q") ?? "").trim();
  const dataDia = (searchParams.get("data") ?? "2027-01-01").slice(0, 10);
  if (!q) return NextResponse.json({ itens: [] }, { headers: semCache });
  const { data, error } = await sb.rpc("buscar_ncm", { q, data_dia: dataDia });
  if (error)
    return NextResponse.json({ error: error.message }, { status: 500, headers: semCache });
  return NextResponse.json({ itens: data ?? [] }, { headers: semCache });
}
