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

  const baseNum = Number(b.valor);
  if (!isFinite(baseNum) || baseNum <= 0) {
    return NextResponse.json({
      classificacao,
      engineError: "Informe um valor de operação válido (ex.: 1200.00).",
    });
  }

  const regime = String(b.regime ?? "regular");
  const dataDia = String(b.data || "2027-01-01T09:00:00-03:00").slice(0, 10);

  // Redutor de compra governamental vigente (transparência)
  let redutorGov: number | null = null;
  if (b.gov && b.gov.tpEnteGov) {
    const { data: rg } = await sb
      .from("redutor_compra_governamental")
      .select("rcgo_valor, rcgo_inicio_vigencia, rcgo_fim_vigencia");
    const vig = (rg ?? []).find(
      (r: any) =>
        String(r.rcgo_inicio_vigencia ?? "") <= dataDia &&
        (!r.rcgo_fim_vigencia || String(r.rcgo_fim_vigencia) >= dataDia)
    );
    redutorGov = vig ? Number(vig.rcgo_valor) : null;
  }

  // Simples Nacional: motor oficial próprio (calculadora-rtc-simples-nacional)
  if (regime === "simples") {
    const engineSN = process.env.RTC_ENGINE_SIMPLES_URL;
    if (!engineSN) {
      return NextResponse.json({
        classificacao, regime, redutorGov, calculoSimples: null,
        avisoRegime: "Motor do Simples (RTC_ENGINE_SIMPLES_URL) não configurado na Vercel.",
      });
    }
    const sn = b.sn || {};
    const ehNcm =
      b.tipoCodigo === "ncm" ||
      String(classificacao?.nomenclatura ?? "").toUpperCase().includes("NCM");
    const itemSN: any = {
      numero: "1",
      cClassTrib: String(b.cClassTrib),
      baseCalculo: baseNum.toFixed(2),
      valorImpostoSeletivo: "0.00",
    };
    if (ehNcm) { if (b.codigo) itemSN.NCM = String(b.codigo); }
    else { if (b.codigo) itemSN.NBS = String(b.codigo); }
    if (sn.pIBSSN) itemSN.pIBSSN = String(sn.pIBSSN);
    if (sn.pCBSSN) itemSN.pCBSSN = String(sn.pCBSSN);

    const opSN: any = {
      id: "web-" + Date.now(),
      versao: "2.0.0",
      data: dataDia,
      tpDoc: sn.tpDoc || "55",
      CRT: sn.CRT || "1",
      itens: [itemSN],
    };
    if (b.gov && b.gov.tpEnteGov) opSN.tpEnteGov = String(b.gov.tpEnteGov);

    let calculoSimples: any = null;
    let engineError: any = null;
    try {
      const resp = await fetch(`${engineSN}/calculadora/observabilidade/simples-nacional`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opSN),
      });
      const raw = await resp.text();
      if (!resp.ok) engineError = `HTTP ${resp.status}: ${raw.slice(0, 400)}`;
      else { try { calculoSimples = JSON.parse(raw); } catch { engineError = `Resposta não-JSON: ${raw.slice(0, 300)}`; } }
    } catch (e: any) {
      engineError = "fetch falhou: " + String(e);
    }

    return NextResponse.json({ classificacao, regime, redutorGov, operacao: opSN, calculoSimples, engineError });
  }

  // 2) Monta a operação e chama o motor oficial (regime regular)
  const engine = process.env.RTC_ENGINE_URL;
  // O CST são os 3 primeiros dígitos do cClassTrib (regra oficial).
  const cstDerivado = String(b.cClassTrib ?? "").slice(0, 3) || b.cst || "000";
  const item: any = {
    numero: 1,
    cst: cstDerivado,
    cClassTrib: String(b.cClassTrib),
    baseCalculo: baseNum,
    aliquotasNominais: {
      cbs: Number(b.cbs),
      ibsEstadual: Number(b.ibsEstadual),
      ibsMunicipal: Number(b.ibsMunicipal),
    },
  };
  // Resolve o NCM/NBS conforme a nomenclatura oficial da classificação.
  // Para serviços (NBS), se o usuário não informar, busca um NBS válido no motor.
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

  return NextResponse.json({ classificacao, operacao, calculo, engineError, regime, redutorGov });
}
