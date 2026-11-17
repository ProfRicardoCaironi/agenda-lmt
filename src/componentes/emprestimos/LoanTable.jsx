import Badge from "../comuns/Badge";
import DeviceIcon from "../comuns/DeviceIcon";
import rotuloStatusEmprestimo from "../../utilitarios/rotuloStatusEmprestimo";

export default function LoanTable({
  rows,
  compact = false,
  onReturn,
  canReturn,
  onReceipt,
}) {
  return (
    <div className={`table-wrap ${compact ? "compact-table" : ""}`}>
      <table>
        <thead>
          <tr>
            <th>Aparelho</th>
            <th>Responsável</th>
            <th>Qtd.</th>
            <th>Sala de aula</th>
            <th>Função</th>
            <th>Data</th>
            <th>Devolução prevista</th>
            <th>Status</th>
            {(onReturn || onReceipt) && <th>Ações</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={onReturn || onReceipt ? 9 : 8} className="empty-cell">
                Nenhum empréstimo registrado.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id || row.device}>
                <td>
                  <div className="device-cell">
                    <span className="mini-device">
                      <DeviceIcon name={row.device} />
                    </span>
                    <strong>{row.device}</strong>
                  </div>
                </td>
                <td>{row.responsible || "—"}</td>
                <td>{row.qty}</td>
                <td>{row.room}</td>
                <td>{row.department || "—"}</td>
                <td>{row.date}</td>
                <td>{row.returnTime || '—'}</td>
                <td>
                  <Badge tone={row.statusTone || "green"}>
                    {rotuloStatusEmprestimo(row.status)}
                  </Badge>
                </td>
                {(onReturn || onReceipt) && (
                  <td>
                    <div className="admin-row-actions">
                      {onReturn && (!canReturn || canReturn(row)) && (
                        <button
                          type="button"
                          className="return-button"
                          onClick={() => onReturn(row)}
                        >
                          Devolver
                        </button>
                      )}
                      {onReceipt && (
                        <button
                          type="button"
                          className="return-button"
                          onClick={() => onReceipt(row)}
                          aria-label={`Emitir comprovante do empréstimo de ${row.device}`}
                        >
                          Comprovante
                        </button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
