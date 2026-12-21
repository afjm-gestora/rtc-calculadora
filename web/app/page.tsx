"use client";

import { useCallback, useEffect, useState } from "react";

type Classif = {
  cClassTrib: string;
  descricao: string;
  anexo: string | null;
  nomenclatura: string | null;
  reducoes: { tributo: string; reducao: number }[];
  artigo: string | null;
  referencia: string | null;
};

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Home() {
  const [valor, setValor] = useState("1200");
  const [cClassTrib, setCClassTrib] = useState("200028");
  const [cst, setCst] = useState("200");
  const [tipoCodigo, setTipoCodigo] = useState<"ncm" | "nbs">("nbs");
  const [codigo, setCodigo] = useState("122011200");
  const [uf, setUf] = useState("DF");
  const [municipio, setMunicipio] = useState("5300108");
  const [data, setData] = useState("2027-01-01T09:00:00-03:00");
  const [cbs, setCbs] = useState("10.5");
  const [ibsE, setIbsE] = useState("0.05");
  const [ibsM, setIbsM] = useState("0.05");
  const [ncmBusca, setNcmBusca] = useState("");
  const [ncmSug, setNcmSug] = useState<any[]>([]);
  const [ncmBuscando, setNcmBuscando] = useState(false);
  const [ncmMsg, setNcmMsg] = useState<string | null>(null);
  const [govOn, setGovOn] = useState(false);
  const [tpEnteGov, setTpEnteGov] = useState("1");
  const [tpOperGov, setTpOperGov] = useState("1");
  const [regime, setRegime] = useState("real");
  const [snTpDoc, setSnTpDoc] = useState("55");
  const [snCRT, setSnCRT] = useState("1");
  const [snPIBS, setSnPIBS] = useState("");
  const [snPCBS, setSnPCBS] = useState("");

  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [buscaMsg, setBuscaMsg] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroMotor, setErroMotor] = useState<any>(null);
  const [aba, setAba] = useState<"calc" | "mestra">("calc");

  async function buscar() {
    setBuscando(true);
    try {
      const r = await fetch("/api/buscar-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: busca }),
      });
      const j = await r.json();
      setSugestoes(j.itens ?? []);
      if (j.modo === "ia") setBuscaMsg(null);
      else if (j.erroIa) setBuscaMsg(`IA indisponível (${j.modo}): ${j.erroIa}`);
      else if ((j.itens ?? []).length === 0) setBuscaMsg("Nada encontrado para esse termo.");
      else setBuscaMsg(null);
    } catch (e: any) {
      setSugestoes([]);
      setBuscaMsg("Erro na busca: " + String(e));
    } finally {
      setBuscando(false);
    }
  }

  function escolher(s: any) {
    setCClassTrib(s.cltr_cd);
    setCst(String(s.cltr_cd).slice(0, 3)); // CST = 3 primeiros dígitos do cClassTrib
    setTipoCodigo(s.cltr_nomenclatura === "NCM" ? "ncm" : "nbs");
    setCodigo(""); // vazio: o servidor busca um NBS válido automaticamente
    setSugestoes([]);
    setBusca(s.cltr_descricao);
  }

  async function buscarNcm() {
    const termo = ncmBusca.trim();
    if (!termo) {
      setNcmSug([]);
      setNcmMsg("Digite o nome ou o código do produto para buscar.");
      return;
    }
    setNcmBuscando(true);
    setNcmMsg(null);
    setNcmSug([]);
    try {
      const dia = (data || "2027-01-01").slice(0, 10);
      const r = await fetch(`/api/ncm?q=${encodeURIComponent(termo)}&data=${dia}`);
      const j = await r.json();
      if (j.error) {
        setNcmMsg("Erro na busca de NCM: " + j.error);
        return;
      }
      const itens = j.itens ?? [];
      setNcmSug(itens);
      if (itens.length === 0) {
        setNcmMsg(`Nenhum NCM vigente encontrado para "${termo}".`);
      }
    } catch (e: any) {
      setNcmMsg("Falha de conexão ao buscar o NCM. Tente novamente.");
    } finally {
      setNcmBuscando(false);
    }
  }

  async function calcular(
    override?: { cClassTrib?: string; tipoCodigo?: "ncm" | "nbs"; codigo?: string }
  ) {
    const cClassTribUse = override?.cClassTrib ?? cClassTrib;
    const tipoCodigoUse = override?.tipoCodigo ?? tipoCodigo;
    const codigoUse = override?.codigo ?? codigo;
    setCarregando(true);
    setErro(null);
    setErroMotor(null);
    setResultado(null);
    try {
      const r = await fetch("/api/calcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valor, cClassTrib: cClassTribUse, cst, tipoCodigo: tipoCodigoUse, codigo: codigoUse, uf, municipio,
          data, cbs, ibsEstadual: ibsE, ibsMunicipal: ibsM, regime,
          gov: govOn ? { tpEnteGov: Number(tpEnteGov), tpOperGov: Number(tpOperGov) } : null,
          sn: regime === "simples" ? { tpDoc: snTpDoc, CRT: snCRT, pIBSSN: snPIBS, pCBSSN: snPCBS } : null,
        }),
      });
      const j = await r.json();
      if (j.engineError) {
        setErroMotor(j.engineError);
        setResultado(null);
      } else {
        setResultado(j);
      }
    } catch (e: any) {
      setErro("Falha de conexão ao calcular. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  // Traduz o aviso do motor (422) para linguagem clara e, quando possível,
  // sugere/aplica uma combinação válida. Baseado no campo "type" devolvido
  // pelo próprio motor oficial — não inventa regra.
  function interpretarErroMotor(eng: any): {
    titulo: string;
    dica: string;
    textoBotao?: string;
    corrigir?: () => void;
  } {
    const tipo = String(eng?.type ?? "");
    const detail = String(eng?.detail ?? eng?.title ?? "O motor recusou o cálculo.");

    if (tipo.includes("ncm-nao-vinculada") || tipo.includes("nbs-nao-vinculada")) {
      return {
        titulo: "Combinação inválida: o código não está vinculado a essa classificação.",
        dica:
          `${detail} Essa classificação só vale para os códigos que a Receita vinculou a ela. ` +
          "Para calcular com tributação integral, use a classificação 000001 (aceita qualquer NCM/NBS). " +
          "Se o produto realmente tem benefício, confirme o código correto previsto no anexo da classificação.",
        textoBotao: "Usar 000001 (tributação integral) e recalcular",
        corrigir: () => { setCClassTrib("000001"); calcular({ cClassTrib: "000001" }); },
      };
    }
    if (tipo.includes("nbs-completo-nao-informado")) {
      return {
        titulo: "Essa classificação é de serviço — exige código NBS.",
        dica:
          "A classificação informada é de serviço. Mude o \"Tipo de código\" para NBS (serviço) " +
          "e informe o código NBS completo do serviço.",
        textoBotao: "Mudar \"Tipo de código\" para NBS",
        corrigir: () => { setTipoCodigo("nbs"); setCodigo(""); setErroMotor(null); },
      };
    }
    if (tipo.includes("ncm-completo-nao-informado")) {
      return {
        titulo: "Essa classificação é de mercadoria — exige NCM completo (8 dígitos).",
        dica:
          "Mude o \"Tipo de código\" para NCM (mercadoria) e informe/busque o NCM completo do produto.",
        textoBotao: "Mudar \"Tipo de código\" para NCM",
        corrigir: () => { setTipoCodigo("ncm"); setCodigo(""); setErroMotor(null); },
      };
    }
    return { titulo: eng?.title ? String(eng.title) : "O motor recusou o cálculo.", dica: detail };
  }

  const classif: Classif | null = resultado?.classificacao ?? null;
  const g =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.gIBSCBS ?? null;
  const mem =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.memoriaCalculo ?? null;

  const num = (s: any) => (s == null ? 0 : Number(s));
  const snTot = resultado?.calculoSimples?.total ?? null;
  const totGov = resultado?.calculo?.total?.tribCalc?.IBSCBSTot;
  const vDev =
    num(totGov?.gCBS?.vDevTrib) +
    num(totGov?.gIBS?.gIBSUF?.vDevTrib) +
    num(totGov?.gIBS?.gIBSMun?.vDevTrib);

  return (
    <main style={st.wrap}>
      <h1 style={st.h1}>RTC Calculadora</h1>
      <p style={st.sub}>
        CBS · IBS · Imposto Seletivo — cálculo pelo motor oficial da Receita
        Federal, com a fundamentação da LC 214/2025.
      </p>

      <div style={st.abas}>
        <button style={{ ...st.aba, ...(aba === "calc" ? st.abaOn : {}) }} onClick={() => setAba("calc")}>
          Calculadora
        </button>
        <button style={{ ...st.aba, ...(aba === "mestra" ? st.abaOn : {}) }} onClick={() => setAba("mestra")}>
          Tabela mestra (NCM)
        </button>
      </div>

      {aba === "mestra" && <Mestra />}

      {aba === "calc" && (
      <>
      <div style={st.card}>
        <h2 style={st.h2}>1. Classificação da operação</h2>
        <label style={st.lbl}>Descreva a operação em português (a IA encontra a classificação)</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            style={st.input}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="ex.: advocacia, mensalidade de escola, venda de remédio…"
            onKeyDown={(e) => e.key === "Enter" && buscar()}
          />
          <button style={st.btnSec} onClick={buscar} disabled={buscando}>
            {buscando ? "Buscando…" : "Buscar"}
          </button>
        </div>
        {buscaMsg && <div style={st.erro}>{buscaMsg}</div>}
        {sugestoes.length > 0 && (
          <div style={st.sug}>
            {sugestoes.map((s) => (
              <div key={s.cltr_cd} style={st.sugItem} onClick={() => escolher(s)}>
                <div><b>{s.cltr_cd}</b> — {s.cltr_descricao}{s.cltr_anexo ? ` (Anexo ${s.cltr_anexo})` : ""}</div>
                {s.motivo && <div style={{ color: "#6b7280", fontSize: 12, marginTop: 3 }}>{s.motivo}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={st.card}>
        <h2 style={st.h2}>2. Dados da operação</h2>
        <label style={st.lbl}>Regime da empresa</label>
        <select style={st.input} value={regime} onChange={(e) => setRegime(e.target.value)}>
          <option value="real">Lucro Real (regime regular)</option>
          <option value="presumido">Lucro Presumido (regime regular)</option>
          <option value="simples">Simples Nacional</option>
        </select>
        <p style={st.hint}>
          Para CBS/IBS, Lucro Real e Lucro Presumido são idênticos (regime regular).
          Simples Nacional tem motor oficial próprio.
        </p>
        {regime === "simples" && (
          <>
            <div style={{ ...st.grid, marginTop: 6 }}>
              <Field label="Tipo de documento">
                <select style={st.input} value={snTpDoc} onChange={(e) => setSnTpDoc(e.target.value)}>
                  <option value="55">NF-e (55)</option>
                  <option value="65">NFC-e (65)</option>
                </select>
              </Field>
              <Field label="CRT">
                <select style={st.input} value={snCRT} onChange={(e) => setSnCRT(e.target.value)}>
                  <option value="1">Simples Nacional</option>
                  <option value="2">Simples — excesso de sublimite</option>
                </select>
              </Field>
              <Field label="Alíq. efetiva Simples — IBS (pIBSSN %)">
                <input style={st.input} value={snPIBS} onChange={(e) => setSnPIBS(e.target.value)} placeholder="da apuração do Simples" />
              </Field>
              <Field label="Alíq. efetiva Simples — CBS (pCBSSN %)">
                <input style={st.input} value={snPCBS} onChange={(e) => setSnPCBS(e.target.value)} placeholder="da apuração do Simples" />
              </Field>
            </div>
            <p style={st.hint}>
              As alíquotas efetivas do Simples (IBS e CBS) vêm da sua apuração do Simples (anexo/faixa).
              O motor aplica sobre elas as regras da RTC. Esta versão cobre NF-e/NFC-e (mercadorias).
            </p>
          </>
        )}
        <div style={{ ...st.grid, marginTop: 10 }}>
          <Field label="Valor da operação (R$)"><input style={st.input} value={valor} onChange={(e) => setValor(e.target.value)} /></Field>
          <Field label="cClassTrib"><input style={st.input} value={cClassTrib} onChange={(e) => { setCClassTrib(e.target.value); setCst(e.target.value.slice(0, 3)); }} /></Field>
          <Field label="CST"><input style={st.input} value={cst} onChange={(e) => setCst(e.target.value)} /></Field>
          <Field label="Tipo de código">
            <select style={st.input} value={tipoCodigo} onChange={(e) => setTipoCodigo(e.target.value as any)}>
              <option value="nbs">NBS (serviço)</option>
              <option value="ncm">NCM (mercadoria)</option>
            </select>
          </Field>
          <Field label="Código NCM/NBS (opcional)"><input style={st.input} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="deixe vazio p/ automático (serviços)" /></Field>
          <Field label="UF"><input style={st.input} value={uf} onChange={(e) => setUf(e.target.value)} /></Field>
          <Field label="Município (IBGE)"><input style={st.input} value={municipio} onChange={(e) => setMunicipio(e.target.value)} /></Field>
          <Field label="Data do fato gerador"><input style={st.input} value={data} onChange={(e) => setData(e.target.value)} /></Field>
          <Field label="CBS nominal (%)"><input style={st.input} value={cbs} onChange={(e) => setCbs(e.target.value)} /></Field>
          <Field label="IBS estadual (%)"><input style={st.input} value={ibsE} onChange={(e) => setIbsE(e.target.value)} /></Field>
          <Field label="IBS municipal (%)"><input style={st.input} value={ibsM} onChange={(e) => setIbsM(e.target.value)} /></Field>
        </div>
        {tipoCodigo === "ncm" && (
          <div style={{ marginTop: 10 }}>
            <label style={st.lbl}>Buscar o NCM do produto (mercadoria exige NCM completo)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                style={st.input}
                value={ncmBusca}
                onChange={(e) => setNcmBusca(e.target.value)}
                placeholder="ex.: sabão, detergente, 3401…"
                onKeyDown={(e) => e.key === "Enter" && buscarNcm()}
              />
              <button style={st.btnSec} onClick={buscarNcm} disabled={ncmBuscando}>
                {ncmBuscando ? "Buscando..." : "Buscar NCM"}
              </button>
            </div>
            {codigo && <div style={{ ...st.badge, marginTop: 8 }}>NCM selecionado: {codigo}</div>}
            {ncmSug.length > 0 && (
              <div style={st.sug}>
                {ncmSug.map((n: any) => (
                  <div
                    key={n.ncm_cd}
                    style={st.sugItem}
                    onClick={() => { setCodigo(n.ncm_cd); setNcmSug([]); setNcmBusca(""); setNcmMsg(null); }}
                  >
                    <b>{n.ncm_cd}</b> — {n.ncm_descricao}
                  </div>
                ))}
              </div>
            )}
            {ncmMsg && (
              <div style={{ ...st.lbl, marginTop: 8 }}>{ncmMsg}</div>
            )}
          </div>
        )}

        <p style={st.hint}>
          Alíquota nominal da CBS é editável. O Senado fixou a referência de 2027
          em 10,5% (Resolução SF nº 61/2026); a alíquota-padrão aplicada em
          2027/2028 é 10,4% (referência − 0,1 p.p. de transição). Redutor das
          compras governamentais em 2027: 39,7%.
        </p>

        <label className="g" style={{ ...st.toggle, marginTop: 16 }}>
          <input type="checkbox" checked={govOn} onChange={(e) => setGovOn(e.target.checked)} />
          Fornecimento ao governo (compra governamental)
        </label>
        {govOn && (
          <div style={st.grid}>
            <Field label="Ente público">
              <select style={st.input} value={tpEnteGov} onChange={(e) => setTpEnteGov(e.target.value)}>
                <option value="1">União</option>
                <option value="2">Estado</option>
                <option value="3">Distrito Federal</option>
                <option value="4">Município</option>
                <option value="5">Consórcio Público</option>
                <option value="6">Comitê Gestor do IBS</option>
              </select>
            </Field>
            <Field label="Tipo de operação governamental">
              <select style={st.input} value={tpOperGov} onChange={(e) => setTpOperGov(e.target.value)}>
                <option value="1">Fornecimento com pagamento posterior</option>
                <option value="2">Recebimento do pagamento, fornecimento já realizado</option>
                <option value="3">Fornecimento com pagamento já realizado</option>
                <option value="4">Recebimento do pagamento, fornecimento posterior</option>
                <option value="5">Fornecimento e recebimento concomitantes</option>
              </select>
            </Field>
          </div>
        )}

        <button style={{ ...st.btn, marginTop: 16 }} onClick={() => calcular()} disabled={carregando}>
          {carregando ? "Calculando…" : "Calcular"}
        </button>
      </div>

      {erro && <div style={st.erro}>{erro}</div>}
      {erroMotor && (() => {
        const info = interpretarErroMotor(erroMotor);
        return (
          <div style={st.erro}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>⚠ {info.titulo}</div>
            {info.dica && <div style={{ marginBottom: info.corrigir ? 10 : 0 }}>{info.dica}</div>}
            {info.corrigir && (
              <button style={st.btnSec} onClick={info.corrigir}>{info.textoBotao}</button>
            )}
          </div>
        );
      })()}
      {resultado?.avisoRegime && (
        <div style={{ background: "#2a2113", border: "1px solid #6b5420", color: "#f5d58a", borderRadius: 8, padding: "10px 12px", marginBottom: 16, fontSize: 12.5 }}>
          {resultado.avisoRegime}
        </div>
      )}

      {classif && (
        <div style={st.card}>
          <h2 style={st.h2}>Classificação</h2>
          <p style={{ margin: "4px 0" }}>
            <b>{classif.cClassTrib}</b> — {classif.descricao}
            {classif.anexo ? ` (Anexo ${classif.anexo})` : ""}
          </p>
          {classif.artigo && (
            <span style={st.badge}>Fundamentação: {classif.artigo} — LC 214/2025</span>
          )}
          {classif.reducoes.length > 0 && (
            <p style={{ marginTop: 10, color: "#9aa4b2" }}>
              Redução: {classif.reducoes.map((r) => `${r.reducao}% (${r.tributo})`).join(" · ")}
            </p>
          )}
        </div>
      )}

      {g && (
        <div style={st.card}>
          <h2 style={st.h2}>Cálculo (motor oficial)</h2>
          <table style={st.table}>
            <thead>
              <tr><th style={st.th}>Tributo</th><th style={st.th}>Nominal</th><th style={st.th}>Redução</th><th style={st.th}>Efetiva</th><th style={st.thR}>Valor</th></tr>
            </thead>
            <tbody>
              <Row nome="CBS" nominal={g.gCBS?.pCBS} red={g.gCBS?.gRed?.pRedAliq} efet={g.gCBS?.gRed?.pAliqEfet} valor={num(g.gCBS?.vCBS)} />
              <Row nome="IBS estadual" nominal={g.gIBSUF?.pIBSUF} red={g.gIBSUF?.gRed?.pRedAliq} efet={g.gIBSUF?.gRed?.pAliqEfet} valor={num(g.gIBSUF?.vIBSUF)} />
              <Row nome="IBS municipal" nominal={g.gIBSMun?.pIBSMun} red={g.gIBSMun?.gRed?.pRedAliq} efet={g.gIBSMun?.gRed?.pAliqEfet} valor={num(g.gIBSMun?.vIBSMun)} />
            </tbody>
            <tfoot>
              <tr>
                <td style={st.tdTot} colSpan={4}>Total de tributos</td>
                <td style={st.tdTotR}>{brl(num(g.gCBS?.vCBS) + num(g.vIBS))}</td>
              </tr>
            </tfoot>
          </table>
          <p style={st.base}>Base de cálculo: {brl(num(g.vBC))}</p>
          {(govOn || vDev > 0) && (
            <p style={st.base}>
              Compra governamental · redutor vigente:{" "}
              <b>{resultado?.redutorGov != null ? `${resultado.redutorGov}%` : "—"}</b>
              {" "}· devolução ao ente (vDevTrib): <b>{brl(vDev)}</b>
            </p>
          )}
          {mem?.cbs && <p style={st.mem}>{mem.cbs}</p>}
        </div>
      )}

      {resultado?.regime === "simples" && resultado?.calculoSimples && !snTot && (
        <div style={st.card}>
          <h2 style={st.h2}>Simples — retorno do motor</h2>
          <p style={st.base}>
            O motor não retornou um total (verifique se pIBSSN e pCBSSN foram
            preenchidos). Resposta recebida:
          </p>
          <pre style={{ ...st.mem, whiteSpace: "pre-wrap", maxHeight: 320, overflow: "auto" }}>
            {JSON.stringify(resultado.calculoSimples, null, 2)?.slice(0, 2000)}
          </pre>
        </div>
      )}

      {snTot && (
        <div style={st.card}>
          <h2 style={st.h2}>Cálculo Simples Nacional (motor oficial)</h2>
          <table style={st.table}>
            <thead><tr><th style={st.th}>Tributo</th><th style={st.thR}>Valor</th></tr></thead>
            <tbody>
              <tr><td style={st.td}>IBS (Simples)</td><td style={st.tdR}>{brl(num(snTot.vIBSSNtot))}</td></tr>
              <tr><td style={st.td}>CBS (Simples)</td><td style={st.tdR}>{brl(num(snTot.vCBSSNtot))}</td></tr>
            </tbody>
            <tfoot>
              <tr><td style={st.tdTot}>Total</td><td style={st.tdTotR}>{brl(num(snTot.vIBSSNtot) + num(snTot.vCBSSNtot))}</td></tr>
            </tfoot>
          </table>
          <p style={st.base}>Base de cálculo: {brl(num(snTot.vBC))}</p>
        </div>
      )}
      </>
      )}

      <p style={st.foot}>
        Ferramenta de apoio. Motor e tabelas oficiais da Receita Federal (LC
        214/2025). Não substitui o contador responsável, que valida e assina.
      </p>
    </main>
  );
}

const FILTROS_MESTRA = [
  { id: "todos", label: "Todos" },
  { id: "beneficio", label: "Com benefício" },
  { id: "cem", label: "Zeram (100%)" },
  { id: "sessenta", label: "Redução 60%" },
  { id: "condicional", label: "Conferir condição" },
  { id: "integral", label: "Integral" },
];

function Mestra() {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [pagina, setPagina] = useState(1);
  const [itens, setItens] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const LIM = 50;

  const buscar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await fetch(
        `/api/ncm?modo=mestra&q=${encodeURIComponent(q)}&filtro=${filtro}&pagina=${pagina}`
      );
      const j = await r.json();
      setItens(j.itens ?? []);
      setTotal(j.total ?? 0);
    } catch {
      setItens([]);
      setTotal(0);
    } finally {
      setCarregando(false);
    }
  }, [q, filtro, pagina]);

  useEffect(() => {
    const t = setTimeout(buscar, 250);
    return () => clearTimeout(t);
  }, [buscar]);
  useEffect(() => {
    setPagina(1);
  }, [q, filtro]);

  const totPag = Math.max(1, Math.ceil(total / LIM));
  const selo = (r: any) =>
    r.reducao_cbs >= 100 ? (
      <span style={{ ...st.selo, ...st.seloZera }}>Zera (100%)</span>
    ) : r.reducao_cbs > 0 ? (
      <span style={{ ...st.selo, ...st.seloRed }}>−{r.reducao_cbs}%</span>
    ) : (
      <span style={{ ...st.selo, ...st.seloInt }}>Integral</span>
    );

  return (
    <div style={st.card}>
      <h2 style={st.h2}>Tabela mestra — CBS / IBS por NCM</h2>
      <p style={st.hint}>
        10.516 NCMs vigentes em 2027 · 1.784 com benefício (711 zeram, 1.073 a 60%). Base oficial
        da Receita (LC 214/2025). Clique num NCM para ver a ficha.
      </p>
      <input
        style={{ ...st.input, marginTop: 10 }}
        placeholder="Buscar por produto ou NCM (ex.: sabao, feijao, 8471…)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div style={st.chips}>
        {FILTROS_MESTRA.map((f) => (
          <button
            key={f.id}
            style={{ ...st.chip, ...(filtro === f.id ? st.chipOn : {}) }}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div style={{ ...st.base, margin: "10px 2px 4px" }}>
        {carregando ? "Buscando…" : `${total.toLocaleString("pt-BR")} NCM(s)`}
      </div>
      <div style={{ border: "1px solid #2d3340", borderRadius: 8, overflow: "hidden" }}>
        <table style={st.table}>
          <thead>
            <tr>
              <th style={st.th}>NCM</th>
              <th style={st.th}>Descrição</th>
              <th style={st.th}>Benefício (CBS)</th>
              <th style={st.th}>Classif./Anexo</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((r) => (
              <tr key={r.ncm_cd} style={{ cursor: "pointer" }} onClick={() => setSel(r)}>
                <td style={{ ...st.td, fontFamily: "monospace" }}>{r.ncm_cd}</td>
                <td style={st.td}>
                  {r.ncm_descricao}
                  {r.condicional && (
                    <span style={{ display: "block", color: "#f0b429", fontSize: 11, fontWeight: 700, marginTop: 3 }}>
                      ⚠ conferir condição
                    </span>
                  )}
                </td>
                <td style={st.td}>{selo(r)}</td>
                <td style={{ ...st.td, color: "#9aa4b2", fontSize: 12 }}>
                  {r.cclasstrib ? `${r.cclasstrib}${r.anexo ? ` · Anexo ${r.anexo}` : ""}` : "—"}
                </td>
              </tr>
            ))}
            {!carregando && itens.length === 0 && (
              <tr>
                <td style={st.td} colSpan={4}>
                  Nenhum NCM encontrado para esse filtro/busca.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <button style={st.btnSec} disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
          ← Anterior
        </button>
        <span style={{ color: "#9aa4b2", fontSize: 13 }}>
          Página {pagina} de {totPag}
        </span>
        <button style={st.btnSec} disabled={pagina >= totPag} onClick={() => setPagina((p) => p + 1)}>
          Próxima →
        </button>
      </div>

      {sel && (
        <div style={st.overlay} onClick={() => setSel(null)}>
          <div style={st.ficha} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: "monospace", fontSize: 18 }}>{sel.ncm_cd}</span>
              <button style={st.fechar} onClick={() => setSel(null)}>
                ✕
              </button>
            </div>
            <p style={{ color: "#c4ccd8", fontSize: 14, margin: "8px 0 14px", lineHeight: 1.5 }}>
              {sel.ncm_descricao}
            </p>
            <FichaLinha rot="Benefício CBS" val={selo(sel)} />
            <FichaLinha rot="Redução IBS" val={sel.reducao_ibs > 0 ? `−${sel.reducao_ibs}%` : "—"} />
            <FichaLinha
              rot="Classificação"
              val={
                sel.cclasstrib ? (
                  <span style={{ textAlign: "right", display: "inline-block" }}>
                    <b>{sel.cclasstrib}</b>
                    <br />
                    <span style={{ color: "#9aa4b2", fontSize: 12 }}>{sel.classificacao}</span>
                  </span>
                ) : (
                  "Tributação integral (000001)"
                )
              }
            />
            <FichaLinha rot="Anexo" val={sel.anexo ? `Anexo ${sel.anexo} (LC 214/2025)` : "—"} />
            {sel.condicional && (
              <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 8, background: "#2a2113", color: "#f0b429", fontSize: 12.5, lineHeight: 1.5 }}>
                ⚠ Conferir condição: este NCM cai em uma exceção da regra geral do seu grupo. Confirme o
                enquadramento exato antes de aplicar.
              </div>
            )}
            <p style={{ marginTop: 10, color: "#6b7280", fontSize: 11.5, lineHeight: 1.5 }}>
              Valores de referência (base oficial). Validar com o contador responsável.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function FichaLinha({ rot, val }: { rot: string; val: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0", borderTop: "1px solid #222733" }}>
      <span style={{ color: "#9aa4b2", fontSize: 13 }}>{rot}</span>
      <span>{val}</span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={st.lbl}>{label}</label>
      {children}
    </div>
  );
}

function Row({ nome, nominal, red, efet, valor }: any) {
  return (
    <tr>
      <td style={st.td}>{nome}</td>
      <td style={st.td}>{nominal ?? "—"}%</td>
      <td style={st.td}>{red ?? "0.00"}%</td>
      <td style={st.td}>{efet ?? "—"}%</td>
      <td style={st.tdR}>{brl(Number(valor || 0))}</td>
    </tr>
  );
}

const st: Record<string, React.CSSProperties> = {
  wrap: { maxWidth: 820, margin: "40px auto", padding: "0 18px", color: "#e6e9ef", fontFamily: "system-ui, sans-serif" },
  h1: { fontSize: 26, margin: "0 0 4px" },
  sub: { color: "#9aa4b2", fontSize: 14, marginBottom: 22 },
  card: { background: "#1a1e26", border: "1px solid #2d3340", borderRadius: 12, padding: 18, marginBottom: 16 },
  h2: { fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em", color: "#9aa4b2", margin: "0 0 12px" },
  lbl: { display: "block", fontSize: 12.5, color: "#9aa4b2", margin: "8px 0 4px" },
  input: { width: "100%", background: "#222733", border: "1px solid #2d3340", color: "#e6e9ef", borderRadius: 8, padding: "9px 11px", fontSize: 14 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 },
  btn: { marginTop: 14, background: "#4f9cff", color: "#fff", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 15, cursor: "pointer", fontWeight: 600 },
  btnSec: { background: "#222733", color: "#e6e9ef", border: "1px solid #2d3340", borderRadius: 8, padding: "9px 16px", cursor: "pointer" },
  sug: { marginTop: 8, border: "1px solid #2d3340", borderRadius: 8, overflow: "hidden" },
  sugItem: { padding: "9px 11px", fontSize: 13.5, cursor: "pointer", borderBottom: "1px solid #2d3340" },
  hint: { fontSize: 12, color: "#9aa4b2", marginTop: 10 },
  erro: { background: "#2a1313", border: "1px solid #6b2020", color: "#ff9b9b", borderRadius: 8, padding: "10px 12px", marginBottom: 16, fontSize: 12.5, wordBreak: "break-word" },
  badge: { display: "inline-block", fontSize: 12.5, background: "#17314f", color: "#cfe3ff", border: "1px solid #2b5488", borderRadius: 20, padding: "3px 12px" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  th: { textAlign: "left", color: "#9aa4b2", fontSize: 12, fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #2d3340" },
  thR: { textAlign: "right", color: "#9aa4b2", fontSize: 12, fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #2d3340" },
  td: { padding: "8px", borderBottom: "1px solid #222733" },
  tdR: { padding: "8px", borderBottom: "1px solid #222733", textAlign: "right", fontVariantNumeric: "tabular-nums" },
  tdTot: { padding: "10px 8px", fontWeight: 600 },
  tdTotR: { padding: "10px 8px", textAlign: "right", fontWeight: 700, fontSize: 16 },
  base: { color: "#9aa4b2", fontSize: 13, marginTop: 10 },
  mem: { color: "#9aa4b2", fontSize: 12.5, marginTop: 8, lineHeight: 1.6, borderTop: "1px solid #2d3340", paddingTop: 10 },
  foot: { color: "#6b7280", fontSize: 11.5, marginTop: 20, lineHeight: 1.6 },
  abas: { display: "flex", gap: 8, marginBottom: 16 },
  aba: { padding: "9px 16px", borderRadius: 8, background: "#1a1e26", border: "1px solid #2d3340", color: "#c4ccd8", cursor: "pointer", fontSize: 14 },
  abaOn: { background: "#4f9cff", borderColor: "#4f9cff", color: "#fff", fontWeight: 600 },
  chips: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { padding: "6px 12px", borderRadius: 999, background: "#222733", border: "1px solid #2d3340", color: "#c4ccd8", fontSize: 13, cursor: "pointer" },
  chipOn: { background: "#1d4ed8", borderColor: "#1d4ed8", color: "#fff" },
  selo: { display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" },
  seloZera: { background: "#0f3d2e", color: "#45d39a" },
  seloRed: { background: "#0e2f3a", color: "#4fd0e0" },
  seloInt: { background: "#232834", color: "#8a94a4" },
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 },
  ficha: { width: "100%", maxWidth: 460, background: "#12151c", border: "1px solid #2d3340", borderRadius: 14, padding: 20 },
  fechar: { background: "none", border: "none", color: "#9aa4b2", fontSize: 18, cursor: "pointer" },
};"use client";

import { useCallback, useEffect, useState } from "react";

type Classif = {
  cClassTrib: string;
  descricao: string;
  anexo: string | null;
  nomenclatura: string | null;
  reducoes: { tributo: string; reducao: number }[];
  artigo: string | null;
  referencia: string | null;
};

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function Home() {
  const [valor, setValor] = useState("1200");
  const [cClassTrib, setCClassTrib] = useState("200028");
  const [cst, setCst] = useState("200");
  const [tipoCodigo, setTipoCodigo] = useState<"ncm" | "nbs">("nbs");
  const [codigo, setCodigo] = useState("122011200");
  const [uf, setUf] = useState("DF");
  const [municipio, setMunicipio] = useState("5300108");
  const [data, setData] = useState("2027-01-01T09:00:00-03:00");
  const [cbs, setCbs] = useState("10.5");
  const [ibsE, setIbsE] = useState("0.05");
  const [ibsM, setIbsM] = useState("0.05");
  const [ncmBusca, setNcmBusca] = useState("");
  const [ncmSug, setNcmSug] = useState<any[]>([]);
  const [ncmBuscando, setNcmBuscando] = useState(false);
  const [ncmMsg, setNcmMsg] = useState<string | null>(null);
  const [govOn, setGovOn] = useState(false);
  const [tpEnteGov, setTpEnteGov] = useState("1");
  const [tpOperGov, setTpOperGov] = useState("1");
  const [regime, setRegime] = useState("real");
  const [snTpDoc, setSnTpDoc] = useState("55");
  const [snCRT, setSnCRT] = useState("1");
  const [snPIBS, setSnPIBS] = useState("");
  const [snPCBS, setSnPCBS] = useState("");

  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [buscaMsg, setBuscaMsg] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroMotor, setErroMotor] = useState<any>(null);
  const [aba, setAba] = useState<"calc" | "mestra">("calc");

  async function buscar() {
    setBuscando(true);
    try {
      const r = await fetch("/api/buscar-ia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: busca }),
      });
      const j = await r.json();
      setSugestoes(j.itens ?? []);
      if (j.modo === "ia") setBuscaMsg(null);
      else if (j.erroIa) setBuscaMsg(`IA indisponível (${j.modo}): ${j.erroIa}`);
      else if ((j.itens ?? []).length === 0) setBuscaMsg("Nada encontrado para esse termo.");
      else setBuscaMsg(null);
    } catch (e: any) {
      setSugestoes([]);
      setBuscaMsg("Erro na busca: " + String(e));
    } finally {
      setBuscando(false);
    }
  }

  function escolher(s: any) {
    setCClassTrib(s.cltr_cd);
    setCst(String(s.cltr_cd).slice(0, 3)); // CST = 3 primeiros dígitos do cClassTrib
    setTipoCodigo(s.cltr_nomenclatura === "NCM" ? "ncm" : "nbs");
    setCodigo(""); // vazio: o servidor busca um NBS válido automaticamente
    setSugestoes([]);
    setBusca(s.cltr_descricao);
  }

  async function buscarNcm() {
    const termo = ncmBusca.trim();
    if (!termo) {
      setNcmSug([]);
      setNcmMsg("Digite o nome ou o código do produto para buscar.");
      return;
    }
    setNcmBuscando(true);
    setNcmMsg(null);
    setNcmSug([]);
    try {
      const dia = (data || "2027-01-01").slice(0, 10);
      const r = await fetch(`/api/ncm?q=${encodeURIComponent(termo)}&data=${dia}`);
      const j = await r.json();
      if (j.error) {
        setNcmMsg("Erro na busca de NCM: " + j.error);
        return;
      }
      const itens = j.itens ?? [];
      setNcmSug(itens);
      if (itens.length === 0) {
        setNcmMsg(`Nenhum NCM vigente encontrado para "${termo}".`);
      }
    } catch (e: any) {
      setNcmMsg("Falha de conexão ao buscar o NCM. Tente novamente.");
    } finally {
      setNcmBuscando(false);
    }
  }

  async function calcular(
    override?: { cClassTrib?: string; tipoCodigo?: "ncm" | "nbs"; codigo?: string }
  ) {
    const cClassTribUse = override?.cClassTrib ?? cClassTrib;
    const tipoCodigoUse = override?.tipoCodigo ?? tipoCodigo;
    const codigoUse = override?.codigo ?? codigo;
    setCarregando(true);
    setErro(null);
    setErroMotor(null);
    setResultado(null);
    try {
      const r = await fetch("/api/calcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valor, cClassTrib: cClassTribUse, cst, tipoCodigo: tipoCodigoUse, codigo: codigoUse, uf, municipio,
          data, cbs, ibsEstadual: ibsE, ibsMunicipal: ibsM, regime,
          gov: govOn ? { tpEnteGov: Number(tpEnteGov), tpOperGov: Number(tpOperGov) } : null,
          sn: regime === "simples" ? { tpDoc: snTpDoc, CRT: snCRT, pIBSSN: snPIBS, pCBSSN: snPCBS } : null,
        }),
      });
      const j = await r.json();
      if (j.engineError) {
        setErroMotor(j.engineError);
        setResultado(null);
      } else {
        setResultado(j);
      }
    } catch (e: any) {
      setErro("Falha de conexão ao calcular. Tente novamente.");
    } finally {
      setCarregando(false);
    }
  }

  // Traduz o aviso do motor (422) para linguagem clara e, quando possível,
  // sugere/aplica uma combinação válida. Baseado no campo "type" devolvido
  // pelo próprio motor oficial — não inventa regra.
  function interpretarErroMotor(eng: any): {
    titulo: string;
    dica: string;
    textoBotao?: string;
    corrigir?: () => void;
  } {
    const tipo = String(eng?.type ?? "");
    const detail = String(eng?.detail ?? eng?.title ?? "O motor recusou o cálculo.");

    if (tipo.includes("ncm-nao-vinculada") || tipo.includes("nbs-nao-vinculada")) {
      return {
        titulo: "Combinação inválida: o código não está vinculado a essa classificação.",
        dica:
          `${detail} Essa classificação só vale para os códigos que a Receita vinculou a ela. ` +
          "Para calcular com tributação integral, use a classificação 000001 (aceita qualquer NCM/NBS). " +
          "Se o produto realmente tem benefício, confirme o código correto previsto no anexo da classificação.",
        textoBotao: "Usar 000001 (tributação integral) e recalcular",
        corrigir: () => { setCClassTrib("000001"); calcular({ cClassTrib: "000001" }); },
      };
    }
    if (tipo.includes("nbs-completo-nao-informado")) {
      return {
        titulo: "Essa classificação é de serviço — exige código NBS.",
        dica:
          "A classificação informada é de serviço. Mude o \"Tipo de código\" para NBS (serviço) " +
          "e informe o código NBS completo do serviço.",
        textoBotao: "Mudar \"Tipo de código\" para NBS",
        corrigir: () => { setTipoCodigo("nbs"); setCodigo(""); setErroMotor(null); },
      };
    }
    if (tipo.includes("ncm-completo-nao-informado")) {
      return {
        titulo: "Essa classificação é de mercadoria — exige NCM completo (8 dígitos).",
        dica:
          "Mude o \"Tipo de código\" para NCM (mercadoria) e informe/busque o NCM completo do produto.",
        textoBotao: "Mudar \"Tipo de código\" para NCM",
        corrigir: () => { setTipoCodigo("ncm"); setCodigo(""); setErroMotor(null); },
      };
    }
    return { titulo: eng?.title ? String(eng.title) : "O motor recusou o cálculo.", dica: detail };
  }

  const classif: Classif | null = resultado?.classificacao ?? null;
  const g =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.gIBSCBS ?? null;
  const mem =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.memoriaCalculo ?? null;

  const num = (s: any) => (s == null ? 0 : Number(s));
  const snTot = resultado?.calculoSimples?.total ?? null;
  const totGov = resultado?.calculo?.total?.tribCalc?.IBSCBSTot;
  const vDev =
    num(totGov?.gCBS?.vDevTrib) +
    num(totGov?.gIBS?.gIBSUF?.vDevTrib) +
    num(totGov?.gIBS?.gIBSMun?.vDevTrib);

  return (
    <main style={st.wrap}>
      <h1 style={st.h1}>RTC Calculadora</h1>
      <p style={st.sub}>
        CBS · IBS · Imposto Seletivo — cálculo pelo motor oficial da Receita
        Federal, com a fundamentação da LC 214/2025.
      </p>

      <div style={st.abas}>
        <button style={{ ...st.aba, ...(aba === "calc" ? st.abaOn : {}) }} onClick={() => setAba("calc")}>
          Calculadora
        </button>
        <button style={{ ...st.aba, ...(aba === "mestra" ? st.abaOn : {}) }} onClick={() => setAba("mestra")}>
          Tabela mestra (NCM)
        </button>
      </div>

      {aba === "mestra" && <Mestra />}

      {aba === "calc" && (
      <>
      <div style={st.card}>
        <h2 style={st.h2}>1. Classificação da operação</h2>
        <label style={st.lbl}>Descreva a operação em português (a IA encontra a classificação)</label>
        <div style={{ display: "flex", gap: 8 }}>
          <input
            style={st.input}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="ex.: advocacia, mensalidade de escola, venda de remédio…"
            onKeyDown={(e) => e.key === "Enter" && buscar()}
          />
          <button style={st.btnSec} onClick={buscar} disabled={buscando}>
            {buscando ? "Buscando…" : "Buscar"}
          </button>
        </div>
        {buscaMsg && <div style={st.erro}>{buscaMsg}</div>}
        {sugestoes.length > 0 && (
          <div style={st.sug}>
            {sugestoes.map((s) => (
              <div key={s.cltr_cd} style={st.sugItem} onClick={() => escolher(s)}>
                <div><b>{s.cltr_cd}</b> — {s.cltr_descricao}{s.cltr_anexo ? ` (Anexo ${s.cltr_anexo})` : ""}</div>
                {s.motivo && <div style={{ color: "#6b7280", fontSize: 12, marginTop: 3 }}>{s.motivo}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={st.card}>
        <h2 style={st.h2}>2. Dados da operação</h2>
        <label style={st.lbl}>Regime da empresa</label>
        <select style={st.input} value={regime} onChange={(e) => setRegime(e.target.value)}>
          <option value="real">Lucro Real (regime regular)</option>
          <option value="presumido">Lucro Presumido (regime regular)</option>
          <option value="simples">Simples Nacional</option>
        </select>
        <p style={st.hint}>
          Para CBS/IBS, Lucro Real e Lucro Presumido são idênticos (regime regular).
          Simples Nacional tem motor oficial próprio.
        </p>
        {regime === "simples" && (
          <>
            <div style={{ ...st.grid, marginTop: 6 }}>
              <Field label="Tipo de documento">
                <select style={st.input} value={snTpDoc} onChange={(e) => setSnTpDoc(e.target.value)}>
                  <option value="55">NF-e (55)</option>
                  <option value="65">NFC-e (65)</option>
                </select>
              </Field>
              <Field label="CRT">
                <select style={st.input} value={snCRT} onChange={(e) => setSnCRT(e.target.value)}>
                  <option value="1">Simples Nacional</option>
                  <option value="2">Simples — excesso de sublimite</option>
                </select>
              </Field>
              <Field label="Alíq. efetiva Simples — IBS (pIBSSN %)">
                <input style={st.input} value={snPIBS} onChange={(e) => setSnPIBS(e.target.value)} placeholder="da apuração do Simples" />
              </Field>
              <Field label="Alíq. efetiva Simples — CBS (pCBSSN %)">
                <input style={st.input} value={snPCBS} onChange={(e) => setSnPCBS(e.target.value)} placeholder="da apuração do Simples" />
              </Field>
            </div>
            <p style={st.hint}>
              As alíquotas efetivas do Simples (IBS e CBS) vêm da sua apuração do Simples (anexo/faixa).
              O motor aplica sobre elas as regras da RTC. Esta versão cobre NF-e/NFC-e (mercadorias).
            </p>
          </>
        )}
        <div style={{ ...st.grid, marginTop: 10 }}>
          <Field label="Valor da operação (R$)"><input style={st.input} value={valor} onChange={(e) => setValor(e.target.value)} /></Field>
          <Field label="cClassTrib"><input style={st.input} value={cClassTrib} onChange={(e) => { setCClassTrib(e.target.value); setCst(e.target.value.slice(0, 3)); }} /></Field>
          <Field label="CST"><input style={st.input} value={cst} onChange={(e) => setCst(e.target.value)} /></Field>
          <Field label="Tipo de código">
            <select style={st.input} value={tipoCodigo} onChange={(e) => setTipoCodigo(e.target.value as any)}>
              <option value="nbs">NBS (serviço)</option>
              <option value="ncm">NCM (mercadoria)</option>
            </select>
          </Field>
          <Field label="Código NCM/NBS (opcional)"><input style={st.input} value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="deixe vazio p/ automático (serviços)" /></Field>
          <Field label="UF"><input style={st.input} value={uf} onChange={(e) => setUf(e.target.value)} /></Field>
          <Field label="Município (IBGE)"><input style={st.input} value={municipio} onChange={(e) => setMunicipio(e.target.value)} /></Field>
          <Field label="Data do fato gerador"><input style={st.input} value={data} onChange={(e) => setData(e.target.value)} /></Field>
          <Field label="CBS nominal (%)"><input style={st.input} value={cbs} onChange={(e) => setCbs(e.target.value)} /></Field>
          <Field label="IBS estadual (%)"><input style={st.input} value={ibsE} onChange={(e) => setIbsE(e.target.value)} /></Field>
          <Field label="IBS municipal (%)"><input style={st.input} value={ibsM} onChange={(e) => setIbsM(e.target.value)} /></Field>
        </div>
        {tipoCodigo === "ncm" && (
          <div style={{ marginTop: 10 }}>
            <label style={st.lbl}>Buscar o NCM do produto (mercadoria exige NCM completo)</label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                style={st.input}
                value={ncmBusca}
                onChange={(e) => setNcmBusca(e.target.value)}
                placeholder="ex.: sabão, detergente, 3401…"
                onKeyDown={(e) => e.key === "Enter" && buscarNcm()}
              />
              <button style={st.btnSec} onClick={buscarNcm} disabled={ncmBuscando}>
                {ncmBuscando ? "Buscando..." : "Buscar NCM"}
              </button>
            </div>
            {codigo && <div style={{ ...st.badge, marginTop: 8 }}>NCM selecionado: {codigo}</div>}
            {ncmSug.length > 0 && (
              <div style={st.sug}>
                {ncmSug.map((n: any) => (
                  <div
                    key={n.ncm_cd}
                    style={st.sugItem}
                    onClick={() => { setCodigo(n.ncm_cd); setNcmSug([]); setNcmBusca(""); setNcmMsg(null); }}
                  >
                    <b>{n.ncm_cd}</b> — {n.ncm_descricao}
                  </div>
                ))}
              </div>
            )}
            {ncmMsg && (
              <div style={{ ...st.lbl, marginTop: 8 }}>{ncmMsg}</div>
            )}
          </div>
        )}

        <p style={st.hint}>
          Alíquota nominal da CBS é editável. O Senado fixou a referência de 2027
          em 10,5% (Resolução SF nº 61/2026); a alíquota-padrão aplicada em
          2027/2028 é 10,4% (referência − 0,1 p.p. de transição). Redutor das
          compras governamentais em 2027: 39,7%.
        </p>

        <label className="g" style={{ ...st.toggle, marginTop: 16 }}>
          <input type="checkbox" checked={govOn} onChange={(e) => setGovOn(e.target.checked)} />
          Fornecimento ao governo (compra governamental)
        </label>
        {govOn && (
          <div style={st.grid}>
            <Field label="Ente público">
              <select style={st.input} value={tpEnteGov} onChange={(e) => setTpEnteGov(e.target.value)}>
                <option value="1">União</option>
                <option value="2">Estado</option>
                <option value="3">Distrito Federal</option>
                <option value="4">Município</option>
                <option value="5">Consórcio Público</option>
                <option value="6">Comitê Gestor do IBS</option>
              </select>
            </Field>
            <Field label="Tipo de operação governamental">
              <select style={st.input} value={tpOperGov} onChange={(e) => setTpOperGov(e.target.value)}>
                <option value="1">Fornecimento com pagamento posterior</option>
                <option value="2">Recebimento do pagamento, fornecimento já realizado</option>
                <option value="3">Fornecimento com pagamento já realizado</option>
                <option value="4">Recebimento do pagamento, fornecimento posterior</option>
                <option value="5">Fornecimento e recebimento concomitantes</option>
              </select>
            </Field>
          </div>
        )}

        <button style={{ ...st.btn, marginTop: 16 }} onClick={() => calcular()} disabled={carregando}>
          {carregando ? "Calculando…" : "Calcular"}
        </button>
      </div>

      {erro && <div style={st.erro}>{erro}</div>}
      {erroMotor && (() => {
        const info = interpretarErroMotor(erroMotor);
        return (
          <div style={st.erro}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>⚠ {info.titulo}</div>
            {info.dica && <div style={{ marginBottom: info.corrigir ? 10 : 0 }}>{info.dica}</div>}
            {info.corrigir && (
              <button style={st.btnSec} onClick={info.corrigir}>{info.textoBotao}</button>
            )}
          </div>
        );
      })()}
      {resultado?.avisoRegime && (
        <div style={{ background: "#2a2113", border: "1px solid #6b5420", color: "#f5d58a", borderRadius: 8, padding: "10px 12px", marginBottom: 16, fontSize: 12.5 }}>
          {resultado.avisoRegime}
        </div>
      )}

      {classif && (
        <div style={st.card}>
          <h2 style={st.h2}>Classificação</h2>
          <p style={{ margin: "4px 0" }}>
            <b>{classif.cClassTrib}</b> — {classif.descricao}
            {classif.anexo ? ` (Anexo ${classif.anexo})` : ""}
          </p>
          {classif.artigo && (
            <span style={st.badge}>Fundamentação: {classif.artigo} — LC 214/2025</span>
          )}
          {classif.reducoes.length > 0 && (
            <p style={{ marginTop: 10, color: "#9aa4b2" }}>
              Redução: {classif.reducoes.map((r) => `${r.reducao}% (${r.tributo})`).join(" · ")}
            </p>
          )}
        </div>
      )}

      {g && (
        <div style={st.card}>
          <h2 style={st.h2}>Cálculo (motor oficial)</h2>
          <table style={st.table}>
            <thead>
              <tr><th style={st.th}>Tributo</th><th style={st.th}>Nominal</th><th style={st.th}>Redução</th><th style={st.th}>Efetiva</th><th style={st.thR}>Valor</th></tr>
            </thead>
            <tbody>
              <Row nome="CBS" nominal={g.gCBS?.pCBS} red={g.gCBS?.gRed?.pRedAliq} efet={g.gCBS?.gRed?.pAliqEfet} valor={num(g.gCBS?.vCBS)} />
              <Row nome="IBS estadual" nominal={g.gIBSUF?.pIBSUF} red={g.gIBSUF?.gRed?.pRedAliq} efet={g.gIBSUF?.gRed?.pAliqEfet} valor={num(g.gIBSUF?.vIBSUF)} />
              <Row nome="IBS municipal" nominal={g.gIBSMun?.pIBSMun} red={g.gIBSMun?.gRed?.pRedAliq} efet={g.gIBSMun?.gRed?.pAliqEfet} valor={num(g.gIBSMun?.vIBSMun)} />
            </tbody>
            <tfoot>
              <tr>
                <td style={st.tdTot} colSpan={4}>Total de tributos</td>
                <td style={st.tdTotR}>{brl(num(g.gCBS?.vCBS) + num(g.vIBS))}</td>
              </tr>
            </tfoot>
          </table>
          <p style={st.base}>Base de cálculo: {brl(num(g.vBC))}</p>
          {(govOn || vDev > 0) && (
            <p style={st.base}>
              Compra governamental · redutor vigente:{" "}
              <b>{resultado?.redutorGov != null ? `${resultado.redutorGov}%` : "—"}</b>
              {" "}· devolução ao ente (vDevTrib): <b>{brl(vDev)}</b>
            </p>
          )}
          {mem?.cbs && <p style={st.mem}>{mem.cbs}</p>}
        </div>
      )}

      {resultado?.regime === "simples" && resultado?.calculoSimples && !snTot && (
        <div style={st.card}>
          <h2 style={st.h2}>Simples — retorno do motor</h2>
          <p style={st.base}>
            O motor não retornou um total (verifique se pIBSSN e pCBSSN foram
            preenchidos). Resposta recebida:
          </p>
          <pre style={{ ...st.mem, whiteSpace: "pre-wrap", maxHeight: 320, overflow: "auto" }}>
            {JSON.stringify(resultado.calculoSimples, null, 2)?.slice(0, 2000)}
          </pre>
        </div>
      )}

      {snTot && (
        <div style={st.card}>
          <h2 style={st.h2}>Cálculo Simples Nacional (motor oficial)</h2>
          <table style={st.table}>
            <thead><tr><th style={st.th}>Tributo</th><th style={st.thR}>Valor</th></tr></thead>
            <tbody>
              <tr><td style={st.td}>IBS (Simples)</td><td style={st.tdR}>{brl(num(snTot.vIBSSNtot))}</td></tr>
              <tr><td style={st.td}>CBS (Simples)</td><td style={st.tdR}>{brl(num(snTot.vCBSSNtot))}</td></tr>
            </tbody>
            <tfoot>
              <tr><td style={st.tdTot}>Total</td><td style={st.tdTotR}>{brl(num(snTot.vIBSSNtot) + num(snTot.vCBSSNtot))}</td></tr>
            </tfoot>
          </table>
          <p style={st.base}>Base de cálculo: {brl(num(snTot.vBC))}</p>
        </div>
      )}
      </>
      )}

      <p style={st.foot}>
        Ferramenta de apoio. Motor e tabelas oficiais da Receita Federal (LC
        214/2025). Não substitui o contador responsável, que valida e assina.
      </p>
    </main>
  );
}

const FILTROS_MESTRA = [
  { id: "todos", label: "Todos" },
  { id: "beneficio", label: "Com benefício" },
  { id: "cem", label: "Zeram (100%)" },
  { id: "sessenta", label: "Redução 60%" },
  { id: "condicional", label: "Conferir condição" },
  { id: "integral", label: "Integral" },
];

function Mestra() {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [pagina, setPagina] = useState(1);
  const [itens, setItens] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [sel, setSel] = useState<any>(null);
  const LIM = 50;

  const buscar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await fetch(
        `/api/ncm?modo=mestra&q=${encodeURIComponent(q)}&filtro=${filtro}&pagina=${pagina}`
      );
      const j = await r.json();
      setItens(j.itens ?? []);
      setTotal(j.total ?? 0);
    } catch {
      setItens([]);
      setTotal(0);
    } finally {
      setCarregando(false);
    }
  }, [q, filtro, pagina]);

  useEffect(() => {
    const t = setTimeout(buscar, 250);
    return () => clearTimeout(t);
  }, [buscar]);
  useEffect(() => {
    setPagina(1);
  }, [q, filtro]);

  const totPag = Math.max(1, Math.ceil(total / LIM));
  const selo = (r: any) =>
    r.reducao_cbs >= 100 ? (
      <span style={{ ...st.selo, ...st.seloZera }}>Zera (100%)</span>
    ) : r.reducao_cbs > 0 ? (
      <span style={{ ...st.selo, ...st.seloRed }}>−{r.reducao_cbs}%</span>
    ) : (
      <span style={{ ...st.selo, ...st.seloInt }}>Integral</span>
    );

  return (
    <div style={st.card}>
      <h2 style={st.h2}>Tabela mestra — CBS / IBS por NCM</h2>
      <p style={st.hint}>
        10.516 NCMs vigentes em 2027 · 1.784 com benefício (711 zeram, 1.073 a 60%). Base oficial
        da Receita (LC 214/2025). Clique num NCM para ver a ficha.
      </p>
      <input
        style={{ ...st.input, marginTop: 10 }}
        placeholder="Buscar por produto ou NCM (ex.: sabao, feijao, 8471…)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div style={st.chips}>
        {FILTROS_MESTRA.map((f) => (
          <button
            key={f.id}
            style={{ ...st.chip, ...(filtro === f.id ? st.chipOn : {}) }}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div style={{ ...st.base, margin: "10px 2px 4px" }}>
        {carregando ? "Buscando…" : `${total.toLocaleString("pt-BR")} NCM(s)`}
      </div>
      <div style={{ border: "1px solid #2d3340", borderRadius: 8, overflow: "hidden" }}>
        <table style={st.table}>
          <thead>
            <tr>
              <th style={st.th}>NCM</th>
              <th style={st.th}>Descrição</th>
              <th style={st.th}>Benefício (CBS)</th>
              <th style={st.th}>Classif./Anexo</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((r) => (
              <tr key={r.ncm_cd} style={{ cursor: "pointer" }} onClick={() => setSel(r)}>
                <td style={{ ...st.td, fontFamily: "monospace" }}>{r.ncm_cd}</td>
                <td style={st.td}>
                  {r.ncm_descricao}
                  {r.condicional && (
                    <span style={{ display: "block", color: "#f0b429", fontSize: 11, fontWeight: 700, marginTop: 3 }}>
                      ⚠ conferir condição
                    </span>
                  )}
                </td>
                <td style={st.td}>{selo(r)}</td>
                <td style={{ ...st.td, color: "#9aa4b2", fontSize: 12 }}>
                  {r.cclasstrib ? `${r.cclasstrib}${r.anexo ? ` · Anexo ${r.anexo}` : ""}` : "—"}
                </td>
              </tr>
            ))}
            {!carregando && itens.length === 0 && (
              <tr>
                <td style={st.td} colSpan={4}>
                  Nenhum NCM encontrado para esse filtro/busca.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
        <button style={st.btnSec} disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
          ← Anterior
        </button>
        <span style={{ color: "#9aa4b2", fontSize: 13 }}>
          Página {pagina} de {totPag}
        </span>
        <button style={st.btnSec} disabled={pagina >= totPag} onClick={() => setPagina((p) => p + 1)}>
          Próxima →
        </button>
      </div>

      {sel && (
        <div style={st.overlay} onClick={() => setSel(null)}>
          <div style={st.ficha} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontFamily: "monospace", fontSize: 18 }}>{sel.ncm_cd}</span>
              <button style={st.fechar} onClick={() => setSel(null)}>
                ✕
              </button>
            </div>
            <p style={{ color: "#c4ccd8", fontSize: 14, margin: "8px 0 14px", lineHeight: 1.5 }}>
              {sel.ncm_descricao}
            </p>
            <FichaLinha rot="Benefício CBS" val={selo(sel)} />
            <FichaLinha rot="Redução IBS" val={sel.reducao_ibs > 0 ? `−${sel.reducao_ibs}%` : "—"} />
            <FichaLinha
              rot="Classificação"
              val={
                sel.cclasstrib ? (
                  <span style={{ textAlign: "right", display: "inline-block" }}>
                    <b>{sel.cclasstrib}</b>
                    <br />
                    <span style={{ color: "#9aa4b2", fontSize: 12 }}>{sel.classificacao}</span>
                  </span>
                ) : (
                  "Tributação integral (000001)"
                )
              }
            />
            <FichaLinha rot="Anexo" val={sel.anexo ? `Anexo ${sel.anexo} (LC 214/2025)` : "—"} />
            {sel.condicional && (
              <div style={{ marginTop: 14, padding: "10px 12px", borderRadius: 8, background: "#2a2113", color: "#f0b429", fontSize: 12.5, lineHeight: 1.5 }}>
                ⚠ Conferir condição: este NCM cai em uma exceção da regra geral do seu grupo. Confirme o
                enquadramento exato antes de aplicar.
              </div>
            )}
            <p style={{ marginTop: 10, color: "#6b7280", fontSize: 11.5, lineHeight: 1.5 }}>
              Valores de referência (base oficial). Validar com o contador responsável.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function FichaLinha({ rot, val }: { rot: string; val: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0", borderTop: "1px solid #222733" }}>
      <span style={{ color: "#9aa4b2", fontSize: 13 }}>{rot}</span>
      <span>{val}</span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={st.lbl}>{label}</label>
      {children}
    </div>
  );
}

function Row({ nome, nominal, red, efet, valor }: any) {
  return (
    <tr>
      <td style={st.td}>{nome}</td>
      <td style={st.td}>{nominal ?? "—"}%</td>
      <td style={st.td}>{red ?? "0.00"}%</td>
      <td style={st.td}>{efet ?? "—"}%</td>
      <td style={st.tdR}>{brl(Number(valor || 0))}</td>
    </tr>
  );
}

const st: Record<string, React.CSSProperties> = {
  wrap: { maxWidth: 820, margin: "40px auto", padding: "0 18px", color: "#e6e9ef", fontFamily: "system-ui, sans-serif" },
  h1: { fontSize: 26, margin: "0 0 4px" },
  sub: { color: "#9aa4b2", fontSize: 14, marginBottom: 22 },
  card: { background: "#1a1e26", border: "1px solid #2d3340", borderRadius: 12, padding: 18, marginBottom: 16 },
  h2: { fontSize: 13, textTransform: "uppercase", letterSpacing: ".05em", color: "#9aa4b2", margin: "0 0 12px" },
  lbl: { display: "block", fontSize: 12.5, color: "#9aa4b2", margin: "8px 0 4px" },
  input: { width: "100%", background: "#222733", border: "1px solid #2d3340", color: "#e6e9ef", borderRadius: 8, padding: "9px 11px", fontSize: 14 },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 },
  btn: { marginTop: 14, background: "#4f9cff", color: "#fff", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 15, cursor: "pointer", fontWeight: 600 },
  btnSec: { background: "#222733", color: "#e6e9ef", border: "1px solid #2d3340", borderRadius: 8, padding: "9px 16px", cursor: "pointer" },
  sug: { marginTop: 8, border: "1px solid #2d3340", borderRadius: 8, overflow: "hidden" },
  sugItem: { padding: "9px 11px", fontSize: 13.5, cursor: "pointer", borderBottom: "1px solid #2d3340" },
  hint: { fontSize: 12, color: "#9aa4b2", marginTop: 10 },
  erro: { background: "#2a1313", border: "1px solid #6b2020", color: "#ff9b9b", borderRadius: 8, padding: "10px 12px", marginBottom: 16, fontSize: 12.5, wordBreak: "break-word" },
  badge: { display: "inline-block", fontSize: 12.5, background: "#17314f", color: "#cfe3ff", border: "1px solid #2b5488", borderRadius: 20, padding: "3px 12px" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  th: { textAlign: "left", color: "#9aa4b2", fontSize: 12, fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #2d3340" },
  thR: { textAlign: "right", color: "#9aa4b2", fontSize: 12, fontWeight: 600, padding: "6px 8px", borderBottom: "1px solid #2d3340" },
  td: { padding: "8px", borderBottom: "1px solid #222733" },
  tdR: { padding: "8px", borderBottom: "1px solid #222733", textAlign: "right", fontVariantNumeric: "tabular-nums" },
  tdTot: { padding: "10px 8px", fontWeight: 600 },
  tdTotR: { padding: "10px 8px", textAlign: "right", fontWeight: 700, fontSize: 16 },
  base: { color: "#9aa4b2", fontSize: 13, marginTop: 10 },
  mem: { color: "#9aa4b2", fontSize: 12.5, marginTop: 8, lineHeight: 1.6, borderTop: "1px solid #2d3340", paddingTop: 10 },
  foot: { color: "#6b7280", fontSize: 11.5, marginTop: 20, lineHeight: 1.6 },
  abas: { display: "flex", gap: 8, marginBottom: 16 },
  aba: { padding: "9px 16px", borderRadius: 8, background: "#1a1e26", border: "1px solid #2d3340", color: "#c4ccd8", cursor: "pointer", fontSize: 14 },
  abaOn: { background: "#4f9cff", borderColor: "#4f9cff", color: "#fff", fontWeight: 600 },
  chips: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: { padding: "6px 12px", borderRadius: 999, background: "#222733", border: "1px solid #2d3340", color: "#c4ccd8", fontSize: 13, cursor: "pointer" },
  chipOn: { background: "#1d4ed8", borderColor: "#1d4ed8", color: "#fff" },
  selo: { display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700, whiteSpace: "nowrap" },
  seloZera: { background: "#0f3d2e", color: "#45d39a" },
  seloRed: { background: "#0e2f3a", color: "#4fd0e0" },
  seloInt: { background: "#232834", color: "#8a94a4" },
  overlay: { position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50 },
  ficha: { width: "100%", maxWidth: 460, background: "#12151c", border: "1px solid #2d3340", borderRadius: 14, padding: 20 },
  fechar: { background: "none", border: "none", color: "#9aa4b2", fontSize: 18, cursor: "pointer" },
};
