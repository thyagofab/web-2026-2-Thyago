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
import { fetchPersistedSgmState, persistSgmState } from './services/profileService';

import {
  CAMPI,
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
  gestor_proae: Object.keys(TAB_PATHS),
  gestor_coae: ['dashboard', 'infrastructure', 'allocations', 'academic', 'demands', 'chat'],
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
  const { currentUser, authTokens, isAuthenticated, logout } = useAuth();
  const activeToken = authTokens?.idToken || authTokens?.accessToken || '';

  // Estado do Perfil e Campus ativo
  const currentRole = currentUser?.role || null;
  const [selectedCampus, setSelectedCampus] = useState(() => currentUser?.campus || 'todos');
  const [activeTab, setActiveTab] = useState(() => getTabFromPath(window.location.pathname));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cadastrarMembroModalOpen, setCadastrarMembroModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  const navigateToTab = (tab, role = currentRole) => {
    const path = TAB_PATHS[tab];
    if (!path) return;
    if (!role || !ROLE_PERMISSIONS[role]?.includes(tab)) {
      window.alert('Seu perfil não possui permissão para acessar esta página.');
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
      setSelectedCampus(user.campus || 'mossoro');
      navigateToTab('dashboard', user.role);
    } else {
      setSelectedCampus('todos');
      navigateToTab('dashboard', user.role);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) {
      if (window.location.pathname !== '/login') {
        window.history.replaceState(null, '', '/login');
      }
      return;
    }

    const initialTab = getTabFromPath(window.location.pathname);
    const allowedTabs = ROLE_PERMISSIONS[currentRole] || [];
    if (allowedTabs.length === 0) return;
    const safeTab = allowedTabs.includes(initialTab) ? initialTab : allowedTabs[0];
    if (window.location.pathname !== TAB_PATHS[safeTab]) {
      window.history.replaceState(null, '', TAB_PATHS[safeTab]);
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
  }, [currentRole, isAuthenticated]);

  // Estados dos Dados Centrais (sincronizados com DynamoDB via api.thyago.soneca.web.ufersa.dev.br/state)
  const [rooms, setRooms] = useState(INITIAL_ROOMS);
  const [residents, setResidents] = useState(INITIAL_RESIDENTS);
  const [suplentes, setSuplentes] = useState(INITIAL_SUPLENTES);
  const [demands, setDemands] = useState(INITIAL_DEMANDS);
  const [campaigns] = useState(INITIAL_CAMPAIGNS);
  const [logs, setLogs] = useState(INITIAL_LOGS);
  const [syncBadge, setSyncBadge] = useState('');

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    fetchPersistedSgmState({ token: activeToken })
      .then((res) => {
        if (cancelled || !res?.state) return;
        const st = res.state;
        if (Array.isArray(st.rooms)) setRooms(st.rooms);
        if (Array.isArray(st.residents)) setResidents(st.residents);
        if (Array.isArray(st.suplentes)) setSuplentes(st.suplentes);
        if (Array.isArray(st.demands)) setDemands(st.demands);
        if (Array.isArray(st.logs)) setLogs(st.logs);
      })
      .catch((err) => console.warn('Aviso ao buscar estado inicial na API:', err));
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, activeToken]);

  const syncToCloud = (nextPartial, actionType) => {
    const nextState = {
      rooms: nextPartial.rooms ?? rooms,
      residents: nextPartial.residents ?? residents,
      suplentes: nextPartial.suplentes ?? suplentes,
      demands: nextPartial.demands ?? demands,
      logs: nextPartial.logs ?? logs,
    };
    setSyncBadge(`Salvando em api.thyago.soneca.web.ufersa.dev.br...`);
    persistSgmState({ state: nextState, actionType, token: activeToken })
      .then(() => {
        setSyncBadge(`✓ Persistido no DynamoDB (${actionType})`);
        setTimeout(() => setSyncBadge(''), 3500);
      })
      .catch((err) => {
        console.warn('Falha ao sincronizar estado na API:', err);
        setSyncBadge('');
      });
  };

  // Estados dos Modais
  const [termoModalOpen, setTermoModalOpen] = useState(false);
  const [selectedResidentForTermo, setSelectedResidentForTermo] = useState(null);

  const [allocateModalOpen, setAllocateModalOpen] = useState(false);
  const [targetBedForAllocate, setTargetBedForAllocate] = useState(null);
  const [targetRoomForAllocate, setTargetRoomForAllocate] = useState(null);

  const [desligamentoModalOpen, setDesligamentoModalOpen] = useState(false);
  const [selectedResidentForDesligamento, setSelectedResidentForDesligamento] = useState(null);

  const [newDemandModalOpen, setNewDemandModalOpen] = useState(false);
  const [newRoomModalOpen, setNewRoomModalOpen] = useState(false);

  // Usuário padrão logado quando em visão do Morador
  const currentStudentUser =
    residents.find(
      (resident) =>
        resident.email?.toLowerCase() === currentUser?.email?.toLowerCase()
    ) ||
    residents.find((resident) => resident.id === 'morador-1') ||
    residents[0];

  // Contadores para alertas do Navbar
  const imminentVacanciesCount = residents.filter((r) => r.desocupacaoIminente).length;
  const academicAlertsCount = residents.filter(
    (r) => r.reprovacaoFalta || r.reprovacaoMediaQtd > 2 || r.componentesMatriculados < 4 || r.acumulaAuxilioTransporte
  ).length;
  const pendingDemandsCount = demands.filter((d) => d.status === 'Pendente').length;

  // Handler: Assinar Termo de Compromisso
  const handleAssinarTermo = (moradorId) => {
    const nextResidents = residents.map((m) =>
      m.id === moradorId ? { ...m, termoAssinado: true } : m
    );
    setResidents(nextResidents);

    const targetMorador = residents.find((m) => m.id === moradorId);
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

  // Handler: Confirmar Tomada de Posse Física
  const handleConfirmarPosse = (moradorId) => {
    const dataHoje = new Date().toLocaleDateString('pt-BR');
    const nextResidents = residents.map((m) =>
      m.id === moradorId
        ? { ...m, status: 'Ativo', dataPosse: dataHoje, tempoPermanenciaSemestres: 1 }
        : m
    );
    setResidents(nextResidents);

    const targetMorador = residents.find((m) => m.id === moradorId);
    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.coae'} (Equipe Administrativa)`,
      tipoAcao: 'Registro de Posse Física',
      detalhes: `Confirmada posse física da vaga ${targetMorador?.camaId} pelo discente ${targetMorador?.nome}. Status alterado para Ativo.`,
      campus: targetMorador?.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Posse Registrada');
  };

  // Handler: Alocar Suplente ou Convocado em Cama Livre
  const handleConfirmAllocate = (bedId, newStudent) => {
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

  // Handler: Desligamento Formal de Morador e Liberação Imediata da Vaga
  const handleConfirmDesligamento = (moradorId, motivo, justificativa, notificarSuplente) => {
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
            ? { ...cama, status: 'Livre', moradorId: null }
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

  // Handler: Cadastrar Novo Quarto (RF01 - Gestão de Infraestrutura)
  const handleConfirmCreateRoom = (novoQuarto) => {
    const nextRooms = [...rooms, novoQuarto];
    setRooms(nextRooms);

    const campusNome = CAMPI.find((c) => c.id === novoQuarto.campusId)?.nome || novoQuarto.campusId;
    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.proae'} (Infraestrutura)`,
      tipoAcao: 'Cadastro de Novo Quarto',
      detalhes: `Quarto ${novoQuarto.numero} (${novoQuarto.ala}, ${novoQuarto.bloco}) cadastrado com ${novoQuarto.capacidade} leitos.`,
      campus: campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ rooms: nextRooms, logs: nextLogs }, 'Novo Quarto');
  };

  // Handler: Salvar Nova Demanda
  const handleSaveDemand = (novaDemanda) => {
    const nextDemands = [novaDemanda, ...demands];
    setDemands(nextDemands);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${novaDemanda.moradorNome} (${novaDemanda.origem})`,
      tipoAcao: 'Nova Demanda Registrada',
      detalhes: `Demanda ${novaDemanda.id} aberta (${novaDemanda.tipo}): "${novaDemanda.titulo}".`,
      campus: novaDemanda.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ demands: nextDemands, logs: nextLogs }, 'Nova Demanda');
  };

  // Handler: Atualizar Status de Demanda
  const handleUpdateDemandStatus = (demandId, newStatus, updatedDemandData) => {
    const nextDemands = demands.map((d) => {
      if (d.id !== demandId) return d;
      if (updatedDemandData) return updatedDemandData;
      return {
        ...d,
        status: newStatus,
        dataAtualizacao: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
      };
    });
    setDemands(nextDemands);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'gestor.coae'} (Atendimento)`,
      tipoAcao: 'Status de Demanda Atualizado',
      detalhes: `Demanda ${demandId} teve seu status alterado para "${newStatus}".`,
      campus: 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ demands: nextDemands, logs: nextLogs }, 'Demanda Atualizada');
  };

  // Handler: Processar Inadimplência do Recadastramento
  const handleApplyInadimplencia = () => {
    const nextResidents = residents.map((r) =>
      r.recadastramentoStatus === 'Pendente'
        ? { ...r, recadastramentoStatus: 'Desligamento Pendente' }
        : r
    );
    setResidents(nextResidents);

    const newLog = {
      id: `LOG-${Date.now().toString().slice(-4)}`,
      timestamp: new Date().toLocaleString('pt-BR'),
      usuario: `${currentUser?.email || 'sistema.regras'} (PROAE)`,
      tipoAcao: 'Inadimplência de Recadastramento',
      detalhes: 'Discentes inadimplentes com o prazo de recadastramento alterados para "Desligamento Pendente".',
      campus: 'Todos os Campi',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Recadastramento');
  };

  // Handler: Alternar registro manual de Auxílio Transporte (Incompatibilidade)
  const handleToggleAuxilioTransporte = (moradorId) => {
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
      usuario: `${currentUser?.email || 'gestor.coae'} (Registro Manual de Benefício)`,
      tipoAcao: 'Atualização de Auxílio Transporte',
      detalhes: `Registro de Auxílio Transporte alterado para ${novoValor ? 'Acúmulo Identificado' : 'Regular'} para ${target.nome}.`,
      campus: target.campusNome || 'Campus Mossoró',
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ residents: nextResidents, logs: nextLogs }, 'Auxílio Transporte');
  };

  // Handler: Cadastrar Novo Membro (Exclusivo PROAE)
  const handleMemberCreated = (newMember) => {
    let nextSuplentes = suplentes;
    if (newMember.role === 'morador') {
      const newSuplente = {
        id: `suplente-${Date.now()}`,
        matricula: newMember.matricula || `2026${Date.now().toString().slice(-6)}`,
        nome: newMember.nome,
        curso: newMember.curso || 'Curso de Graduação',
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
      tipoAcao: 'Cadastro de Novo Membro (Cognito)',
      detalhes: `Novo usuário ${newMember.nome} (${newMember.role.toUpperCase()}) criado no AWS Cognito e cadastrado para o ${newMember.campusNome}.`,
      campus: newMember.campusNome,
    };
    const nextLogs = [newLog, ...logs];
    setLogs(nextLogs);
    syncToCloud({ suplentes: nextSuplentes, logs: nextLogs }, 'Novo Membro');
  };

  // Modais Openers
  const handleOpenAllocate = (cama, room) => {
    setTargetBedForAllocate(cama);
    setTargetRoomForAllocate(room);
    setAllocateModalOpen(true);
  };

  const handleOpenTermo = (morador) => {
    setSelectedResidentForTermo(morador);
    setTermoModalOpen(true);
  };

  const handleOpenDesligamento = (morador) => {
    setSelectedResidentForDesligamento(morador);
    setDesligamentoModalOpen(true);
  };

  // Se não estiver autenticado, exibe a tela de login
  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans text-slate-900">
      
      {/* Top Navbar */}
      <Navbar
        currentRole={currentRole}
        selectedCampus={selectedCampus}
        setSelectedCampus={setSelectedCampus}
        campi={CAMPI}
        imminentVacanciesCount={imminentVacanciesCount}
        academicAlertsCount={academicAlertsCount}
        pendingDemandsCount={pendingDemandsCount}
        onNavigate={navigateToTab}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        currentUser={currentUser}
        onLogout={logout}
        onOpenCadastrarMembro={() => setCadastrarMembroModalOpen(true)}
        onOpenProfile={() => setProfileModalOpen(true)}
      />

      {/* Main Body */}
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        
        {/* Sidebar Navigation */}
        <Sidebar
          activeTab={activeTab}
          setActiveTab={navigateToTab}
          currentRole={currentRole}
          imminentVacanciesCount={imminentVacanciesCount}
          academicAlertsCount={academicAlertsCount}
          pendingDemandsCount={pendingDemandsCount}
          mobileOpen={mobileMenuOpen}
          setMobileOpen={setMobileMenuOpen}
        />

        {/* Content Area */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-full">
          {activeTab === 'dashboard' && (
            <DashboardView
              rooms={rooms}
              residents={residents}
              demands={demands}
              selectedCampus={selectedCampus}
              onNavigate={navigateToTab}
            />
          )}

          {activeTab === 'infrastructure' && (
            <InfrastructureView
              rooms={rooms}
              residents={residents}
              selectedCampus={selectedCampus}
              onOpenAllocate={handleOpenAllocate}
              onOpenTermo={handleOpenTermo}
              onOpenDesligamento={handleOpenDesligamento}
              onOpenNewRoom={() => setNewRoomModalOpen(true)}
            />
          )}

          {activeTab === 'allocations' && (
            <AllocationsView
              residents={residents}
              suplentes={suplentes}
              rooms={rooms}
              selectedCampus={selectedCampus}
              onOpenAllocate={handleOpenAllocate}
              onOpenTermo={handleOpenTermo}
              onConfirmarPosse={handleConfirmarPosse}
              onOpenDesligamento={handleOpenDesligamento}
            />
          )}

          {activeTab === 'academic' && (
            <AcademicComplianceView
              residents={residents}
              selectedCampus={selectedCampus}
              onOpenDesligamento={handleOpenDesligamento}
              onOpenTermo={handleOpenTermo}
              onToggleAuxilioTransporte={handleToggleAuxilioTransporte}
            />
          )}

          {activeTab === 'recadastramento' && (
            <RecadastramentoView
              campaigns={campaigns}
              residents={residents}
              onApplyInadimplencia={handleApplyInadimplencia}
              onOpenDesligamento={handleOpenDesligamento}
              currentRole={currentRole}
            />
          )}

          {activeTab === 'demands' && (
            <DemandsView
              demands={demands}
              onOpenNewDemand={() => setNewDemandModalOpen(true)}
              onUpdateDemandStatus={handleUpdateDemandStatus}
              currentRole={currentRole}
            />
          )}

          {activeTab === 'student_portal' && (
            <StudentPortalView
              currentUser={currentStudentUser}
              demands={demands}
              onOpenTermo={handleOpenTermo}
              onOpenNewDemand={() => setNewDemandModalOpen(true)}
            />
          )}

          {activeTab === 'chat' && <ChatView />}

          {activeTab === 'audit_logs' && (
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
        suplentes={suplentes}
        residents={residents}
        onConfirmAllocate={handleConfirmAllocate}
      />

      <DesligamentoModal
        isOpen={desligamentoModalOpen}
        onClose={() => setDesligamentoModalOpen(false)}
        morador={selectedResidentForDesligamento}
        onConfirmDesligamento={handleConfirmDesligamento}
      />

      <NewDemandModal
        isOpen={newDemandModalOpen}
        onClose={() => setNewDemandModalOpen(false)}
        currentUser={currentStudentUser}
        currentRole={currentRole}
        onSaveDemand={handleSaveDemand}
      />

      <NewRoomModal
        isOpen={newRoomModalOpen}
        onClose={() => setNewRoomModalOpen(false)}
        campi={CAMPI}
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

      {syncBadge && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-emerald-300 border border-slate-700 px-3.5 py-2 rounded-xl shadow-lg text-xs font-mono">
          {syncBadge}
        </div>
      )}

    </div>
  );
}
