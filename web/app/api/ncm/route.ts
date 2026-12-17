import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Busca de NCM (mercadoria) por código ou descrição.
//
// O motor exige NCM completo (8 dígitos) e vigente na data. Porém o nome
// comum do produto costuma estar na posição-PAI (ex.: "Capacetes" fica em
// 650610), e não na folha de 8 dígitos (ex.: 65061090 = "Outros"). Por isso
// a busca é feita em dois passos:
//   1) acha qualquer linha (qualquer nível) que case por código ou descrição;
//   2) retorna as folhas de 8 dígitos vigentes que estão SOB os códigos que
//      casaram (herdando a descrição do pai), além das folhas que casaram
//      diretamente.
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/[,%()]/g, " ");
  const dataDia = (searchParams.get("data") ?? "2027-01-01").slice(0, 10);
  if (!q) return NextResponse.json({ itens: [] });

  const sb = supabaseServer();

  const vigente = (n: any) =>
    String(n.ncm_inicio_vigencia ?? "0000-01-01") <= dataDia &&
    String(n.ncm_fim_vigencia ?? "9999-12-31") >= dataDia;

  // Passo 1: qualquer linha (qualquer nível) que case por código ou descrição.
  const { data: matches, error } = await sb
    .from("ncm")
    .select("ncm_cd, ncm_descricao, ncm_inicio_vigencia, ncm_fim_vigencia")
    .or(`ncm_cd.ilike.%${q}%,ncm_descricao.ilike.%${q}%`)
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const resultado = new Map<string, any>();

  // Folhas de 8 dígitos que já casaram diretamente e estão vigentes.
  for (const n of matches ?? []) {
    if (String(n.ncm_cd).length === 8 && vigente(n)) {
      resultado.set(String(n.ncm_cd), n);
    }
  }

  // Passo 2: prefixos dos códigos-pai que casaram (2 a 7 dígitos) para buscar
  // as folhas de 8 dígitos sob eles.
  const prefixos = Array.from(
    new Set(
      (matches ?? [])
        .map((n: any) => String(n.ncm_cd))
        .filter((c: string) => c.length >= 2 && c.length <= 7)
    )
  ).slice(0, 25);

  if (prefixos.length) {
    const orPrefixos = prefixos.map((p) => `ncm_cd.ilike.${p}%`).join(",");
    const { data: filhos, error: e2 } = await sb
      .from("ncm")
      .select("ncm_cd, ncm_descricao, ncm_inicio_vigencia, ncm_fim_vigencia")
      .or(orPrefixos)
      .limit(2000);
    if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });
    for (const n of filhos ?? []) {
      if (String(n.ncm_cd).length === 8 && vigente(n)) {
        resultado.set(String(n.ncm_cd), n);
      }
    }
  }

  const itens = Array.from(resultado.values())
    .sort((a: any, b: any) => String(a.ncm_cd).localeCompare(String(b.ncm_cd)))
    .slice(0, 30);

  return NextResponse.json({ itens });
}
