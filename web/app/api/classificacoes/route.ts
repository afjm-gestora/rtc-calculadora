import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca de classificações tributárias (cClassTrib) por código ou descrição.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  // remove caracteres que quebram o filtro do PostgREST
  const q = (searchParams.get("q") ?? "").trim().replace(/[,%()]/g, " ");
  const sb = supabaseServer();

  let query = sb
    .from("classificacao_tributaria")
    .select("cltr_cd, cltr_descricao, cltr_anexo, cltr_nomenclatura")
    .order("cltr_cd")
    .limit(40);

  if (q) {
    query = query.or(`cltr_cd.ilike.%${q}%,cltr_descricao.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ itens: data ?? [] });
}
