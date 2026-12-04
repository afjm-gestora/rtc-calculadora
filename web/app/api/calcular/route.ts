import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// Recebe os dados da operação, busca a classificação/fundamentação (LC 214)
// no Supabase e chama o motor oficial para o cálculo.
export async function POST(req: Request) {
  const b = await req.json();
  const sb = supabaseServer();

  // 1) Classificação + reduções + fundamentação (artigo da LC 214)
  let classificacao: any = null;
  const { data: cls } = await sb
    .from("classificacao_tributaria")
    .select("cltr_id, cltr_cd, cltr_descricao, cltr_anexo, cltr_nomenclatura")
    .eq("cltr_cd", String(b.cClassTrib))
    .maybeSingle();

  if (cls) {
    const { data: reds } = await sb
      .from("percentual_reducao")
      .select("pere_tbto_id, pere_valor")
      .eq("pere_cltr_id", cls.cltr_id);

    const { data: tribs } = await sb.from("tributo").select("tbto_id, tbto_sigla");
    const tmap: Record<string, string> = Object.fromEntries(
      (tribs ?? []).map((t: any) => [String(t.tbto_id), t.tbto_sigla])
    );
    const reducoes = (reds ?? []).map((r: any) => ({
      tributo: tmap[String(r.pere_tbto_id)] ?? String(r.pere_tbto_id),
      reducao: r.pere_valor,
    }));

    let artigo: string | null = null;
    let referencia: string | null = null;
    const { data: fc } = await sb
      .from("fundamentacao_classificacao")
      .select("fdcl_fdlg_id")
      .eq("fdcl_cltr_id", cls.cltr_id);
    if (fc && fc.length) {
      const ids = fc.map((x: any) => x.fdcl_fdlg_id);
      const { data: f } = await sb
        .from("fundamentacao_legal")
        .select("fdlg_texto_curto, fdlg_referencia_normativa")
        .in("fdlg_id", ids)
        .limit(1)
        .maybeSingle();
      if (f) {
        artigo = f.fdlg_texto_curto;
        referencia = f.fdlg_referencia_normativa;
      }
    }

    classificacao = {
      cClassTrib: cls.cltr_cd,
      descricao: cls.cltr_descricao,
      anexo: cls.cltr_anexo,
      nomenclatura: cls.cltr_nomenclatura,
      reducoes,
      artigo,
      referencia,
    };
  }

  // 2) Monta a operação e chama o motor oficial
  const engine = process.env.RTC_ENGINE_URL;
  // O CST são os 3 primeiros dígitos do cClassTrib (regra oficial).
  const cstDerivado = String(b.cClassTrib ?? "").slice(0, 3) || b.cst || "000";
  const item: any = {
    numero: 1,
    cst: cstDerivado,
    cClassTrib: String(b.cClassTrib),
    baseCalculo: Number(b.valor),
    aliquotasNominais: {
      cbs: Number(b.cbs),
      ibsEstadual: Number(b.ibsEstadual),
      ibsMunicipal: Number(b.ibsMunicipal),
    },
  };
  // Resolve o NCM/NBS conforme a nomenclatura oficial da classificação.
  // Para serviços (NBS), se o usuário não informar, busca um NBS válido no motor.
  const dataDia = String(b.data || "2027-01-01T09:00:00-03:00").slice(0, 10);
  const nomen = String(classificacao?.nomenclatura ?? b.tipoCodigo ?? "").toUpperCase();
  const userCodigo = String(b.codigo ?? "").trim();

  async function nbsAplicavel(): Promise<string> {
    if (!engine) return "";
    try {
      const rr = await fetch(
        `${engine}/dados-abertos/nbs-aplicaveis?cClassTrib=${encodeURIComponent(
          String(b.cClassTrib)
        )}&data=${dataDia}`
      );
      const arr = await rr.json();
      if (Array.isArray(arr) && arr.length) return String(arr[0].codigo ?? "");
    } catch {}
    return "";
  }

  if (nomen.includes("SEM")) {
    // classificação não exige nomenclatura: não envia ncm/nbs
  } else if (nomen.includes("NCM")) {
    if (userCodigo) item.ncm = userCodigo;
  } else {
    // NBS (serviços)
    let nbs = b.tipoCodigo === "nbs" ? userCodigo : "";
    if (!nbs) nbs = await nbsAplicavel();
    if (nbs) item.nbs = nbs;
  }

  const operacao: any = {
    id: "web-" + Date.now(),
    versao: "1.0.0",
    dhFatoGerador: b.data || "2027-01-01T09:00:00-03:00",
    municipio: Number(b.municipio),
    uf: b.uf,
    itens: [item],
  };

  // Compra governamental (gCompraGov): códigos numéricos do ente e da operação
  if (b.gov && b.gov.tpEnteGov) {
    operacao.gCompraGov = { tpEnteGov: Number(b.gov.tpEnteGov) };
    if (b.gov.tpOperGov) operacao.gCompraGov.tpOperGov = Number(b.gov.tpOperGov);
  }

  let calculo: any = null;
  let engineError: any = null;
  if (!engine) {
    engineError = "RTC_ENGINE_URL não configurada.";
  } else {
    try {
      const resp = await fetch(`${engine}/calculadora/regime-geral`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(operacao),
      });
      calculo = await resp.json();
      if (!resp.ok) engineError = calculo;
    } catch (e: any) {
      engineError = String(e);
    }
  }

  return NextResponse.json({ classificacao, operacao, calculo, engineError });
}
