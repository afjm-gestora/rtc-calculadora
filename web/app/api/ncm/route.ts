import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca de NCM (mercadoria) por código ou descrição. Retorna apenas NCM
// completo (8 dígitos), que é o exigido pelo motor.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/[,%()]/g, " ");
  if (!q) return NextResponse.json({ itens: [] });

  const sb = supabaseServer();
  const { data, error } = await sb
    .from("ncm")
    .select("ncm_cd, ncm_descricao")
    .or(`ncm_cd.ilike.%${q}%,ncm_descricao.ilike.%${q}%`)
    .limit(60);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const itens = (data ?? [])
    .filter((n: any) => String(n.ncm_cd).length === 8)
    .slice(0, 20);
  return NextResponse.json({ itens });
}
