import { useState } from 'react';
import {
  CheckCircle,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  ClipboardList,
  Lock,
  Send,
} from 'lucide-react';

const formatarTelefone = (valor) => {
  const digits = valor.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

export default function RecadastramentoView({
  campaigns,
  residents,
  selectedCampus = 'todos',
  currentStudentUser,
  onApplyInadimplencia,
  onApproveRecadastramento,
  onSubmeterRecadastramento,
  onOpenDesligamento,
  currentRole,
}) {
  const activeCampaign = campaigns[0];
  const isStudent = currentRole === 'morador';

  // Estados da visão do Gestor
  const [processadoSucesso, setProcessadoSucesso] = useState(false);
  const [filterStatus, setFilterStatus] = useState('todos');

  // Estados do formulário individual do Morador
  const [confirmaInteresse, setConfirmaInteresse] = useState(true);
  const [telefoneContato, setTelefoneContato] = useState(
    currentStudentUser?.telefone || '(84) 99876-5432'
  );
  const [previsaoConclusao, setPrevisaoConclusao] = useState('2026.2 (Semestre 8)');
  const [erroForm, setErroForm] = useState('');
  const [enviadoSucesso, setEnviadoSucesso] = useState(false);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'Aprovado':
        return 'bg-ufersa-green-100 text-ufersa-green-800 border-ufersa-green-300';
      case 'Em Análise':
        return 'bg-sky-100 text-sky-800 border-sky-300';
      case 'Pendente':
        return 'bg-amber-100 text-amber-800 border-amber-300';
      case 'Desligamento Pendente':
        return 'bg-rose-100 text-rose-800 border-rose-300 animate-pulse';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  // ============================================================================
  // VISÃO EXCLUSIVA E RESTRITA DO MORADOR (Apenas os próprios dados - RNF01)
  // ============================================================================
  if (isStudent) {
    const meuStatus = currentStudentUser?.recadastramentoStatus || 'Pendente';
    const matriculaInsuficiente = (currentStudentUser?.componentesMatriculados ?? 4) < 4;
    const possuiTrancamento = Boolean(currentStudentUser?.trancamentoRegistrado);

    const handleStudentSubmit = (e) => {
      e.preventDefault();
      if (possuiTrancamento) {
        setErroForm(
          'Seu recadastramento está bloqueado devido a registro de trancamento de matrícula no semestre vigente.'
        );
        return;
      }
      if (matriculaInsuficiente) {
        setErroForm(
          'É necessário comprovar matrícula em no mínimo 4 componentes curriculares na aba "Minha Situação Acadêmica" antes de renovar a vaga.'
        );
        return;
      }
      if (!confirmaInteresse) {
        setErroForm('Confirme seu interesse expresso em permanecer na moradia.');
        return;
      }
      if (!/^\d{4}\.\d+\s+\(Semestre\s+\d+\)$/.test(previsaoConclusao.trim())) {
        setErroForm('Informe a previsão no formato: 2026.2 (Semestre 8).');
        return;
      }
      if (telefoneContato.replace(/\D/g, '').length < 10) {
        setErroForm('Informe um telefone válido com DDD, ex: (84) 99876-5432.');
        return;
      }

      setErroForm('');
      onSubmeterRecadastramento?.(currentStudentUser.id, {
        telefone: telefoneContato,
        previsaoConclusao: previsaoConclusao.trim(),
      });
      setEnviadoSucesso(true);
      setTimeout(() => setEnviadoSucesso(false), 4500);
    };

    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Header Pessoal do Morador */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Meu Recadastramento Semestral
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
                Campanha {activeCampaign.periodo}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Confirmação semestral obrigatória de interesse na permanência da vaga ({currentStudentUser?.quarto} • {currentStudentUser?.camaId}).
            </p>
          </div>

          <span
            className={`px-3 py-1.5 rounded-full font-bold text-xs border self-start sm:self-auto ${getStatusBadge(
              meuStatus
            )}`}
          >
            Meu Status: {meuStatus}
          </span>
        </div>

        {/* Banner da Campanha */}
        <div className="bg-gradient-to-br from-ufersa-blue-900 to-ufersa-blue-950 text-white rounded-2xl p-6 shadow-md border border-ufersa-blue-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-ufersa-green-400">
                Edital Unificado de Renovação • PROAE
              </span>
              <h2 className="text-lg font-black tracking-tight mt-1">{activeCampaign.titulo}</h2>
              <p className="text-xs text-ufersa-blue-200 mt-1 max-w-2xl leading-relaxed">
                {activeCampaign.descricao}
              </p>
            </div>
            <div className="flex flex-col md:items-end shrink-0 text-xs">
              <span className="text-ufersa-blue-300">Prazo Limite:</span>
              <strong className="text-white font-mono text-sm">
                {activeCampaign.dataInicio} até {activeCampaign.dataFim}
              </strong>
            </div>
          </div>
        </div>

        {/* Resumo de Requisitos do Próprio Discente */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 block">Minha Matrícula Ativa:</span>
            <strong
              className={`text-base font-black mt-1 block ${
                matriculaInsuficiente ? 'text-rose-700' : 'text-ufersa-green-700'
              }`}
            >
              {currentStudentUser?.componentesMatriculados ?? 5} disciplinas
            </strong>
            <span className="text-[11px] text-slate-400">Mínimo exigido: 4 componentes</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 block">Vínculo no Semestre:</span>
            <strong
              className={`text-base font-black mt-1 block ${
                possuiTrancamento ? 'text-rose-700' : 'text-ufersa-green-700'
              }`}
            >
              {possuiTrancamento ? 'Trancamento Identificado' : 'Regular (Sem Trancamento)'}
            </strong>
            <span className="text-[11px] text-slate-400">Vedado trancar o semestre</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 block">Situação da Renovação:</span>
            <strong className="text-base font-black mt-1 block text-slate-900">{meuStatus}</strong>
            <span className="text-[11px] text-slate-400">Semestre vigente {activeCampaign.periodo}</span>
          </div>
        </div>

        {/* Formulário ou Confirmação de Homologação */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-4">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Declaração Semestral de Permanência
              </h3>
              <p className="text-xs text-slate-500">
                Dados exclusivos do morador {currentStudentUser?.nome} (Matrícula {currentStudentUser?.matricula}).
              </p>
            </div>
          </div>

          {possuiTrancamento ? (
            <div className="p-4 bg-rose-50 rounded-xl border border-rose-200 text-rose-950 text-xs flex items-start gap-3">
              <Lock className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-sm font-bold text-rose-900 block">
                  Recadastramento Bloqueado
                </strong>
                <p className="mt-1 leading-relaxed">
                  Consta trancamento de matrícula no semestre vigente. Conforme o regimento da PROAE, não é permitida a renovação da vaga nesta condição. Procure a COAE do seu campus.
                </p>
              </div>
            </div>
          ) : meuStatus === 'Aprovado' ? (
            <div className="p-4 bg-ufersa-green-50 rounded-xl border border-ufersa-green-200 text-ufersa-green-950 text-xs flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-ufersa-green-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-sm font-bold text-ufersa-green-900 block">
                  Recadastramento {activeCampaign.periodo} Homologado!
                </strong>
                <p className="mt-1 leading-relaxed">
                  Sua renovação semestral de moradia já foi analisada e aprovada pela equipe COAE/PROAE. Sua vaga permanece regular para o semestre vigente.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleStudentSubmit} className="space-y-4 text-sm">
              <div className="p-4 bg-amber-50/60 rounded-xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
                <strong>Importante:</strong> A não submissão deste formulário dentro do prazo estipulado altera automaticamente o status da vaga para <em>&quot;Desligamento Pendente&quot;</em>.
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmaInteresse}
                  onChange={(e) => setConfirmaInteresse(e.target.checked)}
                  className="mt-1 rounded border-slate-300 text-ufersa-green-600 focus:ring-ufersa-green-500"
                />
                <span className="text-xs sm:text-sm text-slate-800 font-semibold">
                  Declaro expressamente meu interesse em permanecer residindo na Moradia Estudantil da UFERSA no período letivo {activeCampaign.periodo}, cumprindo integralmente as normas regimentais.
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Previsão de Conclusão do Curso:
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="2026.2 (Semestre 8)"
                    value={previsaoConclusao}
                    onChange={(e) => setPrevisaoConclusao(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Telefone / WhatsApp Atualizado:
                  </label>
                  <input
                    type="tel"
                    required
                    value={telefoneContato}
                    onChange={(e) => setTelefoneContato(formatarTelefone(e.target.value))}
                    placeholder="(84) 99876-5432"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none font-mono"
                  />
                </div>
              </div>

              {erroForm && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl font-semibold text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{erroForm}</span>
                </div>
              )}

              {enviadoSucesso && (
                <div className="p-3 bg-ufersa-green-600 text-white rounded-xl font-bold text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Recadastramento enviado com sucesso e salvo para análise da COAE/PROAE!</span>
                </div>
              )}

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={!confirmaInteresse}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-ufersa-green-700 hover:bg-ufersa-green-800 disabled:bg-slate-400 shadow-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {meuStatus === 'Em Análise'
                    ? 'Atualizar Dados do Recadastramento'
                    : 'Enviar Meu Recadastramento'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // VISÃO ADMINISTRATIVA EXCLUSIVA DOS GESTORES (PROAE / COAE)
  // ============================================================================
  const activeScopedResidents = residents.filter(
    (r) =>
      r.status !== 'Desligado' &&
      (selectedCampus === 'todos' || r.campusId === selectedCampus)
  );

  const filteredResidents = activeScopedResidents.filter((r) => {
    if (filterStatus === 'todos') return true;
    return r.recadastramentoStatus === filterStatus;
  });

  const handleProcessar = () => {
    onApplyInadimplencia(selectedCampus);
    setProcessadoSucesso(true);
    setTimeout(() => setProcessadoSucesso(false), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Gestão de Recadastramento Semestral
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-200">
              Campanha Ativa: {activeCampaign.periodo}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Homologação das renovações de vagas, verificação de matrícula mínima e controle de inadimplência.
          </p>
        </div>

        <button
          onClick={handleProcessar}
          className="px-3.5 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-xl text-xs font-bold shadow-xs transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          title="Alterar discentes pendentes no prazo para Desligamento Pendente"
        >
          <ShieldAlert className="w-4 h-4" />
          Processar Inadimplência
        </button>
      </div>

      {processadoSucesso && (
        <div className="p-4 bg-rose-600 text-white rounded-2xl text-xs font-bold shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-white shrink-0" />
            <span>
              Processamento concluído! Discentes com recadastramento pendente foram enquadrados em &quot;Desligamento Pendente&quot;.
            </span>
          </div>
        </div>
      )}

      {/* Card da Campanha Vigente */}
      <div className="bg-gradient-to-br from-ufersa-blue-900 to-ufersa-blue-950 text-white rounded-2xl p-6 shadow-md border border-ufersa-blue-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-ufersa-blue-800/80 pb-5">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-ufersa-green-400">
              Edital Unificado de Renovação
            </span>
            <h2 className="text-lg font-black tracking-tight mt-1">{activeCampaign.titulo}</h2>
            <p className="text-xs text-ufersa-blue-200 mt-1 max-w-2xl leading-relaxed">
              {activeCampaign.descricao}
            </p>
          </div>

          <div className="flex flex-col items-end shrink-0 text-xs">
            <span className="text-ufersa-blue-300">Prazo de Submissão:</span>
            <strong className="text-white font-mono text-sm">
              {activeCampaign.dataInicio} até {activeCampaign.dataFim}
            </strong>
            <span className="mt-1 px-2.5 py-0.5 rounded-full bg-ufersa-green-600/70 border border-ufersa-green-400/50 text-xs font-bold text-ufersa-green-100">
              Status: {activeCampaign.status}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5">
          <div className="bg-white/10 rounded-xl p-3.5 border border-white/10">
            <span className="text-xs text-ufersa-blue-300">Residentes no Escopo:</span>
            <p className="text-2xl font-black mt-1">{activeScopedResidents.length}</p>
          </div>

          <div className="bg-white/10 rounded-xl p-3.5 border border-white/10">
            <span className="text-xs text-ufersa-blue-300">Formulários Submetidos:</span>
            <p className="text-2xl font-black text-ufersa-green-300 mt-1">
              {
                activeScopedResidents.filter(
                  (r) =>
                    r.recadastramentoStatus === 'Aprovado' ||
                    r.recadastramentoStatus === 'Em Análise'
                ).length
              }
            </p>
          </div>

          <div className="bg-white/10 rounded-xl p-3.5 border border-white/10">
            <span className="text-xs text-ufersa-blue-300">Pendentes / Inadimplentes:</span>
            <p className="text-2xl font-black text-rose-300 mt-1">
              {
                activeScopedResidents.filter(
                  (r) =>
                    r.recadastramentoStatus === 'Pendente' ||
                    r.recadastramentoStatus === 'Desligamento Pendente'
                ).length
              }
            </p>
          </div>
        </div>
      </div>

      {/* Tabela Gerencial */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-bold text-slate-800">
            Acompanhamento de Residentes na Campanha {activeCampaign.periodo}
          </span>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-medium">Filtrar por Status:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
            >
              <option value="todos">Todos ({activeScopedResidents.length})</option>
              <option value="Aprovado">Aprovados</option>
              <option value="Em Análise">Em Análise</option>
              <option value="Pendente">Pendentes de Envio</option>
              <option value="Desligamento Pendente">Desligamento Pendente</option>
            </select>
          </div>
        </div>

        {/* Cards Mobile (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredResidents.map((morador) => {
            const cumpreMatricula =
              morador.componentesMatriculados >= 4 && !morador.trancamentoRegistrado;
            return (
              <div key={morador.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <strong className="text-slate-900 font-bold text-sm block">
                      {morador.nome}
                    </strong>
                    <span className="text-slate-500 font-mono">
                      {morador.matricula} · {morador.quarto} ({morador.camaId})
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold border shrink-0 ${getStatusBadge(
                      morador.recadastramentoStatus
                    )}`}
                  >
                    {morador.recadastramentoStatus}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className={cumpreMatricula ? 'text-ufersa-green-700 font-semibold' : 'text-rose-700 font-bold'}>
                    {morador.componentesMatriculados} componentes · {morador.campusNome}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {morador.recadastramentoStatus === 'Em Análise' && cumpreMatricula && (
                      <button
                        onClick={() => onApproveRecadastramento?.(morador.id)}
                        className="px-3 py-1.5 bg-ufersa-green-700 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Homologar
                      </button>
                    )}
                    {(morador.recadastramentoStatus === 'Desligamento Pendente' ||
                      (morador.recadastramentoStatus === 'Em Análise' && !cumpreMatricula)) && (
                      <button
                        onClick={() => onOpenDesligamento(morador)}
                        className="px-3 py-1.5 bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                      >
                        Desligar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Tabela Desktop (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-xs tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Discente / Curso</th>
                <th className="px-3 py-3.5">Vaga Atual</th>
                <th className="px-3 py-3.5">Campus</th>
                <th className="px-3 py-3.5 text-center">Status no Recadastramento</th>
                <th className="px-3 py-3.5 text-center">Matrícula Mínima</th>
                <th className="px-4 py-3.5 text-right">Ação da Gestão</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResidents.map((morador) => {
                const cumpreMatricula =
                  morador.componentesMatriculados >= 4 && !morador.trancamentoRegistrado;

                return (
                  <tr key={morador.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3">
                      <strong className="text-slate-900 font-bold block">{morador.nome}</strong>
                      <span className="text-xs text-slate-500 font-mono">
                        {morador.matricula} • {morador.curso}
                      </span>
                    </td>

                    <td className="px-3 py-3">
                      <span className="font-semibold text-slate-800">{morador.quarto}</span>
                      <span className="text-slate-500 text-xs block">{morador.camaId}</span>
                    </td>

                    <td className="px-3 py-3 text-slate-600">{morador.campusNome}</td>

                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full font-bold text-xs border ${getStatusBadge(
                          morador.recadastramentoStatus
                        )}`}
                      >
                        {morador.recadastramentoStatus}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-center">
                      <span
                        className={`font-semibold ${
                          cumpreMatricula ? 'text-ufersa-green-700' : 'text-rose-700 font-bold'
                        }`}
                      >
                        {morador.componentesMatriculados} componentes
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {morador.recadastramentoStatus === 'Em Análise' && cumpreMatricula && (
                          <button
                            onClick={() => onApproveRecadastramento?.(morador.id)}
                            className="px-2.5 py-1 bg-ufersa-green-700 hover:bg-ufersa-green-800 text-white font-bold rounded-lg text-xs transition cursor-pointer"
                          >
                            Homologar
                          </button>
                        )}
                        {(morador.recadastramentoStatus === 'Desligamento Pendente' ||
                          (morador.recadastramentoStatus === 'Em Análise' && !cumpreMatricula)) ? (
                          <button
                            onClick={() => onOpenDesligamento(morador)}
                            className="px-2.5 py-1 bg-rose-700 hover:bg-rose-800 text-white font-bold rounded-lg text-xs transition shadow-2xs cursor-pointer"
                          >
                            Iniciar Desligamento
                          </button>
                        ) : morador.recadastramentoStatus === 'Aprovado' ? (
                          <span className="text-ufersa-green-700 font-semibold text-xs">
                            Renovado
                          </span>
                        ) : morador.recadastramentoStatus === 'Pendente' ? (
                          <span className="text-amber-700 font-medium text-xs">
                            Aguardando envio
                          </span>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
