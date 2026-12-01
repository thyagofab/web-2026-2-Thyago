import { useState } from 'react';
import { X, Wrench, Send, Clock } from 'lucide-react';

let demandSeq = 500;
function nextDemandCode() {
  demandSeq += 1;
  return `DEM-2026-${demandSeq}`;
}

export default function NewDemandModal({
  isOpen,
  onClose,
  currentUser,
  residents = [],
  selectedCampus = 'todos',
  currentRole,
  onSaveDemand,
}) {
  const isStudent = currentRole === 'morador';
  const scopedResidents = residents.filter(
    (r) =>
      r.status !== 'Desligado' &&
      (selectedCampus === 'todos' || r.campusId === selectedCampus)
  );

  const [targetResidentId, setTargetResidentId] = useState('');
  const [tipo, setTipo] = useState('Manutenção Predial');
  const [prioridade, setPrioridade] = useState('Média');
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [errors, setErrors] = useState({});

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    const newErrors = {};
    if (!titulo.trim()) {
      newErrors.titulo = 'Informe um título resumido do problema.';
    } else if (titulo.trim().length < 5) {
      newErrors.titulo = 'O título deve ter pelo menos 5 caracteres.';
    } else if (titulo.trim().length > 120) {
      newErrors.titulo = 'O título deve ter no máximo 120 caracteres.';
    }
    if (!descricao.trim()) {
      newErrors.descricao = 'Descreva o problema com mais detalhes.';
    } else if (descricao.trim().length < 15) {
      newErrors.descricao =
        'Descreva com mais detalhes (mínimo 15 caracteres) para agilizar o atendimento.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setErrors({});

    const targetMorador = isStudent
      ? currentUser
      : scopedResidents.find((r) => r.id === targetResidentId) || scopedResidents[0] || currentUser;

    const novaDemanda = {
      id: nextDemandCode(),
      moradorId: targetMorador?.id || 'morador-1',
      moradorEmail: targetMorador?.email || '',
      moradorNome: targetMorador?.nome || 'Morador UFERSA',
      matricula: targetMorador?.matricula || '',
      campusId: targetMorador?.campusId || (selectedCampus !== 'todos' ? selectedCampus : 'mossoro'),
      campusNome: targetMorador?.campusNome || 'Campus Mossoró',
      quarto: targetMorador?.quarto
        ? `${targetMorador.quarto} (${targetMorador.ala || 'Residência'})`
        : 'Área Comum / Residência',
      tipo,
      titulo: titulo.trim(),
      descricao: descricao.trim(),
      prioridade,
      status: 'Pendente',
      dataAbertura: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
      dataAtualizacao: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
      origem: isStudent ? 'Solicitação do Morador' : 'Vistoria In Loco (Gestor COAE/PROAE)',
      respostas: [],
    };

    try {
      await onSaveDemand(novaDemanda);
    } catch (error) {
      setErrors({ submit: error.message || 'Não foi possível registrar a demanda.' });
      return;
    }

    setTitulo('');
    setDescricao('');
    setErrors({});
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 flex items-center justify-center p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200">
        <div className="bg-ufersa-green-800 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-ufersa-green-700 flex items-center justify-center text-amber-300">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">
                {isStudent ? 'Nova Solicitação de Atendimento' : 'Registrar Demanda de Vistoria In Loco'}
              </h3>
              <p className="text-xs text-ufersa-green-200">
                Canal de Atendimento às Residências da UFERSA
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-ufersa-green-200 hover:text-white hover:bg-ufersa-green-700 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-sm">
          {errors.submit && (
            <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">
              {errors.submit}
            </p>
          )}
          {!isStudent && scopedResidents.length > 0 && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Morador / Quarto Vinculado à Vistoria:
              </label>
              <select
                value={targetResidentId || scopedResidents[0]?.id || ''}
                onChange={(e) => setTargetResidentId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-ufersa-green-500 focus:outline-none text-xs font-medium"
              >
                {scopedResidents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome} — {r.quarto} ({r.campusNome})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Categoria:</label>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-ufersa-green-500 focus:outline-none"
              >
                <option>Manutenção Predial</option>
                <option>Elétrica / Iluminação</option>
                <option>Hidráulica / Encanamento</option>
                <option>Convivência / Normas</option>
                <option>Infraestrutura / Internet</option>
                <option>Apoio Social / Psicológico</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Prioridade:</label>
              <select
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-ufersa-green-500 focus:outline-none"
              >
                <option>Baixa</option>
                <option>Média</option>
                <option>Alta</option>
                <option>Urgente (Risco Estrutural)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Título Resumido:</label>
            <input
              type="text"
              required
              maxLength={120}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex: Chuveiro elétrico parou de aquecer no Bloco B"
              className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:outline-none font-medium ${
                errors.titulo ? 'border-rose-400 focus:ring-rose-400' : 'border-slate-300 focus:ring-ufersa-green-500'
              }`}
            />
            {errors.titulo && (
              <p className="mt-1 text-xs font-semibold text-rose-600">{errors.titulo}</p>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">Descrição Detalhada:</label>
            <textarea
              rows={4}
              required
              maxLength={2000}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Descreva detalhadamente o ocorrido, localização exata e quando começou..."
              className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:outline-none ${
                errors.descricao ? 'border-rose-400 focus:ring-rose-400' : 'border-slate-300 focus:ring-ufersa-green-500'
              }`}
            />
            <div className="flex items-center justify-between mt-1">
              {errors.descricao ? (
                <p className="text-xs font-semibold text-rose-600">{errors.descricao}</p>
              ) : (
                <span />
              )}
              <span className="text-xs text-slate-400">{descricao.trim().length} caracteres</span>
            </div>
          </div>

          <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 flex items-start gap-2 text-sky-900">
            <Clock className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              <strong>Canal Direto COAE/PROAE:</strong> A demanda ficará visível apenas para você e para a equipe gestora do seu campus.
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-ufersa-green-700 hover:bg-ufersa-green-800 text-white font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
              Registrar Demanda
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
