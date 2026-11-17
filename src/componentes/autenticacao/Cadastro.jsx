import { useState } from "react";
import AuthLayout from "./AuthLayout";

export default function Cadastro({ onCadastrar, onVoltarLogin }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [funcao, setFuncao] = useState("");
  const [registroFuncional, setRegistroFuncional] = useState("");
  const [password, setPassword] = useState("");
  const [erro, setErro] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!nome.trim() || !email.trim() || !funcao || !registroFuncional.trim() || !password.trim()) {
      setErro("Por favor, preencha todos os campos.");
      return;
    }

    try {
      await onCadastrar({
        nome: nome.trim(),
        email: email.trim(),
        funcao,
        rf: registroFuncional.trim(),
        password,
      });
    } catch (error) {
      setErro(error.message);
    }

  };

  return (
    <AuthLayout panelClassName="cadastro-panel" showFooter>
      <div className="login-copy cadastro-copy">
        <span className="eyebrow">NOVO CADASTRO</span>
        <h1>
          Criar conta<span>.</span>
        </h1>
        <p>Crie sua conta com o e-mail institucional. Funções administrativas exigem aprovação.</p>
      </div>

      {erro && (
        <p className="form-error" role="alert" style={{ color: "#d32f2f", marginBottom: "1rem" }}>
          ⚠ {erro}
        </p>
      )}

      <form className="cadastro-form" onSubmit={handleSubmit}>
        <label>
          Nome Completo
          <input
            type="text"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Digite seu nome completo..."
            required
          />
        </label>

        <label>
          Registro funcional
          <input
            type="text"
            inputMode="numeric"
            pattern="[0-9]{7}"
            minLength="7"
            maxLength="7"
            value={registroFuncional}
            onChange={(e) => setRegistroFuncional(e.target.value)}
            placeholder="7 dígitos"
            title="O registro funcional deve conter exatamente 7 dígitos."
            required
          />
        </label>

        <label>
          E-mail institucional
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nome@senaisp.edu.br"
            pattern="[^@\s]+@senaisp\.edu\.br"
            title="Use seu e-mail institucional @senaisp.edu.br."
            autoComplete="email"
            required
          />
        </label>

        <label>
          Função
          <select
            value={funcao}
            onChange={(event) => setFuncao(event.target.value)}
            required
          >
            <option value="">Selecione sua função</option>
            <option value="Professor(a)">Professor(a)</option>
            <option value="Estagiário(a)">Estagiário(a)</option>
            <option value="Técnico(a) de laboratório">Técnico(a) de laboratório</option>
            <option value="Outro">Outro</option>
            <option value="Diretoria">Diretoria — acesso administrativo sujeito à aprovação</option>
            <option value="Secretaria">Secretaria — acesso administrativo sujeito à aprovação</option>
            <option value="Orientador de Educação Digital">Orientador de Educação Digital — acesso administrativo sujeito à aprovação</option>
          </select>
        </label>

        <label>
          Senha
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Pelo menos 12 caracteres"
            minLength="12"
            maxLength="72"
            title="Use pelo menos 12 caracteres (máximo de 72 bytes)."
            autoComplete="new-password"
            required
          />
        </label>

        <button className="primary-button login-button" type="submit">
          Cadastrar <span>→</span>
        </button>
      </form>

      <button
        className="create-account"
        type="button"
        onClick={onVoltarLogin}
      >
        Já tem uma conta? <strong>Fazer login</strong>
      </button>

    </AuthLayout>
  );
}
