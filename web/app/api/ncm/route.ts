import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca de NCM (mercadoria) por código ou descrição. Retorna apenas NCM
// completo (8 dígitos) e VIGENTE na data da operação (como exige o motor).
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/[,%()]/g, " ");
  const dataDia = (searchParams.get("data") ?? "2027-01-01").slice(0, 10);
  if (!q) return NextResponse.json({ itens: [] });

  const sb = supabaseServer();
  const { data, error } = await sb
    .from("ncm")
    .select("ncm_cd, ncm_descricao, ncm_inicio_vigencia, ncm_fim_vigencia")
    .or(`ncm_cd.ilike.%${q}%,ncm_descricao.ilike.%${q}%`)
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const itens = (data ?? [])
    .filter((n: any) => String(n.ncm_cd).length === 8)
    .filter(
      (n: any) =>
        String(n.ncm_inicio_vigencia ?? "0000-01-01") <= dataDia &&
        String(n.ncm_fim_vigencia ?? "9999-12-31") >= dataDia
    )
    .slice(0, 20);
  return NextResponse.json({ itens });
}
