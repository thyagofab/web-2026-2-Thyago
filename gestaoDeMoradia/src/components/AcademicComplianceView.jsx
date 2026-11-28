import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Eye,
  UserX,
  Upload,
  Send,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';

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

  // Estados da visão do Gestor
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCompliance, setFilterCompliance] = useState('todos');
  const [editingResident, setEditingResident] = useState(null);
  const [editForm, setEditForm] = useState({
    componentesMatriculados: 5,
    reprovacaoMediaQtd: 0,
    reprovacaoFalta: false,
    trancamentoRegistrado: false,
    acumulaAuxilioTransporte: false,
  });

  // Estados da comprovação individual do Morador
  const [componentesInput, setComponentesInput] = useState(
    currentStudentUser?.componentesMatriculados || 5
  );
  const [arquivoComprovante, setArquivoComprovante] = useState(null);
  const [erroComprovante, setErroComprovante] = useState('');
  const [comprovanteEnviado, setComprovanteEnviado] = useState(false);

  // ============================================================================
  // VISÃO CONFIDENCIAL E EXCLUSIVA DO MORADOR (Apenas os próprios dados - RNF01)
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
    const regular =
      comp >= 4 && !repFalta && repMedia <= 2 && !trancado && !acumulaTransp;

    const handleArquivoChange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.type !== 'application/pdf') {
        setErroComprovante('Só é permitido anexar arquivos em formato PDF.');
        setArquivoComprovante(null);
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setErroComprovante('O arquivo excede o tamanho máximo de 5 MB.');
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
        setErroComprovante('Informe a quantidade real de componentes matriculados (1 a 12).');
        return;
      }
      if (!arquivoComprovante) {
        setErroComprovante('Anexe o PDF do atestado de matrícula emitido pelo SIGAA.');
        return;
      }
      setErroComprovante('');
      onSubmeterComprovante?.(me.id, numDisc, arquivoComprovante.name);
      setArquivoComprovante(null);
      setComprovanteEnviado(true);
      setTimeout(() => setComprovanteEnviado(false), 4500);
    };

    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Header Privado do Morador */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-black text-slate-900 tracking-tight">
                Minha Situação Acadêmica
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                Dados Confidenciais do Discente
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Acompanhamento individual das exigências acadêmicas do edital para manutenção da sua vaga ({me.quarto} • {me.camaId}).
            </p>
          </div>

          <span
            className={`px-3 py-1.5 rounded-full font-bold text-xs border self-start sm:self-auto ${
              regular
                ? 'bg-ufersa-green-100 text-ufersa-green-800 border-ufersa-green-300'
                : 'bg-rose-100 text-rose-800 border-rose-300'
            }`}
          >
            {regular ? 'Regularidade Confirmada' : 'Atenção: Pendência Normativa'}
          </span>
        </div>

        {/* Cards Individuais das Regras RN01 a RN05 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 font-semibold block">Matrícula Semestral (RN01)</span>
            <strong
              className={`text-lg font-black mt-1 block ${
                comp >= 4 ? 'text-ufersa-green-700' : 'text-rose-700'
              }`}
            >
              {comp} disciplinas
            </strong>
            <span className="text-[11px] text-slate-400">
              {comp >= 4 ? 'Atende ao mínimo de 4 disc.' : 'Abaixo do mínimo de 4 disc.'}
            </span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 font-semibold block">Rendimento & Faltas (RN02)</span>
            <strong
              className={`text-lg font-black mt-1 block ${
                !repFalta && repMedia <= 2 ? 'text-ufersa-green-700' : 'text-rose-700'
              }`}
            >
              {repFalta
                ? 'Reprovação por Falta'
                : repMedia === 0
                ? '0 reprovações'
                : `${repMedia} por média`}
            </strong>
            <span className="text-[11px] text-slate-400">Limite: 0 por falta e até 2 por média</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 font-semibold block">Vínculo & Benefícios (RN03/05)</span>
            <strong
              className={`text-lg font-black mt-1 block ${
                !trancado && !acumulaTransp ? 'text-ufersa-green-700' : 'text-rose-700'
              }`}
            >
              {trancado
                ? 'Matrícula Trancada'
                : acumulaTransp
                ? 'Conflito Aux. Transp.'
                : 'Vínculo Regular'}
            </strong>
            <span className="text-[11px] text-slate-400">Sem trancamento ou acúmulo vedado</span>
          </div>

          <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-slate-500 font-semibold block">Prazo de Ocupação (RN04)</span>
            <strong
              className={`text-lg font-black mt-1 block ${
                me.desocupacaoIminente ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              Semestre {semAtual} de {prazoMax}
            </strong>
            <span className="text-[11px] text-slate-400">Duração regular + 2 períodos</span>
          </div>
        </div>

        {/* Envio de Comprovante Semestral pelo próprio Morador (RF04) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4 mb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Envio de Comprovante Semestral de Matrícula (SIGAA)
              </h2>
              <p className="text-xs text-slate-500">
                Anexe seu atestado de matrícula ou histórico atualizado para conferência da COAE/PROAE.
              </p>
            </div>
          </div>

          <form onSubmit={handleEnviarMeuComprovante} className="space-y-4 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <span className="font-bold text-slate-800 block">
                  Quantidade de Componentes Matriculados no Semestre 2026.1:
                </span>
                <span className="text-slate-500">
                  Informe o número exato constante no seu comprovante do SIGAA (mínimo regulamentar: 4).
                </span>
              </div>
              <input
                type="number"
                min="1"
                max="12"
                value={componentesInput}
                required
                onChange={(e) => setComponentesInput(e.target.value)}
                className="w-20 px-3 py-2 bg-white border border-slate-300 rounded-lg text-center text-sm font-bold focus:outline-none"
              />
            </div>

            <label
              htmlFor="academic-pdf-input"
              className={`block border-2 border-dashed rounded-xl p-5 text-center cursor-pointer transition ${
                erroComprovante
                  ? 'border-rose-400 bg-rose-50/60'
                  : arquivoComprovante
                  ? 'border-ufersa-green-400 bg-ufersa-green-50/50'
                  : 'border-slate-300 hover:border-ufersa-green-500 bg-slate-50/50'
              }`}
            >
              <input
                id="academic-pdf-input"
                type="file"
                accept="application/pdf"
                onChange={handleArquivoChange}
                className="sr-only"
              />
              <Upload
                className={`w-6 h-6 mx-auto mb-1.5 ${
                  arquivoComprovante ? 'text-ufersa-green-600' : 'text-slate-400'
                }`}
              />
              <span className="text-xs font-semibold text-slate-700 block">
                {arquivoComprovante
                  ? `Arquivo selecionado: ${arquivoComprovante.name}`
                  : 'Clique para anexar o PDF do Atestado de Matrícula / Histórico (SIGAA)'}
              </span>
              <span className="text-[11px] text-slate-400">Formato PDF • Máximo 5 MB</span>
            </label>

            {erroComprovante && (
              <p className="text-xs font-semibold text-rose-600">{erroComprovante}</p>
            )}

            {comprovanteEnviado && (
              <div className="p-3 bg-ufersa-green-100 text-ufersa-green-900 rounded-xl text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-ufersa-green-600 shrink-0" />
                <span>
                  Comprovante registrado com sucesso e encaminhado para validação da equipe gestora!
                </span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!arquivoComprovante}
                className={`px-5 py-2.5 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs ${
                  arquivoComprovante
                    ? 'bg-slate-900 hover:bg-slate-800 cursor-pointer'
                    : 'bg-slate-300 cursor-not-allowed'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                Enviar Comprovante para Análise
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VISÃO GERENCIAL EXCLUSIVA DOS GESTORES (PROAE / COAE)
  // ============================================================================
  const campusResidents = (
    selectedCampus === 'todos'
      ? residents
      : residents.filter((r) => r.campusId === selectedCampus)
  ).filter((r) => r.status !== 'Desligado');

  const filteredResidents = campusResidents.filter((resident) => {
    const matchesSearch =
      resident.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
      resident.matricula.includes(searchTerm) ||
      resident.curso.toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;

    if (filterCompliance === 'alertas') {
      return (
        resident.reprovacaoFalta ||
        resident.reprovacaoMediaQtd > 2 ||
        resident.componentesMatriculados < 4 ||
        resident.trancamentoRegistrado ||
        resident.acumulaAuxilioTransporte ||
        resident.desocupacaoIminente
      );
    }
    if (filterCompliance === 'regulares') {
      return (
        !resident.reprovacaoFalta &&
        resident.reprovacaoMediaQtd <= 2 &&
        resident.componentesMatriculados >= 4 &&
        !resident.trancamentoRegistrado &&
        !resident.acumulaAuxilioTransporte &&
        !resident.desocupacaoIminente
      );
    }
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Acompanhamento Acadêmico e Conformidade de Edital
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
              Auditoria COAE / PROAE
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Validação das normas: matrícula mínima de 4 disciplinas (RN01), frequência/rendimento (RN02), vedação a trancamento (RN03) e auxílios (RN05).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs bg-slate-100 text-slate-700 px-3 py-1.5 rounded-xl font-medium">
            Semestre Vigente: <strong>2026.1</strong>
          </span>
        </div>
      </div>

      {/* Cards de Critérios Normativos */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
        <div className="bg-ufersa-green-50/70 border border-ufersa-green-200 rounded-xl p-3.5">
          <span className="font-bold text-ufersa-green-950 block mb-1">Matrícula Mínima (RN01)</span>
          <p className="text-xs text-ufersa-green-800 leading-tight">
            Exigência de manter matrícula ativa em pelo menos <strong>4 componentes curriculares</strong> no semestre.
          </p>
        </div>

        <div className="bg-rose-50/70 border border-rose-200 rounded-xl p-3.5">
          <span className="font-bold text-rose-950 block mb-1">Rendimento & Frequência (RN02)</span>
          <p className="text-xs text-rose-800 leading-tight">
            Sinalização para desligamento por <strong>reprovação por falta</strong> ou mais de 2 reprovações por média.
          </p>
        </div>

        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5">
          <span className="font-bold text-amber-950 block mb-1">Proibição de Trancamento (RN03)</span>
          <p className="text-xs text-amber-800 leading-tight">
            O registro de <strong>trancamento no semestre</strong> bloqueia automaticamente o recadastramento.
          </p>
        </div>

        <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5">
          <span className="font-bold text-sky-950 block mb-1">Incompatibilidade (RN05)</span>
          <p className="text-xs text-sky-800 leading-tight">
            Vedado acumular moradia estudantil com <strong>Auxílio Transporte</strong> (registro manual pela gestão).
          </p>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, matrícula ou curso..."
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs focus:ring-2 focus:ring-ufersa-green-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <span className="font-semibold text-slate-700">Situação:</span>
            <select
              value={filterCompliance}
              onChange={(e) => setFilterCompliance(e.target.value)}
              className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 focus:outline-none"
            >
              <option value="todos">Todos os Residentes ({campusResidents.length})</option>
              <option value="alertas">Apenas com Alertas / Inconsistências</option>
              <option value="regulares">Apenas 100% Regulares</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabela Gerencial de Monitoramento */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-xs tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Discente / Matrícula</th>
                <th className="px-3 py-3.5">Vaga / Campus</th>
                <th className="px-3 py-3.5 text-center">Matrícula Ativa</th>
                <th className="px-3 py-3.5 text-center">Reprovações</th>
                <th className="px-3 py-3.5 text-center">Trancamento</th>
                <th className="px-3 py-3.5 text-center">Aux. Transporte</th>
                <th className="px-3 py-3.5">Diagnóstico Geral</th>
                <th className="px-4 py-3.5 text-right">Ações da Gestão</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredResidents.map((resident) => {
                const hasMatriculaInsuficiente = resident.componentesMatriculados < 4;
                const hasReprovacaoFalta = resident.reprovacaoFalta;
                const hasReprovacaoMedia = resident.reprovacaoMediaQtd > 2;
                const hasTrancamento = resident.trancamentoRegistrado;
                const hasConflitoTransporte = resident.acumulaAuxilioTransporte;
                const hasAnyAlert =
                  hasMatriculaInsuficiente ||
                  hasReprovacaoFalta ||
                  hasReprovacaoMedia ||
                  hasTrancamento ||
                  hasConflitoTransporte ||
                  resident.desocupacaoIminente;

                return (
                  <tr
                    key={resident.id}
                    className={`hover:bg-slate-50/80 transition ${
                      hasAnyAlert ? 'bg-rose-50/20' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <strong className="text-slate-900 font-bold block">{resident.nome}</strong>
                      <span className="text-xs text-slate-500 font-mono">
                        {resident.matricula} • {resident.curso}
                      </span>
                    </td>

                    <td className="px-3 py-3">
                      <span className="font-semibold text-slate-800 block">
                        {resident.quarto} • {resident.camaId}
                      </span>
                      <span className="text-xs text-slate-500">{resident.campusNome}</span>
                    </td>

                    <td className="px-3 py-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded font-bold ${
                          hasMatriculaInsuficiente
                            ? 'bg-rose-100 text-rose-800 border border-rose-300'
                            : 'bg-ufersa-green-100 text-ufersa-green-800'
                        }`}
                      >
                        {hasMatriculaInsuficiente ? (
                          <XCircle className="w-3 h-3 text-rose-600" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-ufersa-green-600" />
                        )}
                        {resident.componentesMatriculados} disc.
                      </span>
                    </td>

                    <td className="px-3 py-3 text-center">
                      {hasReprovacaoFalta ? (
                        <span className="px-2 py-0.5 bg-rose-600 text-white rounded text-xs font-bold">
                          Reprov. Falta
                        </span>
                      ) : resident.reprovacaoMediaQtd > 2 ? (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 rounded text-xs font-bold">
                          {resident.reprovacaoMediaQtd} por média
                        </span>
                      ) : resident.reprovacaoMediaQtd > 0 ? (
                        <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded text-xs font-semibold">
                          {resident.reprovacaoMediaQtd} por média
                        </span>
                      ) : (
                        <span className="text-ufersa-green-700 font-semibold text-xs">Nenhuma</span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-center">
                      {hasTrancamento ? (
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 border border-rose-300 rounded font-bold">
                          Trancado
                        </span>
                      ) : (
                        <span className="text-ufersa-green-700 font-semibold">Regular</span>
                      )}
                    </td>

                    <td className="px-3 py-3 text-center">
                      <button
                        onClick={() => onToggleAuxilioTransporte?.(resident.id)}
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-xs font-bold transition cursor-pointer ${
                          hasConflitoTransporte
                            ? 'bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200'
                        }`}
                        title="Alternar registro manual de Auxílio Transporte (RN05)"
                      >
                        {hasConflitoTransporte ? (
                          <>
                            <AlertTriangle className="w-3 h-3 text-rose-600" />
                            Acúmulo Ativo
                          </>
                        ) : (
                          'Não Acumula'
                        )}
                      </button>
                    </td>

                    <td className="px-3 py-3">
                      {hasReprovacaoFalta || hasReprovacaoMedia || hasTrancamento ? (
                        <span className="inline-block px-2.5 py-1 rounded-full font-bold bg-rose-100 text-rose-800 border border-rose-200">
                          Sinalizado p/ Desligamento
                        </span>
                      ) : hasMatriculaInsuficiente ? (
                        <span className="inline-block px-2.5 py-1 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-200">
                          Matrícula Insuficiente
                        </span>
                      ) : hasConflitoTransporte ? (
                        <span className="inline-block px-2.5 py-1 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-200">
                          Conflito de Benefício
                        </span>
                      ) : resident.desocupacaoIminente ? (
                        <span className="inline-block px-2.5 py-1 rounded-full font-bold bg-amber-100 text-amber-900 border border-amber-200">
                          Prazo Limite (RN04)
                        </span>
                      ) : (
                        <span className="inline-block px-2.5 py-1 rounded-full font-bold bg-ufersa-green-100 text-ufersa-green-800 border border-ufersa-green-200">
                          Regular (Conforme)
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(resident)}
                          className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg transition cursor-pointer"
                          title="Registrar Avaliação Semestral (Disciplinas, Faltas, Trancamento)"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => onOpenTermo(resident)}
                          className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition cursor-pointer"
                          title="Ver Termo de Compromisso"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>

                        {hasAnyAlert && (
                          <button
                            onClick={() => onOpenDesligamento(resident)}
                            className="px-2.5 py-1 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-2xs cursor-pointer"
                            title="Instaurar processo de desligamento"
                          >
                            <UserX className="w-3 h-3" />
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
      </div>

      {/* Modal de Registro de Avaliação Acadêmica pelo Gestor (RF04) */}
      {editingResident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            <div className="bg-ufersa-blue-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">Registrar Avaliação Acadêmica (RF04)</h3>
                <p className="text-xs text-ufersa-blue-200">{editingResident.nome}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingResident(null)}
                className="p-1 rounded-lg text-ufersa-blue-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEvaluation} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Componentes Matriculados:
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={editForm.componentesMatriculados}
                    onChange={(e) =>
                      setEditForm({ ...editForm, componentesMatriculados: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Reprovações por Média:
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={editForm.reprovacaoMediaQtd}
                    onChange={(e) =>
                      setEditForm({ ...editForm, reprovacaoMediaQtd: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
              </div>

              <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.reprovacaoFalta}
                    onChange={(e) =>
                      setEditForm({ ...editForm, reprovacaoFalta: e.target.checked })
                    }
                  />
                  <span className="font-semibold text-slate-800">
                    Possui reprovação por falta no semestre (RN02)
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.trancamentoRegistrado}
                    onChange={(e) =>
                      setEditForm({ ...editForm, trancamentoRegistrado: e.target.checked })
                    }
                  />
                  <span className="font-semibold text-slate-800">
                    Trancamento de matrícula registrado — bloqueia recadastramento (RN03)
                  </span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.acumulaAuxilioTransporte}
                    onChange={(e) =>
                      setEditForm({ ...editForm, acumulaAuxilioTransporte: e.target.checked })
                    }
                  />
                  <span className="font-semibold text-slate-800">
                    Acumula Auxílio Transporte indevidamente (RN05)
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingResident(null)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-600 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-ufersa-green-700 hover:bg-ufersa-green-800 text-white font-bold rounded-xl cursor-pointer"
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
