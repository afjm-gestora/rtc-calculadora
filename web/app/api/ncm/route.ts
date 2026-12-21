import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca de NCM (mercadoria) por nome ou código.
//
// A lógica (busca no nível-pai e retorno das folhas de 8 dígitos vigentes) e a
// insensibilidade a acento ("sabao" = "sabão") ficam na função SQL buscar_ncm,
// no Postgres (usa a extensão unaccent). Ver fase1_migracao.sql.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  const dataDia = (searchParams.get("data") ?? "2027-01-01").slice(0, 10);
  if (!q) return NextResponse.json({ itens: [] });

  const sb = supabaseServer();
  const { data, error } = await sb.rpc("buscar_ncm", { q, data_dia: dataDia });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ itens: data ?? [] });
}
