import assert from "node:assert/strict";
import test from "node:test";
import { gerarHtmlComprovanteEmprestimo } from "./imprimirComprovanteEmprestimo.js";

test("generates a detailed receipt while escaping user-controlled values", () => {
  const html = gerarHtmlComprovanteEmprestimo({
    id: 17,
    device: '<img src=x onerror="alert(1)">',
    responsible: "Pessoa & equipe",
    ownerRf: "1234",
    qty: 2,
    room: "Sala A",
    department: "Docência",
    date: "17/11/2026 às 09:00",
    returnTime: "17/11/2026 às 16:00",
    status: "Em uso",
    dueAt: "2000-01-01T12:00:00.000Z",
  });

  assert.match(html, /Comprovante de empréstimo/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /Pessoa &amp; equipe/);
  assert.match(html, /Registro funcional/);
  assert.match(html, /Devolução prevista/);
  assert.match(html, /Atrasado/);
});
