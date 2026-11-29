import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  GraduationCap,
  Info,
  Minus,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  UserX,
  X,
  XCircle,
} from 'lucide-react';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'M';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function evaluateResident(resident) {
  const matriculaBaixa = (resident.componentesMatriculados ?? 0) < 4;
  const falta = Boolean(resident.reprovacaoFalta);
  const excessoMedia = (resident.reprovacaoMediaQtd ?? 0) > 2;
  const trancado = Boolean(resident.trancamentoRegistrado);
  const conflitoAuxilio = Boolean(resident.acumulaAuxilioTransporte);
  const prazoFinal = Boolean(resident.desocupacaoIminente);

  const isCritical = falta || excessoMedia || trancado;
  const isWarning = !isCritical && (matriculaBaixa || conflitoAuxilio || prazoFinal);
  const hasAnyAlert = isCritical || isWarning;

  let badgeLabel = 'Regular';
  let badgeTone = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let dotTone = 'bg-emerald-500';

  if (trancado) {
    badgeLabel = 'Matrícula Trancada';
    badgeTone = 'bg-rose-50 text-rose-700 border-rose-200';
    dotTone = 'bg-rose-500';
  } else if (falta || excessoMedia) {
    badgeLabel = 'Risco de Desligamento';
    badgeTone = 'bg-rose-50 text-rose-700 border-rose-200';
    dotTone = 'bg-rose-500';
  } else if (matriculaBaixa) {
    badgeLabel = 'Carga Insuficiente';
    badgeTone = 'bg-amber-50 text-amber-800 border-amber-200';
    dotTone = 'bg-amber-500';
  } else if (conflitoAuxilio) {
    badgeLabel = 'Conflito de Auxílio';
    badgeTone = 'bg-amber-50 text-amber-800 border-amber-200';
    dotTone = 'bg-amber-500';
  } else if (prazoFinal) {
    badgeLabel = 'Período Final';
    badgeTone = 'bg-sky-50 text-sky-800 border-sky-200';
    dotTone = 'bg-sky-500';
  }

  return {
    matriculaBaixa,
    falta,
    excessoMedia,
    trancado,
    conflitoAuxilio,
    prazoFinal,
    isCritical,
    isWarning,
    hasAnyAlert,
    badgeLabel,
    badgeTone,
    dotTone,
  };
}

function ToggleRow({ checked, onChange, title, description, danger = false }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
        checked
          ? danger
            ? 'bg-rose-50/80 border-rose-300'
            : 'bg-amber-50/80 border-amber-300'
          : 'bg-white border-slate-200 hover:border-slate-300'
      }`}
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-slate-900">{title}</p>
        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{description}</p>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? (danger ? 'bg-rose-600' : 'bg-amber-500') : 'bg-slate-200'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}

export default function AcademicComplianceView({
  residents,
  selectedCampus,
  currentRole,
  currentStudentUser,
  onOpenDesligamento,
  onOpenTermo,
  onToggleAuxilioTransporte,
  onUpdateAcademicRecord,
  onSubmeterComprovante,
}) {
  const isStudent = currentRole === 'morador';

  // Estados da visão Gerencial
  const [searchTerm, setSearchTerm] = useState('');
  const [filterMode, setFilterMode] = useState('todos'); // 'todos' | 'pendencias' | 'criticos' | 'regulares'
  const [showRulesInfo, setShowRulesInfo] = useState(false);
  const [editingResident, setEditingResident] = useState(null);
  const [editForm, setEditForm] = useState({
    componentesMatriculados: 5,
    reprovacaoMediaQtd: 0,
    reprovacaoFalta: false,
    trancamentoRegistrado: false,
    acumulaAuxilioTransporte: false,
  });

  // Estados da visão Individual do Morador
  const [componentesInput, setComponentesInput] = useState(
    currentStudentUser?.componentesMatriculados || 5
  );
  const [arquivoComprovante, setArquivoComprovante] = useState(null);
  const [erroComprovante, setErroComprovante] = useState('');
  const [comprovanteEnviado, setComprovanteEnviado] = useState(false);

  // ============================================================================
  // 1. VISÃO INDIVIDUAL DO MORADOR (UX Limpa, Moderna e Mobile-First)
  // ============================================================================
  if (isStudent) {
    const me = currentStudentUser || {};
    const comp = me.componentesMatriculados ?? 5;
    const repMedia = me.reprovacaoMediaQtd ?? 0;
    const repFalta = Boolean(me.reprovacaoFalta);
    const trancado = Boolean(me.trancamentoRegistrado);
    const acumulaTransp = Boolean(me.acumulaAuxilioTransporte);
    const prazoMax = (me.duracaoRegularSemestres || 8) + 2;
    const semAtual = me.semestreAtual || 1;
    const ocupacaoPct = Math.min(100, Math.round((semAtual / prazoMax) * 100));
    const discPct = Math.min(100, Math.round((comp / 6) * 100));
    const regular = comp >= 4 && !repFalta && repMedia <= 2 && !trancado && !acumulaTransp;

    const handleArquivoChange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.type !== 'application/pdf') {
        setErroComprovante('Selecione um documento em formato PDF.');
        setArquivoComprovante(null);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErroComprovante('O documento deve ter tamanho máximo de 5 MB.');
        setArquivoComprovante(null);
        return;
      }
      setErroComprovante('');
      setArquivoComprovante(file);
    };

    const handleEnviarMeuComprovante = (e) => {
      e.preventDefault();
      const numDisc = Number(componentesInput);
      if (!Number.isInteger(numDisc) || numDisc < 1 || numDisc > 12) {
        setErroComprovante('Informe entre 1 e 12 componentes matriculados.');
        return;
      }
      if (!arquivoComprovante) {
        setErroComprovante('Anexe o atestado de matrícula em PDF emitido pelo SIGAA.');
        return;
      }
      setErroComprovante('');
      onSubmeterComprovante?.(me.id, numDisc, arquivoComprovante.name);
      setArquivoComprovante(null);
      setComprovanteEnviado(true);
      setTimeout(() => setComprovanteEnviado(false), 4500);
    };

    return (
      <div className="space-y-5 max-w-4xl mx-auto">
        {/* Header Card */}
        <header className="rounded-2xl border border-blue-100 bg-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-600 mb-1">
              Acompanhamento Individual · 2026.1
            </p>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950">
              Minha Situação Acadêmica
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Consulte seus indicadores de permanência e envie seu comprovante semestral de matrícula.
            </p>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold self-start sm:self-auto shrink-0 ${
              regular
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-900 border-amber-200'
            }`}
          >
            {regular ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            )}
            <span>{regular ? 'Cadastro em Conformidade' : 'Requer Atenção'}</span>
          </div>
        </header>

        {/* Indicadores Visuais com Barras de Progresso */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card Carga Horária */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Carga Letiva Atual
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  <strong className="text-3xl font-black text-slate-950">{comp}</strong>
                  <span className="text-xs font-semibold text-slate-500">
                    disciplinas ativas
                  </span>
                </div>
              </div>
              <span
                className={`p-2.5 rounded-xl ${
                  comp >= 4 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                }`}
              >
                <BookOpen className="w-5 h-5" />
              </span>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-[11px] font-semibold mb-1.5">
                <span className={comp >= 4 ? 'text-emerald-700' : 'text-rose-700'}>
                  {comp >= 4 ? 'Mínimo atingido' : 'Abaixo do mínimo exigido'}
                </span>
                <span className="text-slate-400">Mínimo: 4 disciplinas</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    comp >= 4 ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                  style={{ width: `${discPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Card Tempo de Permanência */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Ciclo de Permanência
                </span>
                <div className="mt-2 flex items-baseline gap-2">
                  <strong className="text-3xl font-black text-slate-950">
                    {semAtual}º
                  </strong>
                  <span className="text-xs font-semibold text-slate-500">
                    de {prazoMax} semestres
                  </span>
                </div>
              </div>
              <span
                className={`p-2.5 rounded-xl ${
                  me.desocupacaoIminente
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-blue-50 text-blue-600'
                }`}
              >
                <CalendarClock className="w-5 h-5" />
              </span>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-[11px] font-semibold mb-1.5">
                <span className={me.desocupacaoIminente ? 'text-amber-700' : 'text-slate-600'}>
                  {me.desocupacaoIminente ? 'Período final da concessão' : 'Dentro do prazo regular'}
                </span>
                <span className="text-slate-400">{ocupacaoPct}% utilizado</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    me.desocupacaoIminente ? 'bg-amber-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${ocupacaoPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* Checklist de Critérios de Permanência */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            Critérios de Manutenção da Vaga
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
              {!repFalta && repMedia <= 2 ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-xs font-bold text-slate-900">Frequência e Notas</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {repFalta
                    ? 'Há registro de reprovação por falta'
                    : repMedia === 0
                    ? 'Sem reprovações no período'
                    : `${repMedia} reprovação(ões) por média`}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
              {!trancado ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-xs font-bold text-slate-900">Vínculo no Semestre</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {trancado ? 'Trancamento identificado' : 'Matrícula ativa regular'}
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
              {!acumulaTransp ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-xs font-bold text-slate-900">Acúmulo de Auxílios</p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {acumulaTransp ? 'Conflito com Auxílio Transporte' : 'Sem conflito de benefícios'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Formulário de Envio de Comprovante PDF */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Enviar Atestado de Matrícula (SIGAA)
                </h2>
                <p className="text-xs text-slate-500">
                  Atualize sua comprovação semestral anexando o documento oficial em PDF.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleEnviarMeuComprovante} className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  Disciplinas matriculadas neste semestre
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Informe exatamente o total constante no seu atestado de matrícula.
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setComponentesInput((v) => Math.max(1, Number(v) - 1))}
                  className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={componentesInput}
                  onChange={(e) => setComponentesInput(e.target.value)}
                  className="w-16 h-9 bg-white border border-slate-300 rounded-lg text-center text-sm font-black text-slate-900 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={() => setComponentesInput((v) => Math.min(12, Number(v) + 1))}
                  className="w-9 h-9 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!arquivoComprovante ? (
              <label
                htmlFor="academic-pdf-input"
                className={`block border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
                  erroComprovante
                    ? 'border-rose-300 bg-rose-50/40'
                    : 'border-slate-300 hover:border-blue-400 hover:bg-blue-50/30 bg-slate-50/50'
                }`}
              >
                <input
                  id="academic-pdf-input"
                  type="file"
                  accept="application/pdf"
                  onChange={handleArquivoChange}
                  className="sr-only"
                />
                <div className="w-11 h-11 rounded-full bg-white shadow-xs border border-slate-200 flex items-center justify-center mx-auto mb-2.5 text-blue-600">
                  <Upload className="w-5 h-5" />
                </div>
                <span className="text-xs sm:text-sm font-bold text-slate-800 block">
                  Selecionar Atestado de Matrícula em PDF
                </span>
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Emitido pelo portal SIGAA · Tamanho máximo de 5 MB
                </span>
              </label>
            ) : (
              <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {arquivoComprovante.name}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {(arquivoComprovante.size / 1024).toFixed(0)} KB · Pronto para envio
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setArquivoComprovante(null)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                  title="Remover arquivo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            )}

            {erroComprovante && (
              <p className="text-xs font-semibold text-rose-600">{erroComprovante}</p>
            )}

            {comprovanteEnviado && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Comprovante enviado com sucesso para conferência da coordenação!</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!arquivoComprovante}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Confirmar Envio de Comprovante
              </button>
            </div>
          </form>
        </section>
      </div>
    );
  }

  // ============================================================================
  // 2. VISÃO GERENCIAL (PROAE / COAE) — UX/UI Profissional e 100% Responsiva
  // ============================================================================
  const campusResidents = (
    selectedCampus === 'todos'
      ? residents
      : residents.filter((r) => r.campusId === selectedCampus)
  ).filter((r) => r.status !== 'Desligado');

  const evaluatedList = campusResidents.map((r) => ({
    resident: r,
    evalInfo: evaluateResident(r),
  }));

  const totalCount = evaluatedList.length;
  const regularesCount = evaluatedList.filter((x) => !x.evalInfo.hasAnyAlert).length;
  const criticosCount = evaluatedList.filter((x) => x.evalInfo.isCritical).length;
  const atencaoCount = evaluatedList.filter((x) => x.evalInfo.isWarning).length;

  const filteredList = evaluatedList.filter(({ resident, evalInfo }) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      resident.nome.toLowerCase().includes(q) ||
      resident.matricula.includes(q) ||
      resident.curso.toLowerCase().includes(q) ||
      resident.quarto.toLowerCase().includes(q);

    if (!matchesSearch) return false;
    if (filterMode === 'pendencias') return evalInfo.hasAnyAlert;
    if (filterMode === 'criticos') return evalInfo.isCritical;
    if (filterMode === 'regulares') return !evalInfo.hasAnyAlert;
    return true;
  });

  const openEditModal = (resident) => {
    setEditingResident(resident);
    setEditForm({
      componentesMatriculados: resident.componentesMatriculados ?? 5,
      reprovacaoMediaQtd: resident.reprovacaoMediaQtd ?? 0,
      reprovacaoFalta: Boolean(resident.reprovacaoFalta),
      trancamentoRegistrado: Boolean(resident.trancamentoRegistrado),
      acumulaAuxilioTransporte: Boolean(resident.acumulaAuxilioTransporte),
    });
  };

  const handleSaveEvaluation = (e) => {
    e.preventDefault();
    if (!editingResident) return;
    onUpdateAcademicRecord?.(editingResident.id, {
      componentesMatriculados: Number(editForm.componentesMatriculados),
      reprovacaoMediaQtd: Number(editForm.reprovacaoMediaQtd),
      reprovacaoFalta: Boolean(editForm.reprovacaoFalta),
      trancamentoRegistrado: Boolean(editForm.trancamentoRegistrado),
      acumulaAuxilioTransporte: Boolean(editForm.acumulaAuxilioTransporte),
    });
    setEditingResident(null);
  };

  const modalPreviewEval = editingResident
    ? evaluateResident({
        ...editingResident,
        componentesMatriculados: Number(editForm.componentesMatriculados),
        reprovacaoMediaQtd: Number(editForm.reprovacaoMediaQtd),
        reprovacaoFalta: Boolean(editForm.reprovacaoFalta),
        trancamentoRegistrado: Boolean(editForm.trancamentoRegistrado),
        acumulaAuxilioTransporte: Boolean(editForm.acumulaAuxilioTransporte),
      })
    : null;

  const kpiCards = [
    {
      id: 'todos',
      label: 'Total Avaliados',
      value: totalCount,
      detail: 'Moradores ativos no escopo',
      icon: Users,
      iconBg: 'bg-blue-50 text-blue-600',
      activeRing: 'ring-2 ring-blue-500 border-blue-300',
    },
    {
      id: 'regulares',
      label: 'Em Conformidade',
      value: regularesCount,
      detail: totalCount
        ? `${Math.round((regularesCount / totalCount) * 100)}% do total regular`
        : 'Sem registros',
      icon: ShieldCheck,
      iconBg: 'bg-emerald-50 text-emerald-600',
      activeRing: 'ring-2 ring-emerald-500 border-emerald-300',
    },
    {
      id: 'pendencias',
      label: 'Em Atenção',
      value: atencaoCount + criticosCount,
      detail: `${atencaoCount} alertas leves · ${criticosCount} críticos`,
      icon: AlertTriangle,
      iconBg: 'bg-amber-50 text-amber-600',
      activeRing: 'ring-2 ring-amber-500 border-amber-300',
    },
    {
      id: 'criticos',
      label: 'Risco de Desligamento',
      value: criticosCount,
      detail: 'Faltas, reprovações ou trancamento',
      icon: ShieldAlert,
      iconBg: 'bg-rose-50 text-rose-600',
      activeRing: 'ring-2 ring-rose-500 border-rose-300',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header Limpo e Profissional */}
      <header className="rounded-2xl border border-blue-100 bg-white p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-600 mb-1">
            Monitoramento Semestral · 2026.1
          </p>
          <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950">
            Acompanhamento Acadêmico
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Verifique matrícula ativa, aproveitamento semestral, tempo de permanência e benefícios dos residentes.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRulesInfo((v) => !v)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition self-start sm:self-auto shrink-0 cursor-pointer ${
            showRulesInfo
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          <Info className="w-4 h-4 text-blue-600" />
          <span>{showRulesInfo ? 'Ocultar Diretrizes' : 'Diretrizes do Edital'}</span>
        </button>
      </header>

      {/* Painel Expansível Opcional de Diretrizes (mantém a tela limpa por padrão) */}
      {showRulesInfo && (
        <section className="rounded-2xl border border-blue-100 bg-blue-50/50 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
            <strong className="text-slate-900 block mb-1">Carga Horária Mínima</strong>
            <p className="text-slate-600 leading-relaxed">
              Manter matrícula ativa em pelo menos 4 componentes curriculares regulares por semestre.
            </p>
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
            <strong className="text-slate-900 block mb-1">Frequência e Aproveitamento</strong>
            <p className="text-slate-600 leading-relaxed">
              Vedada reprovação por falta em qualquer disciplina ou mais de 2 reprovações por média.
            </p>
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
            <strong className="text-slate-900 block mb-1">Vínculo Contínuo</strong>
            <p className="text-slate-600 leading-relaxed">
              Não é permitido o trancamento de matrícula durante a vigência do benefício de moradia.
            </p>
          </div>
          <div className="bg-white p-3.5 rounded-xl border border-slate-200/80">
            <strong className="text-slate-900 block mb-1">Acúmulo de Benefícios</strong>
            <p className="text-slate-600 leading-relaxed">
              A concessão de moradia estudantil não pode ser acumulada com o Auxílio Transporte.
            </p>
          </div>
        </section>
      )}

      {/* KPI Cards Clicáveis (Filtro Rápido) */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map(({ id, label, value, detail, icon: Icon, iconBg, activeRing }) => {
          const isActive = filterMode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setFilterMode(id)}
              className={`rounded-2xl border bg-white p-4 sm:p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
                isActive ? activeRing : 'border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500">
                  {label}
                </span>
                <span className={`rounded-xl p-2 shrink-0 ${iconBg}`}>
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <strong className="block text-2xl sm:text-3xl font-black text-slate-950 mt-3">
                {value}
              </strong>
              <p className="text-[11px] sm:text-xs text-slate-500 mt-1 truncate">{detail}</p>
            </button>
          );
        })}
      </section>

      {/* Barra de Busca e Abas Segmentadas */}
      <section className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar morador por nome, matrícula, curso ou quarto..."
            className="w-full pl-10 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none transition"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl overflow-x-auto">
          {[
            ['todos', `Todos (${totalCount})`],
            ['pendencias', `Com Alertas (${atencaoCount + criticosCount})`],
            ['criticos', `Críticos (${criticosCount})`],
            ['regulares', `Regulares (${regularesCount})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterMode(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                filterMode === key
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {/* Estado Vazio */}
      {filteredList.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <GraduationCap className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">Nenhum morador encontrado</p>
          <p className="text-xs text-slate-400">
            Ajuste os termos da busca ou altere o filtro selecionado acima.
          </p>
        </div>
      ) : (
        <>
          {/* ================================================================
              LAYOUT MOBILE & TABLET (< lg): Cards Responsivos Touch-Friendly
             ================================================================ */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 lg:hidden">
            {filteredList.map(({ resident, evalInfo }) => {
              const prazoMax = (resident.duracaoRegularSemestres || 8) + 2;
              return (
                <div
                  key={resident.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    {/* Topo do Card */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(resident.nome)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {resident.nome}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            <span className="font-mono">{resident.matricula}</span> · {resident.curso}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${evalInfo.badgeTone}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${evalInfo.dotTone}`} />
                        {evalInfo.badgeLabel}
                      </span>
                    </div>

                    {/* Grid de Métricas do Residente */}
                    <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs">
                      <div>
                        <span className="text-[11px] text-slate-400 block">Alocação</span>
                        <strong className="text-slate-800 font-semibold">
                          {resident.quarto} · {resident.camaId}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 block">Disciplinas</span>
                        <strong
                          className={
                            evalInfo.matriculaBaixa ? 'text-rose-700 font-bold' : 'text-slate-800'
                          }
                        >
                          {resident.componentesMatriculados} matriculadas
                        </strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 block">Rendimento</span>
                        <strong
                          className={
                            evalInfo.falta || evalInfo.excessoMedia
                              ? 'text-rose-700 font-bold'
                              : 'text-slate-800'
                          }
                        >
                          {evalInfo.falta
                            ? 'Reprov. por falta'
                            : resident.reprovacaoMediaQtd > 0
                            ? `${resident.reprovacaoMediaQtd} reprov. média`
                            : 'Sem reprovações'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-400 block">Permanência</span>
                        <strong className="text-slate-800">
                          Sem. {resident.semestreAtual || 1} de {prazoMax}
                        </strong>
                      </div>
                    </div>

                    {/* Alertas específicos se houver */}
                    {(evalInfo.trancado || evalInfo.conflitoAuxilio) && (
                      <div className="flex flex-wrap gap-1.5">
                        {evalInfo.trancado && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                            Trancamento no semestre
                          </span>
                        )}
                        {evalInfo.conflitoAuxilio && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold">
                            Acumula Auxílio Transporte
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Ações Mobile */}
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => openEditModal(resident)}
                      className="flex-1 py-2 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Avaliar
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTermo(resident)}
                      className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Termo
                    </button>
                    {evalInfo.hasAnyAlert && (
                      <button
                        type="button"
                        onClick={() => onOpenDesligamento(resident)}
                        className="py-2 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Desligar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* ================================================================
              LAYOUT DESKTOP (lg+): Tabela Executiva Limpa e Espaçada
             ================================================================ */}
          <div className="hidden lg:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/90 text-slate-500 font-bold border-b border-slate-200 uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Morador</th>
                  <th className="px-4 py-3.5">Alocação</th>
                  <th className="px-4 py-3.5">Carga & Permanência</th>
                  <th className="px-4 py-3.5">Indicadores Semestrais</th>
                  <th className="px-4 py-3.5">Situação</th>
                  <th className="px-5 py-3.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.map(({ resident, evalInfo }) => {
                  const prazoMax = (resident.duracaoRegularSemestres || 8) + 2;
                  return (
                    <tr key={resident.id} className="hover:bg-slate-50/70 transition">
                      {/* Morador */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(resident.nome)}
                          </div>
                          <div>
                            <strong className="text-slate-900 font-bold text-xs block">
                              {resident.nome}
                            </strong>
                            <span className="text-[11px] text-slate-500">
                              <span className="font-mono">{resident.matricula}</span> · {resident.curso}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Alocação */}
                      <td className="px-4 py-3.5">
                        <span className="font-semibold text-slate-800 block">
                          {resident.quarto} · {resident.camaId}
                        </span>
                        <span className="text-[11px] text-slate-400">{resident.campusNome}</span>
                      </td>

                      {/* Carga & Permanência */}
                      <td className="px-4 py-3.5">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`font-bold ${
                                evalInfo.matriculaBaixa ? 'text-rose-700' : 'text-slate-800'
                              }`}
                            >
                              {resident.componentesMatriculados} disciplinas
                            </span>
                            <span className="text-[11px] text-slate-400">(mín. 4)</span>
                          </div>
                          <span className="text-[11px] text-slate-500 block">
                            Permanência: sem. {resident.semestreAtual || 1} de {prazoMax}
                          </span>
                        </div>
                      </td>

                      {/* Indicadores Semestrais */}
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5 max-w-[250px]">
                          {evalInfo.falta ? (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[11px]">
                              Reprov. falta
                            </span>
                          ) : resident.reprovacaoMediaQtd > 0 ? (
                            <span
                              className={`px-2 py-0.5 rounded-md font-semibold text-[11px] border ${
                                evalInfo.excessoMedia
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {resident.reprovacaoMediaQtd} reprov. média
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                              100% aprovação
                            </span>
                          )}

                          {evalInfo.trancado && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-semibold text-[11px]">
                              Trancado
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onToggleAuxilioTransporte?.(resident.id)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border transition cursor-pointer ${
                              evalInfo.conflitoAuxilio
                                ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
                                : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'
                            }`}
                            title="Clique para alternar registro de Auxílio Transporte"
                          >
                            {evalInfo.conflitoAuxilio ? 'Aux. Transporte ativo' : 'Sem Aux. Transporte'}
                          </button>
                        </div>
                      </td>

                      {/* Situação */}
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border ${evalInfo.badgeTone}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${evalInfo.dotTone}`} />
                          {evalInfo.badgeLabel}
                        </span>
                      </td>

                      {/* Ações */}
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(resident)}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/80 rounded-lg font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                            title="Avaliar histórico e indicadores do semestre"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            Avaliar
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenTermo(resident)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition cursor-pointer"
                            title="Visualizar Termo de Compromisso"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {evalInfo.hasAnyAlert && (
                            <button
                              type="button"
                              onClick={() => onOpenDesligamento(resident)}
                              className="px-2.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                              title="Iniciar processo de desligamento"
                            >
                              <UserX className="w-3.5 h-3.5" />
                              Desligar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal Moderno de Avaliação Semestral */}
      {editingResident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 my-auto">
            <div className="bg-ufersa-blue-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center font-bold text-xs shrink-0">
                  {getInitials(editingResident.nome)}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold truncate">Avaliação Acadêmica Semestral</h3>
                  <p className="text-xs text-ufersa-blue-200 truncate">
                    {editingResident.nome} · {editingResident.quarto}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingResident(null)}
                className="p-1.5 rounded-lg text-ufersa-blue-200 hover:text-white hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="p-6 space-y-5">
              {/* Steppers Numéricos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Componentes Matriculados
                  </label>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          componentesMatriculados: Math.max(0, Number(f.componentesMatriculados) - 1),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xl font-black text-slate-900">
                      {editForm.componentesMatriculados}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          componentesMatriculados: Math.min(12, Number(f.componentesMatriculados) + 1),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 text-center mt-1.5">Mínimo exigido: 4</p>
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Reprovações por Média
                  </label>
                  <div className="flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          reprovacaoMediaQtd: Math.max(0, Number(f.reprovacaoMediaQtd) - 1),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xl font-black text-slate-900">
                      {editForm.reprovacaoMediaQtd}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditForm((f) => ({
                          ...f,
                          reprovacaoMediaQtd: Math.min(10, Number(f.reprovacaoMediaQtd) + 1),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 text-center mt-1.5">Limite tolerado: até 2</p>
                </div>
              </div>

              {/* Switches Interativos */}
              <div className="space-y-2.5">
                <ToggleRow
                  checked={editForm.reprovacaoFalta}
                  onChange={(val) => setEditForm((f) => ({ ...f, reprovacaoFalta: val }))}
                  title="Reprovação por falta"
                  description="Indica reprovação por frequência insuficiente em componente do semestre."
                  danger
                />
                <ToggleRow
                  checked={editForm.trancamentoRegistrado}
                  onChange={(val) => setEditForm((f) => ({ ...f, trancamentoRegistrado: val }))}
                  title="Trancamento de semestre"
                  description="Bloqueia automaticamente a renovação da vaga no recadastramento."
                  danger
                />
                <ToggleRow
                  checked={editForm.acumulaAuxilioTransporte}
                  onChange={(val) => setEditForm((f) => ({ ...f, acumulaAuxilioTransporte: val }))}
                  title="Acúmulo com Auxílio Transporte"
                  description="Registra recebimento simultâneo de benefício incompatível."
                />
              </div>

              {/* Preview em Tempo Real do Resultado */}
              {modalPreviewEval && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">Parecer resultante:</span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold border ${modalPreviewEval.badgeTone}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${modalPreviewEval.dotTone}`} />
                    {modalPreviewEval.badgeLabel}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingResident(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  Salvar Avaliação
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
