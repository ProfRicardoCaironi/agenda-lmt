import Icon from "../comuns/Icon";
import BrandMark from "../comuns/BrandMark";
import { itensNavegacao } from '../../dados/mockData'

export default function Sidebar({ active, onNavigate, onLogout }) {
  return (
    <aside className="sidebar">
      <button
        className="brand"
        type="button"
        onClick={() => onNavigate("home")}
        aria-label="Voltar para a Home"
      >
        <BrandMark />
        <div>
          <strong>Agenda</strong>
          <span>LMT</span>
        </div>
      </button>
      <div className="menu-label">MENU PRINCIPAL</div>
      <nav id="primary-navigation" aria-label="Navegação principal">
        {itensNavegacao.map(([id, label]) => (
          <button
            key={id}
            className={`nav-item ${active === id ? "active" : ""}`}
            onClick={() => onNavigate(id)}
            aria-current={active === id ? "page" : undefined}
          >
            <Icon name={id} />
            <span>{label}</span>
            {active === id && <i />}
          </button>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="help-box">
          <span className="help-icon">?</span>
          <div>
            <strong>Precisa de ajuda?</strong>
            <small>Fale com a secretaria</small>
          </div>
        </div>
        <button className="nav-item logout" onClick={onLogout}>
          <Icon name="logout" />
          <span>Sair</span>
        </button>
      </div>
    </aside>
  );
}
