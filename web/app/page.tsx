"use client";
import { useCallback, useEffect, useState } from "react";

type Row = {
  ncm_cd: string;
  ncm_descricao: string;
  cclasstrib: string | null;
  classificacao: string | null;
  anexo: string | null;
  reducao_cbs: number;
  reducao_ibs: number;
  tem_beneficio: boolean;
  condicional: boolean;
  total?: number;
};

const FILTROS: { id: string; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "beneficio", label: "Com benefício" },
  { id: "cem", label: "Zeram (100%)" },
  { id: "sessenta", label: "Redução 60%" },
  { id: "condicional", label: "Conferir condição" },
  { id: "integral", label: "Integral" },
];
const LIMITE = 50;

export default function Mestra() {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState("todos");
  const [pagina, setPagina] = useState(1);
  const [itens, setItens] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [sel, setSel] = useState<Row | null>(null);

  const buscar = useCallback(async () => {
    setCarregando(true);
    try {
      const u = `/api/mestra?q=${encodeURIComponent(q)}&filtro=${filtro}&pagina=${pagina}`;
      const r = await fetch(u);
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

  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));

  function seloReducao(r: Row) {
    if (r.reducao_cbs >= 100) return <span style={{ ...st.selo, ...st.seloZera }}>Zera (100%)</span>;
    if (r.reducao_cbs > 0) return <span style={{ ...st.selo, ...st.seloRed }}>−{r.reducao_cbs}%</span>;
    return <span style={{ ...st.selo, ...st.seloInt }}>Integral</span>;
  }

  return (
    <div style={st.wrap}>
      <div style={st.head}>
        <div>
          <h1 style={st.h1}>Tabela mestra — CBS / IBS por NCM</h1>
          <p style={st.sub}>
            10.516 NCMs vigentes em 2027 · 1.784 com benefício (711 zeram, 1.073 a 60%). Base
            oficial da Receita (LC 214/2025). Não substitui o contador responsável.
          </p>
        </div>
        <a href="/" style={st.volta}>← Calculadora</a>
      </div>

      <input
        style={st.busca}
        placeholder="Buscar por produto ou NCM (ex.: sabao, feijao, 8471...)"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div style={st.chips}>
        {FILTROS.map((f) => (
          <button
            key={f.id}
            style={{ ...st.chip, ...(filtro === f.id ? st.chipOn : {}) }}
            onClick={() => setFiltro(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div style={st.info}>
        {carregando ? "Buscando..." : `${total.toLocaleString("pt-BR")} NCM(s)`}
      </div>

      <div style={st.tabelaWrap}>
        <table style={st.tabela}>
          <thead>
            <tr>
              <th style={st.th}>NCM</th>
              <th style={st.th}>Descrição</th>
              <th style={st.th}>Benefício (CBS)</th>
              <th style={st.th}>Classificação / Anexo</th>
              <th style={st.th}></th>
            </tr>
          </thead>
          <tbody>
            {itens.map((r) => (
              <tr key={r.ncm_cd} style={st.tr} onClick={() => setSel(r)}>
                <td style={{ ...st.td, fontFamily: "monospace" }}>{r.ncm_cd}</td>
                <td style={st.td}>
                  {r.ncm_descricao}
                  {r.condicional && <span style={st.flagCond}>⚠ conferir condição</span>}
                </td>
                <td style={st.td}>{seloReducao(r)}</td>
                <td style={{ ...st.td, color: "#9aa4b2", fontSize: 12 }}>
                  {r.cclasstrib ? `${r.cclasstrib}${r.anexo ? ` · Anexo ${r.anexo}` : ""}` : "—"}
                </td>
                <td style={{ ...st.td, color: "#5b6676" }}>›</td>
              </tr>
            ))}
            {!carregando && itens.length === 0 && (
              <tr>
                <td style={st.td} colSpan={5}>
                  Nenhum NCM encontrado para esse filtro/busca.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={st.pag}>
        <button style={st.btnPag} disabled={pagina <= 1} onClick={() => setPagina((p) => p - 1)}>
          ← Anterior
        </button>
        <span style={{ color: "#9aa4b2" }}>
          Página {pagina} de {totalPaginas}
        </span>
        <button
          style={st.btnPag}
          disabled={pagina >= totalPaginas}
          onClick={() => setPagina((p) => p + 1)}
        >
          Próxima →
        </button>
      </div>

      {sel && (
        <div style={st.overlay} onClick={() => setSel(null)}>
          <div style={st.ficha} onClick={(e) => e.stopPropagation()}>
            <div style={st.fichaTop}>
              <span style={{ fontFamily: "monospace", fontSize: 18 }}>{sel.ncm_cd}</span>
              <button style={st.fechar} onClick={() => setSel(null)}>
                ✕
              </button>
            </div>
            <p style={st.fichaDesc}>{sel.ncm_descricao}</p>
            <div style={st.linha}>
              <span style={st.rot}>Benefício CBS</span>
              <span>{seloReducao(sel)}</span>
            </div>
            <div style={st.linha}>
              <span style={st.rot}>Redução IBS</span>
              <span>{sel.reducao_ibs > 0 ? `−${sel.reducao_ibs}%` : "—"}</span>
            </div>
            <div style={st.linha}>
              <span style={st.rot}>Classificação</span>
              <span style={{ textAlign: "right" }}>
                {sel.cclasstrib ? (
                  <>
                    <b>{sel.cclasstrib}</b>
                    <br />
                    <span style={{ color: "#9aa4b2", fontSize: 12 }}>{sel.classificacao}</span>
                  </>
                ) : (
                  "Tributação integral (000001)"
                )}
              </span>
            </div>
            <div style={st.linha}>
              <span style={st.rot}>Anexo</span>
              <span>{sel.anexo ? `Anexo ${sel.anexo} (LC 214/2025)` : "—"}</span>
            </div>
            {sel.condicional && (
              <div style={st.aviso}>
                ⚠ Conferir condição: este NCM cai em uma exceção da regra geral do seu grupo.
                Confirme o enquadramento exato antes de aplicar.
              </div>
            )}
            <div style={st.avisoContador}>
              Valores de referência (base oficial). Validar com o contador responsável.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const st: { [k: string]: React.CSSProperties } = {
  wrap: { maxWidth: 1000, margin: "0 auto", padding: "24px 16px 60px", color: "#e6e9ee" },
  head: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16 },
  h1: { fontSize: 22, margin: "0 0 4px" },
  sub: { color: "#9aa4b2", fontSize: 13, margin: 0, maxWidth: 680, lineHeight: 1.5 },
  volta: { color: "#8ab4ff", textDecoration: "none", fontSize: 13, whiteSpace: "nowrap" },
  busca: {
    width: "100%", marginTop: 18, padding: "12px 14px", borderRadius: 10,
    background: "#161a22", border: "1px solid #2a3140", color: "#e6e9ee", fontSize: 15, boxSizing: "border-box",
  },
  chips: { display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 },
  chip: {
    padding: "6px 12px", borderRadius: 999, background: "#161a22", border: "1px solid #2a3140",
    color: "#c4ccd8", fontSize: 13, cursor: "pointer",
  },
  chipOn: { background: "#1d4ed8", borderColor: "#1d4ed8", color: "#fff" },
  info: { color: "#9aa4b2", fontSize: 13, margin: "14px 2px 6px" },
  tabelaWrap: { border: "1px solid #2a3140", borderRadius: 12, overflow: "hidden" },
  tabela: { width: "100%", borderCollapse: "collapse", fontSize: 14 },
  th: {
    textAlign: "left", padding: "10px 12px", background: "#161a22", color: "#9aa4b2",
    fontWeight: 600, fontSize: 12, borderBottom: "1px solid #2a3140",
  },
  tr: { cursor: "pointer", borderBottom: "1px solid #1d222c" },
  td: { padding: "10px 12px", verticalAlign: "top" },
  selo: { display: "inline-block", padding: "3px 9px", borderRadius: 999, fontSize: 12, fontWeight: 700 },
  seloZera: { background: "#0f3d2e", color: "#45d39a" },
  seloRed: { background: "#0e2f3a", color: "#4fd0e0" },
  seloInt: { background: "#232834", color: "#8a94a4" },
  flagCond: { display: "block", marginTop: 3, color: "#f0b429", fontSize: 11, fontWeight: 700 },
  pag: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 },
  btnPag: {
    padding: "8px 14px", borderRadius: 8, background: "#222733", border: "1px solid #2a3140",
    color: "#e6e9ee", cursor: "pointer", fontSize: 13,
  },
  overlay: {
    position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", display: "flex",
    alignItems: "center", justifyContent: "center", padding: 16, zIndex: 50,
  },
  ficha: {
    width: "100%", maxWidth: 480, background: "#12151c", border: "1px solid #2a3140",
    borderRadius: 14, padding: 20,
  },
  fichaTop: { display: "flex", justifyContent: "space-between", alignItems: "center" },
  fechar: { background: "none", border: "none", color: "#9aa4b2", fontSize: 18, cursor: "pointer" },
  fichaDesc: { color: "#c4ccd8", fontSize: 14, margin: "8px 0 16px", lineHeight: 1.5 },
  linha: {
    display: "flex", justifyContent: "space-between", gap: 16, padding: "10px 0",
    borderTop: "1px solid #1d222c",
  },
  rot: { color: "#9aa4b2", fontSize: 13 },
  aviso: {
    marginTop: 14, padding: "10px 12px", borderRadius: 8, background: "#2a230e",
    color: "#f0b429", fontSize: 12.5, lineHeight: 1.5,
  },
  avisoContador: { marginTop: 10, color: "#6b7585", fontSize: 11.5, lineHeight: 1.5 },
};
