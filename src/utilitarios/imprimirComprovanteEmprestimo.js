import rotuloStatusEmprestimo from "./rotuloStatusEmprestimo.js";

function escaparHtml(valor) {
  return String(valor ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function gerarHtmlComprovanteEmprestimo(loan) {
  const status = loan.status === "Em uso" &&
      loan.dueAt &&
      Date.parse(loan.dueAt) < Date.now()
    ? "Atrasado"
    : loan.status;
  const campos = [
    ["Aparelho", loan.device],
    ["Responsável", loan.responsible],
    ["Registro funcional", loan.ownerRf ?? loan.ownerRm],
    ["Quantidade", loan.qty],
    ["Sala de aula", loan.room],
    ["Função", loan.department],
    ["Retirada", loan.date],
    ["Devolução prevista", loan.returnTime],
    ["Status", rotuloStatusEmprestimo(status)],
  ];
  if (loan.returned) campos.push(["Devolvido em", loan.returned]);

  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Comprovante de empréstimo #${escaparHtml(loan.id)} · Agenda LMT</title>
    <style>
      body { margin: 0; padding: 32px; color: #24252b; font: 15px Arial, sans-serif; }
      main { max-width: 720px; margin: 0 auto; }
      header { padding-bottom: 20px; border-bottom: 2px solid #c92032; }
      header strong { display: block; color: #c92032; font-size: 13px; letter-spacing: 1px; }
      h1 { margin: 8px 0 0; font-size: 25px; }
      p { color: #707783; }
      dl { display: grid; grid-template-columns: 1fr 1fr; gap: 0; margin: 24px 0; }
      dl div { padding: 14px 10px; border-bottom: 1px solid #e7e8ec; }
      dt { color: #707783; font-size: 12px; }
      dd { margin: 6px 0 0; font-weight: 700; }
      footer { color: #707783; font-size: 12px; }
      button { padding: 10px 16px; border: 0; border-radius: 6px; color: white; background: #c92032; font: inherit; cursor: pointer; }
      @media print { body { padding: 0; } button { display: none; } }
      @media (max-width: 520px) { body { padding: 18px; } dl { grid-template-columns: 1fr; } }
    </style>
  </head>
  <body>
    <main>
      <header>
        <strong>SESI · SENAI · AGENDA LMT</strong>
        <h1>Comprovante de empréstimo</h1>
      </header>
      <p>Registro #${escaparHtml(loan.id)}</p>
      <dl>${campos.map(([rotulo, valor]) =>
        `<div><dt>${escaparHtml(rotulo)}</dt><dd>${escaparHtml(valor)}</dd></div>`,
      ).join("")}</dl>
      <footer>Comprovante emitido em ${escaparHtml(new Date().toLocaleString("pt-BR"))}.</footer>
      <p><button type="button" onclick="window.print()">Imprimir comprovante</button></p>
    </main>
  </body>
</html>`;
}

export default function imprimirComprovanteEmprestimo(loan) {
  const janela = window.open("", "_blank", "width=800,height=700");
  if (!janela) {
    window.alert("Permita janelas pop-up para abrir o comprovante de empréstimo.");
    return false;
  }

  janela.document.open();
  janela.document.write(gerarHtmlComprovanteEmprestimo(loan));
  janela.document.close();
  janela.focus();
  return true;
}
