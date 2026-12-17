import { useCallback, useEffect, useState } from "react";
import "./App.css";

import { api, ApiError } from "./api";
import Sidebar from "./componentes/estrutura/Sidebar";
import Header from "./componentes/estrutura/Header";
import Login from "./componentes/autenticacao/Login";
import Cadastro from "./componentes/autenticacao/Cadastro";
import AlterarSenha from "./componentes/autenticacao/AlterarSenha";
import LoanModal from "./componentes/emprestimos/LoanModal";
import ReturnModal from "./componentes/emprestimos/ReturnModal";
import imprimirComprovanteEmprestimo from "./utilitarios/imprimirComprovanteEmprestimo";

import DashboardPage from "./paginas/DashboardPage";
import DevicesPage from "./paginas/DevicesPage";
import LoansPage from "./paginas/LoansPage";
import MapPage from "./paginas/MapPage";
import HistoryPage from "./paginas/HistoryPage";
import ProfilePage from "./paginas/ProfilePage";
import AdminPage from "./paginas/AdminPage";

import { dadosPaginas, funcoesComAcessoAdmin } from "./dados/mockData";

const paginas = {
  home: DashboardPage,
  devices: DevicesPage,
  loans: LoansPage,
  map: MapPage,
  history: HistoryPage,
  profile: ProfilePage,
  admin: AdminPage,
};

const valoresIniciais = {
  devices: [],
  loans: [],
  history: [],
  rooms: [],
  reminders: [],
  activities: [],
  users: [],
};

export default function App() {
  const [funcionario, setFuncionario] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [developerAccess, setDeveloperAccess] = useState(false);
  const [telaDeAcesso, setTelaDeAcesso] = useState("login");
  const [mensagemLogin, setMensagemLogin] = useState("");
  const [erroLogin, setErroLogin] = useState("");
  const [registroFuncionalParaAtualizarSenha, setRegistroFuncionalParaAtualizarSenha] = useState("");
  const [avisoAcesso, setAvisoAcesso] = useState("");
  const [erroOperacao, setErroOperacao] = useState("");
  const [paginaAtiva, setPaginaAtiva] = useState("home");
  const [aparelhoSelecionado, setAparelhoSelecionado] = useState(null);
  const [emprestimoParaDevolver, setEmprestimoParaDevolver] = useState(null);
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);
  const [dados, setDados] = useState(valoresIniciais);

  const podeAcessarAdmin =
    !funcionario?.adminApprovalPending &&
    funcoesComAcessoAdmin.includes(funcionario?.funcao);

  const carregarDados = useCallback(async (usuario) => {
    const [devicesResponse, loansResponse, historyResponse, roomsResponse, remindersResponse] =
      await Promise.all([
        api("/devices"),
        api("/loans"),
        api("/history"),
        api("/rooms"),
        api("/notifications"),
      ]);

    const extras =
      !usuario.adminApprovalPending && funcoesComAcessoAdmin.includes(usuario.funcao)
      ? await Promise.all([api("/admin/activities"), api("/admin/users")])
      : [{ activities: [] }, { users: [] }];

    setDados({
      devices: devicesResponse.devices,
      loans: loansResponse.loans,
      history: historyResponse.history,
      rooms: roomsResponse.rooms,
      reminders: remindersResponse.reminders,
      activities: extras[0].activities,
      users: extras[1].users,
    });
  }, []);

  useEffect(() => {
    let ativo = true;
    api("/setup/status")
      .then(({ developerAccess: enabled }) => {
        if (ativo) setDeveloperAccess(enabled);
      })
      .catch((error) => {
        if (ativo) setErroOperacao(error.message);
      });
    api("/auth/me")
      .then(async ({ user }) => {
        if (!ativo) return;
        setFuncionario(user);
        await carregarDados(user);
      })
      .catch((error) => {
        if (ativo) {
          if (!(error instanceof ApiError) || error.status !== 401) {
            setErroOperacao(error.message);
          }
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [carregarDados]);

  useEffect(() => {
    if (!funcionario) return undefined;
    let ativo = true;
    const timer = setInterval(async () => {
      try {
        const { reminders } = await api("/notifications");
        if (ativo) setDados((current) => ({ ...current, reminders }));
      } catch (error) {
        if (ativo) setErroOperacao(error.message);
      }
    }, 60_000);
    return () => {
      ativo = false;
      clearInterval(timer);
    };
  }, [funcionario]);

  async function recarregar() {
    if (!funcionario) return;
    try {
      await carregarDados(funcionario);
    } catch (error) {
      setErroOperacao(
        `A alteração foi salva, mas não foi possível atualizar os dados: ${error.message}`,
      );
    }
  }

  function navegar(pagina) {
    if (pagina === "admin" && !podeAcessarAdmin) {
      setPaginaAtiva("home");
      setAvisoAcesso(
        "Acesso restrito à Diretoria, Secretaria e Orientação de Educação Digital.",
      );
      setMenuMobileAberto(false);
      return;
    }
    setAvisoAcesso("");
    setErroOperacao("");
    setPaginaAtiva(pagina === "admin" ? "home" : pagina);
    setMenuMobileAberto(false);
  }

  async function cadastrarFuncionario(dadosCadastro) {
    const result = await api("/auth/register", {
      method: "POST",
      body: dadosCadastro,
    });
    setErroLogin("");
    setMensagemLogin(result.message);
    setTelaDeAcesso("login");
  }

  async function alterarSenhaAntesDoLogin(senhas) {
    await api("/auth/password-reset/confirm", {
      method: "POST",
      body: senhas,
    });
    setMensagemLogin("Senha redefinida. Entre com sua nova senha.");
    setErroLogin("");
    setTelaDeAcesso("login");
  }

  async function solicitarRecuperacaoSenha(registroFuncional) {
    return api("/auth/password-reset/request", {
      method: "POST",
      body: { rf: registroFuncional },
    });
  }

  async function fazerLogin(credenciais) {
    try {
      const { user } = await api("/auth/login", {
        method: "POST",
        body: credenciais,
      });
      await carregarDados(user);
      setFuncionario(user);
      setErroLogin("");
      setMensagemLogin("");
      setErroOperacao("");
      setPaginaAtiva("home");
    } catch (error) {
      setMensagemLogin("");
      if (error instanceof ApiError && error.status === 428) {
        setRegistroFuncionalParaAtualizarSenha(credenciais.rf);
        setErroLogin("");
        setTelaDeAcesso("alterar-senha");
      } else {
        setErroLogin(error.message);
      }
    }
  }

  async function fazerLoginDev(credenciais) {
    try {
      const { user } = await api("/dev/auth/login", {
        method: "POST",
        body: credenciais,
      });
      await carregarDados(user);
      setFuncionario(user);
      setErroLogin("");
      setErroOperacao("");
      setPaginaAtiva("home");
    } catch (error) {
      setErroLogin(error.message);
    }
  }

  async function registrarEmprestimo(novoEmprestimo) {
    const result = await api("/loans", {
      method: "POST",
      body: {
        deviceId: novoEmprestimo.deviceId,
        responsible: novoEmprestimo.responsible,
        qty: Number(novoEmprestimo.qty),
        roomId: novoEmprestimo.roomId,
        startAt: novoEmprestimo.startAt,
        returnAt: novoEmprestimo.returnAt,
      },
    });
    await recarregar();
    return result;
  }

  async function registrarDevolucao(solicitacao) {
    const result = await api(`/loans/${solicitacao.id}/return`, { method: "POST" });
    await recarregar();
    return result;
  }

  async function finalizarTodosEmprestimos() {
    await api("/admin/loans/return-all", { method: "POST" });
    await recarregar();
  }

  async function excluirEmprestimo(loan) {
    await api(`/admin/loans/${loan.id}`, { method: "DELETE" });
    await recarregar();
  }

  async function apagarHistorico() {
    setErroOperacao("");
    await api("/admin/history", { method: "DELETE" });
    await recarregar();
  }

  async function aprovarEmprestimo(id) {
    await api(`/loans/${id}/approve`, { method: "POST" });
    await recarregar();
    return true;
  }

  async function recusarEmprestimo(id) {
    await api(`/loans/${id}/reject`, { method: "POST" });
    await recarregar();
    return true;
  }

  async function salvarAparelho(aparelhoAtualizado) {
    return salvarRecurso("/admin/devices", aparelhoAtualizado);
  }

  async function excluirAparelho(aparelho) {
    await api(`/admin/devices/${aparelho.id}`, { method: "DELETE" });
    await recarregar();
    return true;
  }

  async function criarContaAdministrativa(conta) {
    await api("/admin/users", { method: "POST", body: conta });
    await recarregar();
  }

  async function alterarEstadoConta(user, active) {
    await api(`/admin/users/${user.id}/active`, {
      method: "PUT",
      body: { active },
    });
    await recarregar();
  }

  async function excluirConta(user) {
    await api(`/admin/users/${user.id}`, { method: "DELETE" });
    await recarregar();
  }

  async function revisarSolicitacaoAdmin(user, approve) {
    await api(`/admin/users/${user.id}/admin-role`, {
      method: "PUT",
      body: { approve },
    });
    await recarregar();
  }

  async function salvarSala(sala) {
    return salvarRecurso("/admin/rooms", sala);
  }

  async function salvarRecurso(basePath, recurso) {
    const { id, ...body } = recurso;
    await api(id ? `${basePath}/${id}` : basePath, {
      method: id ? "PUT" : "POST",
      body,
    });
    await recarregar();
    return true;
  }

  async function excluirSala(sala) {
    await api(`/admin/rooms/${sala.id}`, { method: "DELETE" });
    await recarregar();
  }

  async function atualizarPerfil(perfil) {
    const { user } = await api("/auth/profile", {
      method: "PUT",
      body: perfil,
    });
    setFuncionario(user);
  }

  async function trocarSenhaAutenticada({ currentPassword, newPassword }) {
    const result = await api("/auth/change-password", {
      method: "POST",
      body: {
        rf: funcionario.rf,
        currentPassword,
        newPassword,
      },
    });
    setFuncionario(null);
    setDados(valoresIniciais);
    setEmprestimoParaDevolver(null);
    setAparelhoSelecionado(null);
    setErroLogin("");
    setErroOperacao("");
    setMensagemLogin(result.message);
    setTelaDeAcesso("login");
    setPaginaAtiva("home");
  }

  async function sair() {
    let mensagemErroLogout = "";
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (error) {
      mensagemErroLogout = `Não foi possível confirmar o encerramento da sessão: ${error.message}`;
    }
    setFuncionario(null);
    setDados(valoresIniciais);
    setEmprestimoParaDevolver(null);
    setAparelhoSelecionado(null);
    setErroOperacao(mensagemErroLogout);
    setAvisoAcesso("");
    setErroLogin("");
    setMensagemLogin("");
    setTelaDeAcesso("login");
    setPaginaAtiva("home");
  }

  if (carregando) {
    return <main className="app-loading" role="status">Carregando o portal…</main>;
  }

  if (!funcionario) {
    if (telaDeAcesso === "alterar-senha") {
      return (
        <AlterarSenha
          initialRegistroFuncional={registroFuncionalParaAtualizarSenha}
          onRequestCode={solicitarRecuperacaoSenha}
          onSubmit={alterarSenhaAntesDoLogin}
          onBack={() => {
            setErroLogin("");
            setTelaDeAcesso("login");
          }}
          erro={erroLogin}
        />
      );
    }

    if (telaDeAcesso === "cadastro") {
      return (
        <Cadastro
          onVoltarLogin={() => {
            setErroLogin("");
            setTelaDeAcesso("login");
          }}
          onCadastrar={cadastrarFuncionario}
        />
      );
    }

    return (
      <Login
        onLogin={fazerLogin}
        onDeveloperLogin={fazerLoginDev}
        developerAccess={developerAccess}
        onChangePassword={() => {
          setMensagemLogin("");
          setErroLogin("");
          setTelaDeAcesso("alterar-senha");
        }}
        onCreateAccount={() => {
          setMensagemLogin("");
          setErroLogin("");
          setTelaDeAcesso("cadastro");
        }}
        mensagem={mensagemLogin}
        erro={erroLogin || erroOperacao}
      />
    );
  }

  const paginaGestorAtiva = paginaAtiva === "home" && podeAcessarAdmin;
  const chavePagina = paginaGestorAtiva ? "admin" : paginaAtiva;
  const PaginaAtual = paginaGestorAtiva ? AdminPage : paginas[paginaAtiva];
  const [titulo, subtitulo] = dadosPaginas[chavePagina];
  const meusEmprestimos = dados.loans.filter(
    (loan) => loan.ownerRf === funcionario.rf,
  );
  const meuHistorico = dados.history.filter(
    (loan) => loan.ownerRf === funcionario.rf,
  );
  const podeDevolverEmprestimo = (loan) =>
    (podeAcessarAdmin || loan.ownerRf === funcionario.rf) &&
    ["Em uso", "Atrasado"].includes(loan.status);
  const emitirComprovante = (loan) =>
    imprimirComprovanteEmprestimo(loan);
  const propriedadesDaPagina = {
    home: {
      onNavigate: navegar,
      loans: dados.loans,
      reminders: dados.reminders,
      devices: dados.devices,
      onReturn: setEmprestimoParaDevolver,
      canReturn: podeDevolverEmprestimo,
      onReceipt: emitirComprovante,
      funcionario,
    },
    devices: {
      devices: dados.devices,
      onRequest: setAparelhoSelecionado,
    },
    map: {
      rooms: dados.rooms,
    },
    loans: {
      loans: dados.loans,
      onReturn: setEmprestimoParaDevolver,
      canReturn: podeDevolverEmprestimo,
      onReceipt: emitirComprovante,
      canSeeAllLoans: podeAcessarAdmin,
    },
    history: {
      history: podeAcessarAdmin ? dados.history : meuHistorico,
      canClearHistory: podeAcessarAdmin,
      onClearHistory: apagarHistorico,
    },
    profile: {
      loans: meusEmprestimos,
      funcionario,
      onSave: atualizarPerfil,
      onChangePassword: trocarSenhaAutenticada,
    },
    admin: {
      funcionario,
      loans: dados.loans,
      reminders: dados.reminders,
      devices: dados.devices,
      rooms: dados.rooms,
      history: dados.history,
      activities: dados.activities,
      users: dados.users,
      onReturn: setEmprestimoParaDevolver,
      onReturnAll: finalizarTodosEmprestimos,
      onDeleteLoan: excluirEmprestimo,
      onReceipt: emitirComprovante,
      onApproveLoan: aprovarEmprestimo,
      onRejectLoan: recusarEmprestimo,
      onSaveDevice: salvarAparelho,
      onDeleteDevice: excluirAparelho,
      onCreateUser: criarContaAdministrativa,
      onToggleUser: alterarEstadoConta,
      onDeleteUser: excluirConta,
      onReviewAdminRequest: revisarSolicitacaoAdmin,
      onSaveRoom: salvarSala,
      onDeleteRoom: excluirSala,
    },
  }[chavePagina] || {};

  return (
    <div className={`app-shell ${menuMobileAberto ? "nav-open" : ""}`}>
      <Sidebar
        active={paginaAtiva}
        onNavigate={navegar}
        onLogout={sair}
      />
      {menuMobileAberto && (
        <button
          className="mobile-nav-backdrop"
          type="button"
          aria-label="Fechar menu"
          onClick={() => setMenuMobileAberto(false)}
        />
      )}
      <div className="main-area">
        <Header
          title={titulo}
          subtitle={subtitulo}
          funcionario={funcionario}
          menuOpen={menuMobileAberto}
          onMenu={() => setMenuMobileAberto((aberto) => !aberto)}
          onProfile={() => navegar("profile")}
        />
        <main>
          {(avisoAcesso || erroOperacao) && (
            <div className="permission-toast" role="alert">
              <span>{erroOperacao || avisoAcesso}</span>
              <button
                type="button"
                aria-label="Fechar aviso"
                onClick={() => {
                  setAvisoAcesso("");
                  setErroOperacao("");
                }}
              >
                ×
              </button>
            </div>
          )}
          <PaginaAtual {...propriedadesDaPagina} />
        </main>
        <footer className="footer">
          <div>© 2026 Agenda LMT · Ambiente acadêmico</div>
          <div className="footer-credits">
            <strong>Desenvolvimento:</strong> José Arthur, Mateus Felipe Caldana,
            Kauã Serafim e Matheus Eduardo Costa
            <span> · </span>
            <strong>Orientadores:</strong> Ricardo Carione e Andre
          </div>
        </footer>
      </div>
      {aparelhoSelecionado && (
        <LoanModal
          device={aparelhoSelecionado}
          rooms={dados.rooms}
          funcionario={funcionario}
          onClose={() => setAparelhoSelecionado(null)}
          onConfirm={registrarEmprestimo}
        />
      )}
      <ReturnModal
        loan={emprestimoParaDevolver}
        onClose={() => setEmprestimoParaDevolver(null)}
        onConfirm={registrarDevolucao}
      />
    </div>
  );
}