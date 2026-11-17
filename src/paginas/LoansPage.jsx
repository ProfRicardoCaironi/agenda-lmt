import LoanTable from "../componentes/emprestimos/LoanTable";

export default function LoansPage({
  loans,
  onReturn,
  canReturn,
  onReceipt,
  canSeeAllLoans = false,
}) {
  const activeLoans = loans.filter((loan) => ["Em uso", "Atrasado"].includes(loan.status));
  const solicitacoesPendentes = loans.filter((loan) => loan.status === "Pendente").length;

  return (
    <div className="page-content">
      <div className="page-intro">
        <div>
          <span className="eyebrow">
            {canSeeAllLoans ? "VISÃO GERAL · EQUIPE" : "PASSO 3 · ACOMPANHE SEUS APARELHOS"}
          </span>
          <h2>{canSeeAllLoans ? "Todos os empréstimos" : "Empréstimos"}</h2>
          <p>
            {canSeeAllLoans
              ? "Consulte os empréstimos da equipe e acompanhe os prazos de devolução."
              : "Consulte seus empréstimos e acompanhe os prazos de devolução."}
          </p>
        </div>
        <div className="catalog-count">
          <strong>{String(activeLoans.length).padStart(2, "0")}</strong>
          <span>
            {solicitacoesPendentes} solicitação{solicitacoesPendentes === 1 ? "" : "es"} pendente{solicitacoesPendentes === 1 ? "" : "s"}
          </span>
        </div>
      </div>
      <LoanTable
        rows={loans}
        onReturn={onReturn}
        canReturn={canReturn}
        onReceipt={onReceipt}
      />
      <div className="info-strip">
        <span>i</span>
        <p>
          Os empréstimos são registrados automaticamente. Retire os aparelhos
          no acervo indicado (LMT ou Maker) e informe a sala de aula onde serão usados.
        </p>
      </div>
    </div>
  );
}
