"use client";

import { useState } from "react";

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
  const [cbs, setCbs] = useState("8.8");
  const [ibsE, setIbsE] = useState("0.05");
  const [ibsM, setIbsM] = useState("0.05");
  const [govOn, setGovOn] = useState(false);
  const [tpEnteGov, setTpEnteGov] = useState("1");
  const [tpOperGov, setTpOperGov] = useState("1");

  const [busca, setBusca] = useState("");
  const [sugestoes, setSugestoes] = useState<any[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [buscaMsg, setBuscaMsg] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);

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

  async function calcular() {
    setCarregando(true);
    setErro(null);
    setResultado(null);
    try {
      const r = await fetch("/api/calcular", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valor, cClassTrib, cst, tipoCodigo, codigo, uf, municipio,
          data, cbs, ibsEstadual: ibsE, ibsMunicipal: ibsM,
          gov: govOn ? { tpEnteGov: Number(tpEnteGov), tpOperGov: Number(tpOperGov) } : null,
        }),
      });
      const j = await r.json();
      if (j.engineError) setErro(JSON.stringify(j.engineError));
      setResultado(j);
    } catch (e: any) {
      setErro(String(e));
    } finally {
      setCarregando(false);
    }
  }

  const classif: Classif | null = resultado?.classificacao ?? null;
  const g =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.gIBSCBS ?? null;
  const mem =
    resultado?.calculo?.objetos?.[0]?.tribCalc?.IBSCBS?.memoriaCalculo ?? null;

  const num = (s: any) => (s == null ? 0 : Number(s));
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
        <div style={st.grid}>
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
        <p style={st.hint}>
          Alíquota nominal da CBS é editável. Referência de 2027 ainda pendente de
          resolução do Senado (TCU calculou 11,3%); os exemplos oficiais usam 8,8%.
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

        <button style={{ ...st.btn, marginTop: 16 }} onClick={calcular} disabled={carregando}>
          {carregando ? "Calculando…" : "Calcular"}
        </button>
      </div>

      {erro && <div style={st.erro}>Aviso do motor: {erro}</div>}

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
              Compra governamental · devolução de tributos ao ente (vDevTrib): <b>{brl(vDev)}</b>
            </p>
          )}
          {mem?.cbs && <p style={st.mem}>{mem.cbs}</p>}
        </div>
      )}

      <p style={st.foot}>
        Ferramenta de apoio. Motor e tabelas oficiais da Receita Federal (LC
        214/2025). Não substitui o contador responsável, que valida e assina.
      </p>
    </main>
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
};
