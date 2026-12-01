import { useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import DashboardView from './components/DashboardView';
import InfrastructureView from './components/InfrastructureView';
import AllocationsView from './components/AllocationsView';
import AcademicComplianceView from './components/AcademicComplianceView';
import DemandsView from './components/DemandsView';
import RecadastramentoView from './components/RecadastramentoView';
import StudentPortalView from './components/StudentPortalView';
import AuditLogsView from './components/AuditLogsView';
import ChatView from './components/ChatView';

import TermoCompromissoModal from './components/TermoCompromissoModal';
import AllocateBedModal from './components/AllocateBedModal';
import DesligamentoModal from './components/DesligamentoModal';
import NewDemandModal from './components/NewDemandModal';
import NewRoomModal from './components/NewRoomModal';
import CadastrarMembroModal from './components/CadastrarMembroModal';
import ProfileModal from './components/ProfileModal';
import LoginView from './components/LoginView';
import { useAuth } from './context/useAuth';
import {
  fetchPersistedSgmState,
  persistSgmState,
  getProfileImage,
  fetchDemands,
  createDemand,
  updateDemand,
} from './services/profileService';

import {
  CAMPI,
  CAMPUS_NAMES,
  INITIAL_ROOMS,
  INITIAL_RESIDENTS,
  INITIAL_SUPLENTES,
  INITIAL_DEMANDS,
  INITIAL_CAMPAIGNS,
  INITIAL_LOGS,
} from './data/mockData';

const TAB_PATHS = {
  dashboard: '/dashboard',
  infrastructure: '/infraestrutura',
  allocations: '/alocacoes',
  academic: '/academico',
  recadastramento: '/recadastramento',
  demands: '/demandas',
  student_portal: '/portal-morador',
  audit_logs: '/auditoria',
  chat: '/assistente',
};

const ROLE_PERMISSIONS = {
  gestor_proae: [
    'dashboard',
    'infrastructure',
    'allocations',
    'academic',
    'recadastramento',
    'demands',
    'audit_logs',
    'chat',
  ],
  gestor_coae: [
    'dashboard',
    'infrastructure',
    'allocations',
    'academic',
    'recadastramento',
    'demands',
    'chat',
  ],
  morador: ['student_portal', 'demands', 'recadastramento', 'academic', 'chat'],
};

const PATH_TABS = {
  ...Object.fromEntries(
    Object.entries(TAB_PATHS).flatMap(([tab, path]) => [
      [path, tab],
      [`/gestao${path}`, tab],
    ])
  ),
  '/demanda': 'demands',
  '/gestao/demanda': 'demands',
};

function getTabFromPath(pathname) {
  return PATH_TABS[pathname] || 'dashboard';
}

export default function App() {
  const { currentUser, setCurrentUser, authTokens, isAuthenticated, logout } = useAuth();
  const activeToken = authTokens?.idToken || authTokens?.accessToken || '';

  const currentRole = currentUser?.role || null;
  const isManager = currentRole === 'gestor_proae' || currentRole === 'gestor_coae';

  const [selectedCampus, setSelectedCampus] = useState(() => currentUser?.campus || 'todos');
  const [activeTab, setActiveTab] = useState(() => getTabFromPath(window.location.pathname));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cadastrarMembroModalOpen, setCadastrarMembroModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  // Garante escopo estrito de campus para Gestor COAE e Morador
  const effectiveCampus =
    currentRole === 'gestor_coae'
      ? currentUser?.campus && currentUser.campus !== 'todos'
        ? currentUser.campus
        : 'mossoro'
      : currentRole === 'morador'
      ? currentUser?.campus || 'mossoro'
      : selectedCampus;

  const navigateToTab = (tab, role = currentRole) => {
    const path = TAB_PATHS[tab];
    if (!path) return;
    if (!role || !ROLE_PERMISSIONS[role]?.includes(tab)) {
      return;
    }

    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const handleLoginSuccess = (user) => {
    if (user.role === 'morador') {
      setSelectedCampus(user.campus || 'mossoro');
      navigateToTab('student_portal', user.role);
    } else if (user.role === 'gestor_coae') {
      setSelectedCampus(user.campus && user.campus !== 'todos' ? user.campus : 'mossoro');
      navigateToTab('dashboard', user.role);
    } else {
      setSelectedCampus('todos');
      navigateToTab('dashboard', user.role);
    }
  };

  const allowedTabsForRole = ROLE_PERMISSIONS[currentRole] || [];
  const effectiveActiveTab =
    allowedTabsForRole.length > 0 && !allowedTabsForRole.includes(activeTab)
      ? allowedTabsForRole[0]
      : activeTab;

  useEffect(() => {
    if (!isAuthenticated) {
      if (window.location.pathname !== '/login') {
        window.history.replaceState(null, '', '/login');
      }
      return;
    }

    const allowedTabs = ROLE_PERMISSIONS[currentRole] || [];
    if (allowedTabs.length === 0) return;
    if (window.location.pathname !== TAB_PATHS[effectiveActiveTab]) {
      window.history.replaceState(null, '', TAB_PATHS[effectiveActiveTab]);
    }

    const handlePopState = () => {
      const requestedTab = getTabFromPath(window.location.pathname);
      const nextTab = allowedTabs.includes(requestedTab) ? requestedTab : allowedTabs[0];
      if (nextTab !== requestedTab) {
        window.history.replaceState(null, '', TAB_PATHS[nextTab]);
      }
      setActiveTab(nextTab);
      setMobileMenuOpen(false);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentRole, isAuthenticated, effectiveActiveTab]);

  // Estados dos Dados Centrais
  const [rooms, setRooms] = useState(INITIAL_ROOMS);
  const [residents, setResidents] = useState(INITIAL_RESIDENTS);
  const [suplentes, setSuplentes] = useState(INITIAL_SUPLENTES);
  const [demands, setDemands] = useState(INITIAL_DEMANDS);
  const [campaigns] = useState(INITIAL_CAMPAIGNS);
  const [logs, setLogs] = useState(INITIAL_LOGS);

  // Carrega automaticamente a foto de perfil salva do usuário ao entrar na aplicação
  useEffect(() => {
    if (!isAuthenticated || !activeToken) return;
    let cancelled = false;
    getProfileImage({ token: activeToken })
      .then((data) => {
        if (cancelled || !data) return;
        const imgUrl = data.imageUrl || data.user?.profileImageUrl || '';
        if (imgUrl || data.user?.nome) {
          setCurrentUser?.((prev) =>
            prev
              ? {
                  ...prev,
                  nome: data.user?.nome || prev.nome,
                  ...(imgUrl ? { foto: imgUrl } : {}),
                }
              : prev
          );
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeToken, setCurrentUser]);

  useEffect(() => {
    if (!isAuthenticated || !activeToken) return;
    let cancelled = false;
    fetchPersistedSgmState({ token: activeToken })
      .then((res) => {
        if (cancelled || !res?.state) return;
        const st = res.state;
        if (currentRole === 'morador') {
          // Mescla apenas os dados próprios do morador retornados pela API sem expor terceiros
          if (Array.isArray(st.residents) && st.residents.length > 0) {
            const mine = st.residents[0];
            setResidents([mine]);
          }
        } else {
          if (Array.isArray(st.rooms)) setRooms(st.rooms);
          if (Array.isArray(st.residents)) setResidents(st.residents);
          if (Array.isArray(st.suplentes)) setSuplentes(st.suplentes);
          if (Array.isArray(st.logs)) setLogs(st.logs);
        }
      })
      .catch((err) => console.warn('Aviso ao buscar estado inicial na API:', err));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeToken, currentRole]);

  useEffect(() => {
    if (!isAuthenticated || !activeToken) return;
    let cancelled = false;
    fetchDemands({ token: activeToken })
      .then((items) => {
        if (!cancelled) setDemands(items);
      })
      .catch((err) => console.warn('Aviso ao buscar demandas na API:', err));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeToken, currentRole]);

  const syncToCloud = (nextPartial, actionType) => {
    const nextState = {
      rooms: nextPartial.rooms ?? rooms,
      residents: nextPartial.residents ?? residents,
      suplentes: nextPartial.suplentes ?? suplentes,
      demands: nextPartial.demands ?? demands,
      logs: nextPartial.logs ?? logs,
    };
    persistSgmState({ state: nextState, actionType, token: activeToken }).catch((err) => {
      console.warn('Falha ao sincronizar estado na API:', err);
    });
  };

  // Estados dos Modais
  const [termoModalOpen, setTermoModalOpen] = useState(false);
  const [selectedResidentForTermo, setSelectedResidentForTermo] = useState(null);

  const [allocateModalOpen, setAllocateModalOpen] = useState(false);
  const [targetBedForAllocate, setTargetBedForAllocate] = useState(null);
  const [targetRoomForAllocate, setTargetRoomForAllocate] = useState(null);
  const [initialSuplenteForAllocate, setInitialSuplenteForAllocate] = useState('');

  const [desligamentoModalOpen, setDesligamentoModalOpen] = useState(false);
  const [selectedResidentForDesligamento, setSelectedResidentForDesligamento] = useState(null);

  const [newDemandModalOpen, setNewDemandModalOpen] = useState(false);
  const [newRoomModalOpen, setNewRoomModalOpen] = useState(false);

  // Identificação estrita do Morador logado (nunca vaza cadastro de outro discente)
  const matchedResident = residents.find(
    (r) =>
      currentUser?.email &&
      r.email?.toLowerCase() === currentUser.email.toLowerCase()
  );

  const currentStudentUser =
    matchedResident ||
    (currentRole === 'morador'
      ? {
          id: `morador-${currentUser?.email || 'novo'}`,
          nome: currentUser?.nome || 'Discente Residente',
          matricula: currentUser?.matricula || '2026010000',
          campusId: currentUser?.campus || 'mossoro',
          campusNome: CAMPUS_NAMES[currentUser?.campus] || 'Campus Mossoró',
          ala: 'Geral',
          quarto: 'Quarto Designado',
          camaId: 'Leito Vinculado',
          curso: currentUser?.curso || 'Graduação UFERSA',
          duracaoRegularSemestres: 8,
          semestreAtual: 1,
          tempoPermanenciaSemestres: 1,
          status: 'Ativo',
          termoAssinado: true,
          dataPosse: '01/03/2026',
          email: currentUser?.email || '',
          telefone: '(84) 99999-0000',
          componentesMatriculados: 5,
          reprovacaoFalta: false,
          reprovacaoMediaQtd: 0,
          trancamentoRegistrado: false,
          acumulaAuxilioTransporte: false,
          statusAcademico: 'Regular',
          desocupacaoIminente: false,
          recadastramentoStatus: 'Pendente',
        }
      : null);

  // Alertas gerenciais filtrados estritamente pelo escopo de campus do Gestor
  const scopedManagerResidents = residents.filter(
    (r) =>
      r.status !== 'Desligado' &&
      (effectiveCampus === 'todos' || r.campusId === effectiveCampus)
  );
  const scopedManagerDemands = demands.filter(
    (d) => effectiveCampus === 'todos' || d.campusId === effectiveCampus
  );

  const imminentVacanciesCount = isManager
    ? scopedManagerResidents.filter((r) => r.desocupacaoIminente).length
    : 0;
  const academicAlertsCount = isManager
    ? scopedManagerResidents.filter(
        (r) =>
          r.reprovacaoFalta ||
          r.reprovacaoMediaQtd > 2 ||
          r.componentesMatriculados < 4 ||
          r.trancamentoRegistrado ||
          r.acumulaAuxilioTransporte
      ).length
    : 0;
  const pendingDemandsCount = isManager
    ? scopedManagerDemands.filter((d) => d.status === 'Pendente').length
    : 0;

  // Alertas exclusivos e privados do próprio Morador logado
  const studentOwnDemands =
    currentRole === 'morador' && currentStudentUser
      ? demands.filter(
          (d) =>
            d.moradorId === currentStudentUser.id ||
            (d.moradorEmail &&
              currentStudentUser.email &&
              d.moradorEmail.toLowerCase() === currentStudentUser.email.toLowerCase())
        )
      : [];
  const studentOpenDemandsCount = studentOwnDemands.filter(
    (d) => d.status !== 'Resolvido'
  ).length;

  const studentNotifications = [];
  if (currentRole === 'morador' && currentStudentUser) {
    if (!currentStudentUser.termoAssinado) {
      studentNotifications.push({
        icon: 'termo',
        severity: 'warning',
        targetTab: 'student_portal',
        text: 'Seu Termo de Compromisso aguarda assinatura eletrônica.',
      });
    }
    if (
      currentStudentUser.recadastramentoStatus === 'Pendente' ||
      currentStudentUser.recadastramentoStatus === 'Desligamento Pendente'
    ) {
      studentNotifications.push({
        icon: 'recad',
        severity:
          currentStudentUser.recadastramentoStatus === 'Desligamento Pendente'
            ? 'danger'
            : 'warning',
        targetTab: 'recadastramento',
        text: `Seu recadastramento semestral 2026.1 encontra-se "${currentStudentUser.recadastramentoStatus}".`,
      });
    }
    if (
      currentStudentUser.componentesMatriculados < 4 ||
      currentStudentUser.reprovacaoFalta ||
      currentStudentUser.trancamentoRegistrado
    ) {
      studentNotifications.push({
        icon: 'academic',
        severity: 'danger',
        targetTab: 'academic',
        text: 'Há uma pendência na sua comprovação/regularidade acadêmica semestral.',
      });
    }
    if (studentOpenDemandsCount > 0) {
      studentNotifications.push({
        icon: 'demand',
        severity: 'info',
        targetTab: 'demands',
        text: `Você possui ${studentOpenDemandsCount} solicitação(ões) de atendimento em andamento.`,
      });
    }
  }

  // =========================================================================
  // HANDLERS COM TRAVAS DE PERMISSÃO POR PERFIL (RNF01)
  // =========================================================================

  // Assinar Termo de Compromisso (apenas o próprio morador)
  const handleAssinarTermo = (moradorId) => {
    if (currentRole !== 'morador') return;
    const nextResidents = residents.map((m) =>
      m.id === moradorId ? { ...m, termoAssinado: true } : m
    );
    setResidents(nextResidents);

    const targetMorador = residents.find((m) => m.id === moradorId) || currentStudentUser;
    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${targetMorador?.nome || 'Discente'} (Assinatura Eletrônica)`,
      tipoAcao: 'Termo de Compromisso Assinado',
      detalhes: `Discente assinou eletronicamente o Termo de Moradia Estudantil para a vaga ${targetMorador?.camaId}.`,
      campus: targetMorador?.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Termo Assinado');
  };

  // Submeter Comprovante Semestral (pelo próprio morador - RF04)
  const handleSubmeterComprovante = (moradorId, qtdDisciplinas, nomeArquivo) => {
    const baseList = matchedResident ? residents : [currentStudentUser, ...residents];
    const nextResidents = baseList.map((m) => {
      if (m.id !== moradorId && m.email?.toLowerCase() !== currentStudentUser?.email?.toLowerCase()) {
        return m;
      }
      return {
        ...m,
        componentesMatriculados: qtdDisciplinas,
        comprovanteAnexado: nomeArquivo,
        statusAcademico: qtdDisciplinas < 4 ? 'Matrícula Insuficiente' : 'Regular',
      };
    });
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentStudentUser?.nome || 'Discente'} (Morador)`,
      tipoAcao: 'Comprovante Acadêmico Enviado',
      detalhes: `Discente enviou comprovante semestral (${nomeArquivo}) com ${qtdDisciplinas} componentes curriculares.`,
      campus: currentStudentUser?.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Comprovante Acadêmico');
  };

  // Submeter Recadastramento Semestral (pelo próprio morador - RF06)
  const handleSubmeterRecadastramento = (moradorId, dados) => {
    const baseList = matchedResident ? residents : [currentStudentUser, ...residents];
    const nextResidents = baseList.map((m) => {
      if (m.id !== moradorId && m.email?.toLowerCase() !== currentStudentUser?.email?.toLowerCase()) {
        return m;
      }
      return {
        ...m,
        telefone: dados.telefone || m.telefone,
        previsaoConclusao: dados.previsaoConclusao,
        recadastramentoStatus: 'Em Análise',
      };
    });
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentStudentUser?.nome || 'Discente'} (Morador)`,
      tipoAcao: 'Formulário de Recadastramento Enviado',
      detalhes: `Discente submeteu pedido de renovação semestral da vaga ${currentStudentUser?.camaId}.`,
      campus: currentStudentUser?.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Envio de Recadastramento');
  };

  // Homologar Recadastramento (exclusivo Gestor)
  const handleApproveRecadastramento = (moradorId) => {
    if (!isManager) return;
    const target = residents.find((m) => m.id === moradorId);
    if (!target) return;

    const nextResidents = residents.map((m) =>
      m.id === moradorId ? { ...m, recadastramentoStatus: 'Aprovado' } : m
    );
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor'} (Gestão)`,
      tipoAcao: 'Recadastramento Homologado',
      detalhes: `Renovação semestral de ${target.nome} (${target.camaId}) homologada pela gestão.`,
      campus: target.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Homologação de Recadastramento');
  };

  // Confirmar Tomada de Posse Física (exclusivo Gestor - RF03)
  const handleConfirmarPosse = (moradorId) => {
    if (!isManager) return;
    const targetMorador = residents.find((m) => m.id === moradorId);
    if (!targetMorador || !targetMorador.termoAssinado) return;

    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const nextResidents = residents.map((m) =>
      m.id === moradorId
        ? { ...m, status: 'Ativo', dataPosse: dataHoje, tempoPermanenciaSemestres: 1 }
        : m
    );
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.coae'} (Equipe Administrativa)`,
      tipoAcao: 'Registro de Posse Física',
      detalhes: `Confirmada posse física da vaga ${targetMorador.camaId} pelo discente ${targetMorador.nome}. Status alterado para Ativo.`,
      campus: targetMorador.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Posse Registrada');
  };

  // Alocar Suplente em Cama Livre (exclusivo Gestor - RF02 / RF07)
  const handleConfirmAllocate = (bedId, newStudent) => {
    if (!isManager) return;
    const nextResidents = [newStudent, ...residents];
    setResidents(nextResidents);

    const nextRooms = rooms.map((room) => {
      const hasBed = room.camas.some((c) => c.id === bedId);
      if (!hasBed) return room;
      return {
        ...room,
        camas: room.camas.map((cama) =>
          cama.id === bedId
            ? { ...cama, status: 'Ocupada', moradorId: newStudent.id }
            : cama
        ),
      };
    });
    setRooms(nextRooms);

    const nextSuplentes = suplentes.filter((s) => s.matricula !== newStudent.matricula);
    setSuplentes(nextSuplentes);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.proae'} (Alocação de Vagas)`,
      tipoAcao: 'Alocação de Discente em Vaga',
      detalhes: `Discente ${newStudent.nome} vinculado ao leito ${bedId} no quarto ${newStudent.quarto}. Termo de Compromisso emitido.`,
      campus: newStudent.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud(
      { rooms: nextRooms, residents: nextResidents, suplentes: nextSuplentes, logs: nextLogs },
      'Alocação de Vaga'
    );
  };

  // Desligamento Formal de Morador (exclusivo Gestor - RF07)
  const handleConfirmDesligamento = (moradorId, motivo, justificativa, notificarSuplente) => {
    if (!isManager) return;
    const targetMorador = residents.find((m) => m.id === moradorId);
    if (!targetMorador) return;

    const nextResidents = residents.map((m) =>
      m.id === moradorId
        ? { ...m, status: 'Desligado', camaId: 'Nenhuma (Desligado)' }
        : m
    );
    setResidents(nextResidents);

    const nextRooms = rooms.map((room) => {
      const hasBed = room.camas.some((c) => c.id === targetMorador.camaId);
      if (!hasBed) return room;
      return {
        ...room,
        camas: room.camas.map((cama) =>
          cama.id === targetMorador.camaId
            ? { ...cama, status: notificarSuplente ? 'Livre' : 'Manutenção', moradorId: null }
            : cama
        ),
      };
    });
    setRooms(nextRooms);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.coae'} (Comissão de Permanência)`,
      tipoAcao: 'Desligamento de Morador',
      detalhes: `Morador ${targetMorador.nome} desligado. Motivo: ${motivo}. Parecer: ${justificativa || 'Nenhum'}. Vaga ${targetMorador.camaId} liberada para suplentes: ${notificarSuplente ? 'Sim' : 'Não'}.`,
      campus: targetMorador.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ rooms: nextRooms, residents: nextResidents, logs: nextLogs }, 'Desligamento');
  };

  // Cadastrar Novo Quarto (exclusivo Gestor - RF01)
  const handleConfirmCreateRoom = (novoQuarto) => {
    if (!isManager) return;
    const nextRooms = [...rooms, novoQuarto];
    setRooms(nextRooms);

    const campusNome =
      CAMPUS_NAMES[novoQuarto.campusId] ||
      CAMPI.find((c) => c.id === novoQuarto.campusId)?.nome ||
      novoQuarto.campusId;
    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.proae'} (Infraestrutura)`,
      tipoAcao: 'Cadastro de Novo Quarto',
      detalhes: `${novoQuarto.numero} (${novoQuarto.ala}, ${novoQuarto.bloco}) cadastrado com ${novoQuarto.capacidade} leitos.`,
      campus: campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ rooms: nextRooms, logs: nextLogs }, 'Novo Quarto');
  };

  // Salvar Nova Demanda (Morador para si ou Gestor em vistoria)
  const handleSaveDemand = async (novaDemanda) => {
    const { demand: savedDemand } = await createDemand({
      demand: novaDemanda,
      token: activeToken,
    });
    if (!savedDemand) throw new Error('A API não retornou a demanda criada.');
    const nextDemands = [savedDemand, ...demands];
    setDemands(nextDemands);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${savedDemand.moradorNome} (${savedDemand.origem})`,
      tipoAcao: 'Nova Demanda Registrada',
      detalhes: `Demanda ${savedDemand.id} aberta (${savedDemand.tipo}): "${savedDemand.titulo}".`,
      campus: savedDemand.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ demands: nextDemands, logs: nextLogs }, 'Nova Demanda');
  };

  // Atualizar Status ou Adicionar Mensagem em Demanda
  const handleUpdateDemandStatus = async (demandId, newStatus, updatedDemandData) => {
    // Morador só pode anexar mensagem na própria demanda, nunca alterar o status gerencial
    if (currentRole === 'morador' && !updatedDemandData) return;

    const changes = {};
    if (currentRole !== 'morador') changes.status = newStatus;
    const latestResponse = updatedDemandData?.respostas?.at(-1);
    if (latestResponse?.mensagem) changes.response = latestResponse.mensagem;
    const { demand: savedDemand } = await updateDemand({
      id: demandId,
      changes,
      token: activeToken,
    });
    if (!savedDemand) throw new Error('A API não retornou a demanda atualizada.');

    const nextDemands = demands.map((d) => (d.id === demandId ? savedDemand : d));
    setDemands(nextDemands);

    const actionLabel =
      currentRole === 'morador' ? 'Mensagem em Demanda' : 'Demanda Atualizada';
    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'usuario'} (${currentRole === 'morador' ? 'Morador' : 'Atendimento'})`,
      tipoAcao: actionLabel,
      detalhes: `Demanda ${demandId} atualizada (${newStatus}).`,
      campus: savedDemand.campusNome || currentStudentUser?.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ demands: nextDemands, logs: nextLogs }, actionLabel);
  };

  // Processar Inadimplência do Recadastramento (exclusivo Gestor - RN06)
  const handleApplyInadimplencia = (campusScope = effectiveCampus) => {
    if (!isManager) return;
    const nextResidents = residents.map((r) => {
      const inScope = campusScope === 'todos' || r.campusId === campusScope;
      if (inScope && r.status !== 'Desligado' && r.recadastramentoStatus === 'Pendente') {
        return { ...r, recadastramentoStatus: 'Desligamento Pendente' };
      }
      return r;
    });
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor'} (Gestão)`,
      tipoAcao: 'Inadimplência de Recadastramento',
      detalhes: 'Discentes inadimplentes com o prazo de recadastramento alterados para "Desligamento Pendente".',
      campus: CAMPUS_NAMES[campusScope] || 'Todos os Campi',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Inadimplência Recadastramento');
  };

  // Alternar Auxílio Transporte (exclusivo Gestor - RN05)
  const handleToggleAuxilioTransporte = (moradorId) => {
    if (!isManager) return;
    const target = residents.find((m) => m.id === moradorId);
    if (!target) return;
    const novoValor = !target.acumulaAuxilioTransporte;

    const nextResidents = residents.map((m) => {
      if (m.id !== moradorId) return m;
      return {
        ...m,
        acumulaAuxilioTransporte: novoValor,
        statusAcademico: novoValor ? 'Conflito de Auxílio Transporte' : 'Regular',
      };
    });
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.coae'} (Gestão)`,
      tipoAcao: 'Atualização de Auxílio Transporte',
      detalhes: `Registro de Auxílio Transporte alterado para ${novoValor ? 'Acúmulo Identificado' : 'Regular'} para ${target.nome}.`,
      campus: target.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Auxílio Transporte');
  };

  // Registrar Avaliação Acadêmica Completa pelo Gestor (RF04, RN01, RN02, RN03, RN05)
  const handleUpdateAcademicRecord = (moradorId, updates) => {
    if (!isManager) return;
    const target = residents.find((m) => m.id === moradorId);
    if (!target) return;

    const diag =
      updates.reprovacaoFalta || updates.reprovacaoMediaQtd > 2 || updates.trancamentoRegistrado
        ? 'Sinalizado para Desligamento'
        : updates.componentesMatriculados < 4
        ? 'Matrícula Insuficiente'
        : updates.acumulaAuxilioTransporte
        ? 'Conflito de Auxílio Transporte'
        : 'Regular';

    const nextResidents = residents.map((m) => {
      if (m.id !== moradorId) return m;
      return {
        ...m,
        ...updates,
        statusAcademico: diag,
        recadastramentoStatus: updates.trancamentoRegistrado
          ? 'Desligamento Pendente'
          : m.recadastramentoStatus,
      };
    });
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor'} (Auditoria Acadêmica)`,
      tipoAcao: 'Avaliação Acadêmica Registrada',
      detalhes: `Atualizado histórico de ${target.nome}: ${updates.componentesMatriculados} disc., faltas: ${updates.reprovacaoFalta ? 'Sim' : 'Não'}, trancamento: ${updates.trancamentoRegistrado ? 'Sim' : 'Não'}.`,
      campus: target.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Avaliação Acadêmica');
  };

  // Cadastrar Novo Membro (Exclusivo PROAE)
  const handleMemberCreated = (newMember) => {
    if (currentRole !== 'gestor_proae') return;
    let nextSuplentes = suplentes;
    if (newMember.role === 'morador') {
      const newSuplente = {
        id: `suplente-${Date.now()}`,
        matricula: newMember.matricula || `2026${Date.now().toString().slice(-6)}`,
        nome: newMember.nome,
        curso: newMember.curso || 'Curso de Graduação',
        alaRecomendada: 'Mista',
        classificacaoEdital: `${suplentes.length + 1}º Suplente Cadastrado`,
        contato: '(84) 99999-0000',
        email: newMember.email,
        campusId: newMember.campus,
        campusNome: newMember.campusNome,
      };
      nextSuplentes = [newSuplente, ...suplentes];
      setSuplentes(nextSuplentes);
    }

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.nome || 'Gestão PROAE'} (PROAE Central)`,
      tipoAcao: 'Cadastro de Novo Membro',
      detalhes: `Novo usuário ${newMember.nome} (${newMember.role.toUpperCase()}) cadastrado para ${newMember.campusNome}.`,
      campus: newMember.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ suplentes: nextSuplentes, logs: nextLogs }, 'Novo Membro');
  };

  // Modais Openers com travas de segurança por perfil
  const handleOpenAllocate = (cama, room, suplenteId = '') => {
    if (!isManager) return;
    setTargetBedForAllocate(cama);
    setTargetRoomForAllocate(room);
    setInitialSuplenteForAllocate(suplenteId);
    setAllocateModalOpen(true);
  };

  const handleOpenTermo = (morador) => {
    if (currentRole === 'morador') {
      // Morador só visualiza/assina o próprio termo
      setSelectedResidentForTermo(currentStudentUser);
    } else {
      setSelectedResidentForTermo(morador);
    }
    setTermoModalOpen(true);
  };

  const handleOpenDesligamento = (morador) => {
    if (!isManager) return;
    setSelectedResidentForDesligamento(morador);
    setDesligamentoModalOpen(true);
  };

  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      <Navbar
        currentRole={currentRole}
        selectedCampus={effectiveCampus}
        setSelectedCampus={setSelectedCampus}
        campi={CAMPI}
        imminentVacanciesCount={imminentVacanciesCount}
        academicAlertsCount={academicAlertsCount}
        pendingDemandsCount={pendingDemandsCount}
        studentNotifications={studentNotifications}
        onNavigate={navigateToTab}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        currentUser={currentUser}
        onLogout={logout}
        onOpenCadastrarMembro={() => setCadastrarMembroModalOpen(true)}
        onOpenProfile={() => setProfileModalOpen(true)}
      />

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar
          activeTab={effectiveActiveTab}
          setActiveTab={navigateToTab}
          currentRole={currentRole}
          currentStudentUser={currentStudentUser}
          imminentVacanciesCount={imminentVacanciesCount}
          academicAlertsCount={academicAlertsCount}
          pendingDemandsCount={pendingDemandsCount}
          studentOpenDemandsCount={studentOpenDemandsCount}
          mobileOpen={mobileMenuOpen}
          setMobileOpen={setMobileMenuOpen}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-full">
          {effectiveActiveTab === 'dashboard' && isManager && (
            <DashboardView
              rooms={rooms}
              residents={residents.filter((r) => r.status !== 'Desligado')}
              demands={demands}
              selectedCampus={effectiveCampus}
              onNavigate={navigateToTab}
            />
          )}

          {effectiveActiveTab === 'infrastructure' && isManager && (
            <InfrastructureView
              rooms={rooms}
              residents={residents}
              selectedCampus={effectiveCampus}
              onOpenAllocate={handleOpenAllocate}
              onOpenTermo={handleOpenTermo}
              onOpenDesligamento={handleOpenDesligamento}
              onOpenNewRoom={() => setNewRoomModalOpen(true)}
            />
          )}

          {effectiveActiveTab === 'allocations' && isManager && (
            <AllocationsView
              residents={residents}
              suplentes={suplentes}
              rooms={rooms}
              selectedCampus={effectiveCampus}
              onOpenAllocate={handleOpenAllocate}
              onOpenTermo={handleOpenTermo}
              onConfirmarPosse={handleConfirmarPosse}
              onOpenDesligamento={handleOpenDesligamento}
            />
          )}

          {effectiveActiveTab === 'academic' && (
            <AcademicComplianceView
              residents={residents}
              selectedCampus={effectiveCampus}
              currentRole={currentRole}
              currentStudentUser={currentStudentUser}
              onOpenDesligamento={handleOpenDesligamento}
              onOpenTermo={handleOpenTermo}
              onToggleAuxilioTransporte={handleToggleAuxilioTransporte}
              onUpdateAcademicRecord={handleUpdateAcademicRecord}
              onSubmeterComprovante={handleSubmeterComprovante}
            />
          )}

          {effectiveActiveTab === 'recadastramento' && (
            <RecadastramentoView
              campaigns={campaigns}
              residents={residents}
              selectedCampus={effectiveCampus}
              currentStudentUser={currentStudentUser}
              onApplyInadimplencia={handleApplyInadimplencia}
              onApproveRecadastramento={handleApproveRecadastramento}
              onSubmeterRecadastramento={handleSubmeterRecadastramento}
              onOpenDesligamento={handleOpenDesligamento}
              currentRole={currentRole}
            />
          )}

          {effectiveActiveTab === 'demands' && (
            <DemandsView
              demands={demands}
              selectedCampus={effectiveCampus}
              currentStudentUser={currentStudentUser}
              currentUser={currentUser}
              onOpenNewDemand={() => setNewDemandModalOpen(true)}
              onUpdateDemandStatus={handleUpdateDemandStatus}
              currentRole={currentRole}
            />
          )}

          {effectiveActiveTab === 'student_portal' && currentRole === 'morador' && (
            <StudentPortalView
              currentUser={currentStudentUser}
              profilePhotoUrl={currentUser?.foto}
              demands={demands}
              onOpenTermo={handleOpenTermo}
              onOpenNewDemand={() => setNewDemandModalOpen(true)}
              onSubmeterComprovante={handleSubmeterComprovante}
              onSubmeterRecadastramento={handleSubmeterRecadastramento}
            />
          )}

          {effectiveActiveTab === 'chat' && <ChatView />}

          {effectiveActiveTab === 'audit_logs' && currentRole === 'gestor_proae' && (
            <AuditLogsView logs={logs} />
          )}
        </main>
      </div>

      {/* Modais Interativos */}
      <TermoCompromissoModal
        isOpen={termoModalOpen}
        onClose={() => setTermoModalOpen(false)}
        morador={selectedResidentForTermo}
        onAssinarTermo={handleAssinarTermo}
        onConfirmarPosse={handleConfirmarPosse}
        currentRole={currentRole}
      />

      <AllocateBedModal
        isOpen={allocateModalOpen}
        onClose={() => setAllocateModalOpen(false)}
        targetBed={targetBedForAllocate}
        targetRoom={targetRoomForAllocate}
        initialSuplenteId={initialSuplenteForAllocate}
        suplentes={suplentes}
        residents={residents}
        onConfirmAllocate={handleConfirmAllocate}
      />

      <DesligamentoModal
        isOpen={desligamentoModalOpen}
        onClose={() => setDesligamentoModalOpen(false)}
        morador={selectedResidentForDesligamento}
        currentRole={currentRole}
        onConfirmDesligamento={handleConfirmDesligamento}
      />

      <NewDemandModal
        isOpen={newDemandModalOpen}
        onClose={() => setNewDemandModalOpen(false)}
        currentUser={currentStudentUser}
        residents={residents}
        selectedCampus={effectiveCampus}
        currentRole={currentRole}
        onSaveDemand={handleSaveDemand}
      />

      <NewRoomModal
        isOpen={newRoomModalOpen}
        onClose={() => setNewRoomModalOpen(false)}
        campi={CAMPI}
        currentRole={currentRole}
        selectedCampus={effectiveCampus}
        onConfirmCreateRoom={handleConfirmCreateRoom}
      />

      <CadastrarMembroModal
        isOpen={cadastrarMembroModalOpen}
        onClose={() => setCadastrarMembroModalOpen(false)}
        onMemberCreated={handleMemberCreated}
        currentUserRole={currentRole}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />
    </div>
  );
}
