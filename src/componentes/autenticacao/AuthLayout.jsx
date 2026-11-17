import imagemLmt from "../../img/lmt.jpg";
import BrandMark from "../comuns/BrandMark";

export default function AuthLayout({ children, panelClassName = "", showFooter = false }) {
  return (
    <main className="login-page">
      <div className="login-decoration">
        <img
          src={imagemLmt}
          alt="LMT - Empréstimo de Aparelhos"
          className="imagem-login"
        />
      </div>
      <section className={`login-panel ${panelClassName}`.trim()}>
        <div className="brand login-brand">
          <BrandMark />
          <div>
            <strong>Agenda</strong>
            <span>LMT</span>
          </div>
        </div>
        {children}
        {showFooter && (
          <small className="login-footer">
            Acesso exclusivo para funcionários e colaboradores
          </small>
        )}
      </section>
    </main>
  );
}
