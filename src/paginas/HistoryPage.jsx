import Badge from "../componentes/comuns/Badge";
import DeviceIcon from "../componentes/comuns/DeviceIcon";
import Icon from "../componentes/comuns/Icon";
import exportarEmprestimos from "../utilitarios/exportarEmprestimos";
import { useState } from "react";

export default function HistoryPage({ history, canClearHistory = false, onClearHistory }) {
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);
  const [apagando, setApagando] = useState(false);
  const [erroLimpeza, setErroLimpeza] = useState("");

  function handleClearHistory() {
    setErroLimpeza("");
    setConfirmacaoAberta(true);
  }

  function fecharConfirmacao() {
    if (!apagando) setConfirmacaoAberta(false);
  }

  async function confirmarLimpezaHistorico() {
    setApagando(true);
    setErroLimpeza("");
    try {
      await onClearHistory();
      setConfirmacaoAberta(false);
    } catch (error) {
      setErroLimpeza(error.message || "Não foi possível apagar o histórico.");
    } finally {
      setApagando(false);
    }
  }

  return (
    <div className="page-content">
      <div className="page-intro">
        <div>
          <span className="eyebrow">{canClearHistory ? "HISTÓRICO GERAL" : "SEU HISTÓRICO"}</span>
          <h2>Histórico de empréstimos</h2>
          <p>
            {canClearHistory
              ? "Consulte os empréstimos devolvidos de todos os usuários."
              : "Confira todos os aparelhos que você já utilizou."}
          </p>
        </div>
        <div className="history-actions">
          {canClearHistory && (
            <button
              className="outline-button history-clear-button"
              type="button"
              disabled={history.length === 0}
              onClick={handleClearHistory}
            >
              Apagar histórico
            </button>
          )}
          <button
            className="outline-button"
            type="button"
            disabled={history.length === 0}
            onClick={() => exportarEmprestimos(history, "historico-emprestimos-agenda-lmt.csv")}
          >
            <Icon name="download" /> Exportar lista
          </button>
        </div>
      </div>
      <div className="table-wrap history-table">
        <table>
          <thead>
            <tr>
              <th>Aparelho</th>
              <th>Qtd.</th>
              <th>Sala de aula</th>
              <th>Retirada</th>
              <th>Devolução</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {history.length === 0 ? (
              <tr>
                <td colSpan="6" className="empty-cell">
                  Nenhum empréstimo concluído no histórico.
                </td>
              </tr>
            ) : history.map((item) => (
              <tr key={item.id}>
                <td>
                  <div className="device-cell">
                    <span className="mini-device"><DeviceIcon name={item.device} /></span>
                    <strong>{item.device}</strong>
                  </div>
                </td>
                <td>{item.qty}</td>
                <td>{item.room}</td>
                <td>{item.date}</td>
                <td>{item.returned}</td>
                <td>
                  <Badge tone="green">{item.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {canClearHistory && confirmacaoAberta && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) fecharConfirmacao();
          }}
        >
          <section
            className="modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-history-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              type="button"
              aria-label="Fechar confirmação"
              disabled={apagando}
              onClick={fecharConfirmacao}
            >
              ×
            </button>
            <span className="eyebrow">CONFIRMAR AÇÃO</span>
            <h2 id="clear-history-title">Apagar histórico?</h2>
            <p className="modal-subtitle">
              Serão apagados {history.length} registros de empréstimos devolvidos. Essa ação não pode ser desfeita. Empréstimos em andamento serão mantidos.
            </p>
            {erroLimpeza && <p className="form-error" role="alert">{erroLimpeza}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 24 }}>
              <button
                className="outline-button"
                type="button"
                disabled={apagando}
                onClick={fecharConfirmacao}
              >
                Cancelar
              </button>
              <button
                className="primary-button"
                type="button"
                disabled={apagando}
                onClick={confirmarLimpezaHistorico}
              >
                {apagando ? "Apagando…" : "Apagar histórico"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
