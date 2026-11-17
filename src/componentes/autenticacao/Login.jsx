import { useState } from "react";
import AuthLayout from "./AuthLayout";
import Icon from "../comuns/Icon";

export default function Login({
  onLogin,
  onDeveloperLogin,
  developerAccess,
  onChangePassword,
  onCreateAccount,
  mensagem,
  erro,
}) {
  const [registroFuncional, setRegistroFuncional] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [developerMode, setDeveloperMode] = useState(false);
  const [codigoDesenvolvedor, setCodigoDesenvolvedor] = useState("");

  const handleSubmit = (event) => {
    event.preventDefault();

    if (!registroFuncional.trim() || !password.trim()) {
      alert("Por favor, preencha todos os campos.");
      return;
    }

    onLogin({ rf: registroFuncional.trim(), password });
  };

  const handleDeveloperSubmit = (event) => {
    event.preventDefault();
    onDeveloperLogin({ rf: codigoDesenvolvedor.trim() });
  };

  return (
    <AuthLayout showFooter>
      <div className="login-copy">
        <span className="eyebrow">PORTAL DO FUNCIONÁRIO</span>
        <h1>
          Olá, funcionário<span>.</span>
        </h1>
        <p>Entre para gerenciar seus empréstimos de aparelhos.</p>
      </div>

      {mensagem && (
        <p className="form-success" role="status">
          ✓ {mensagem}
        </p>
      )}

      {erro && (
        <p className="form-error" role="alert" style={{ color: "#d32f2f", marginBottom: "1rem" }}>
          ⚠ {erro}
        </p>
      )}

      {developerMode ? (
          <form onSubmit={handleDeveloperSubmit}>
            <label>
              Código de desenvolvedor (4 dígitos)
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]{4}"
                minLength="4"
                maxLength="4"
                value={codigoDesenvolvedor}
                onChange={(event) => setCodigoDesenvolvedor(event.target.value)}
                autoComplete="username"
                required
              />
            </label>
            <button className="primary-button login-button" type="submit">
              Entrar como desenvolvedor <span>→</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit}>
            <label>
              Registro funcional
              <input
                type="text"
                value={registroFuncional}
                onChange={(event) => setRegistroFuncional(event.target.value)}
                placeholder="Digite seu registro funcional..."
                required
              />
            </label>

            <label>
              Senha
              <div className="password-input">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Digite sua senha..."
                  autoComplete="current-password"
                  required
                />
                <button
                  className="password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                >
                  <Icon name={showPassword ? "eyeOff" : "eye"} />
                </button>
              </div>
            </label>

            <button className="primary-button login-button" type="submit">
              Entrar <span>→</span>
            </button>
          </form>
        )}

      {developerAccess && (
        <button
          className="create-account"
          type="button"
          onClick={() => setDeveloperMode((enabled) => !enabled)}
        >
          {developerMode ? "Voltar ao login normal" : "Acesso de desenvolvedor"}
        </button>
      )}

      <button className="create-account" type="button" onClick={onChangePassword}>
        Alterar senha
      </button>

      <button
        className="create-account"
        type="button"
        onClick={onCreateAccount}
      >
        Ainda não tem uma conta? <strong>Criar conta</strong>
      </button>

    </AuthLayout>
  );
}
