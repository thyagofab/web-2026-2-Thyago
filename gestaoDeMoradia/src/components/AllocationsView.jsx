import { useState } from 'react';
import {
  UserCheck,
  Bed,
  FileText,
  UserPlus,
  CheckCircle,
  Clock,
  Search,
  UserX,
  AlertTriangle,
} from 'lucide-react';
import { CAMPUS_NAMES } from '../data/mockData';

function isAlaCompativel(alaQuarto = '', alaSuplente = '') {
  const q = alaQuarto.toLowerCase();
  const s = alaSuplente.toLowerCase();
  if (!s || q.includes('mista')) return true;
  if (s.includes('fem')) return q.includes('fem');
  if (s.includes('masc')) return q.includes('masc');
  return true;
}

export default function AllocationsView({
  residents,
  suplentes,
  rooms,
  selectedCampus,
  onOpenAllocate,
  onOpenTermo,
  onConfirmarPosse,
  onOpenDesligamento,
}) {
  const [searchTerm, setSearchTerm] = useState('');

  const campusResidents =
    selectedCampus === 'todos'
      ? residents
      : residents.filter((r) => r.campusId === selectedCampus);

  const campusSuplentes =
    selectedCampus === 'todos'
      ? suplentes
      : suplentes.filter((s) => s.campusId === selectedCampus);

  const aguardandoPosse = campusResidents.filter((r) => r.status === 'Aguardando Posse');
  const ativos = campusResidents.filter((r) => r.status === 'Ativo');

  const campusRooms =
    selectedCampus === 'todos'
      ? rooms
      : rooms.filter((r) => r.campusId === selectedCampus);

  const camasLivres = [];
  campusRooms.forEach((r) => {
    r.camas.forEach((c) => {
      if (c.status === 'Livre') {
        camasLivres.push({ cama: c, room: r });
      }
    });
  });

  const findCompatibleFreeBed = (sup) =>
    camasLivres.find(
      (item) =>
        item.room.campusId === sup.campusId &&
        isAlaCompativel(item.room.ala, sup.alaRecomendada)
    );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Alocações, Termos de Compromisso & Posse
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-ufersa-green-100 text-ufersa-green-800 border border-ufersa-green-200">
              Fluxo Oficial PROAE
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Controle do ciclo de convocação do discente, assinatura eletrônica do termo e confirmação da posse física.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 bg-ufersa-green-50 text-ufersa-green-800 border border-ufersa-green-200 rounded-xl text-xs font-bold">
            {camasLivres.length} Vagas Ociosas Prontas
          </span>
        </div>
      </div>

      {/* Seção 1: Suplentes Classificados & Vagas Livres */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-ufersa-green-700" />
                Fila de Espera / Suplentes ({campusSuplentes.length})
              </h2>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                Edital 001/2026
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Discentes suplentes passam a integrar o sistema como Moradores no momento em que a gestão efetiva sua alocação em uma vaga compatível.
            </p>

            <div className="space-y-3">
              {campusSuplentes.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-4 text-center">
                  Nenhum suplente aguardando convocação neste campus.
                </p>
              ) : (
                campusSuplentes.map((sup) => {
                  const matchingBed = findCompatibleFreeBed(sup);
                  return (
                    <div
                      key={sup.id || sup.matricula}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <strong className="text-slate-900 font-bold block">{sup.nome}</strong>
                        <span className="text-xs text-slate-500">
                          {sup.curso} • {sup.campusNome} {sup.alaRecomendada ? `• Ala ${sup.alaRecomendada}` : ''}
                        </span>
                        <span className="text-xs font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded block w-max mt-1">
                          {sup.classificacaoEdital}
                        </span>
                      </div>

                      <div className="shrink-0">
                        {matchingBed ? (
                          <button
                            onClick={() => onOpenAllocate(matchingBed.cama, matchingBed.room, sup.id)}
                            className="w-full sm:w-auto justify-center px-3 py-1.5 bg-ufersa-green-700 hover:bg-ufersa-green-800 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-2xs cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Alocar em Vaga Livre
                          </button>
                        ) : (
                          <span className="text-slate-400 text-xs italic">Sem vaga compatível</span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Vagas Ociosas */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Bed className="w-4 h-4 text-ufersa-green-700" />
                Vagas Ociosas Disponíveis ({camasLivres.length})
              </h2>
              <span className="text-xs font-bold px-2 py-0.5 rounded bg-ufersa-green-100 text-ufersa-green-800">
                Prontas para Convocação
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-4">
              Leitos desocupados ou liberados por desligamento formal, prontos para alocação de suplentes do campus.
            </p>

            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {camasLivres.map((item) => (
                <div
                  key={item.cama.id}
                  className="p-3.5 rounded-xl border border-ufersa-green-200 bg-ufersa-green-50/40 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-ufersa-green-700 text-white flex items-center justify-center font-bold">
                      <Bed className="w-4 h-4" />
                    </div>
                    <div>
                      <strong className="text-slate-900 block">
                        {item.room.numero} • {item.cama.numero}
                      </strong>
                      <span className="text-xs text-slate-600">
                        {item.room.ala} • {CAMPUS_NAMES[item.room.campusId] || item.room.campusId}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => onOpenAllocate(item.cama, item.room)}
                    className="px-3 py-1.5 bg-ufersa-green-800 hover:bg-ufersa-green-900 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-2xs cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Alocar Convocado
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Seção 2: Moradores Aguardando Assinatura de Termo / Posse Física */}
      {aguardandoPosse.length > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-sky-700 shrink-0" />
              <h2 className="text-sm font-bold text-sky-950">
                Discentes Aguardando Posse Física ({aguardandoPosse.length})
              </h2>
            </div>
            <span className="text-xs bg-sky-200/70 text-sky-900 px-2.5 py-0.5 rounded-full font-bold">
              Entrega de Chaves
            </span>
          </div>
          <p className="text-xs text-sky-900/80 mb-3 leading-relaxed">
            A equipe gestora registra a posse física e altera o status para <strong>&quot;Ativo&quot;</strong> assim que o discente assinar eletronicamente o Termo de Compromisso e receber as chaves.
          </p>

          <div className="space-y-2">
            {aguardandoPosse.map((aluno) => (
              <div
                key={aluno.id}
                className="bg-white p-3.5 rounded-xl border border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <strong className="text-slate-900 font-bold block">{aluno.nome}</strong>
                  <span className="text-xs text-slate-500 font-mono">
                    Matrícula: {aluno.matricula} • {aluno.curso}
                  </span>
                  <span className="text-sky-800 font-semibold block text-xs mt-0.5">
                    Vaga: {aluno.quarto} • {aluno.camaId} ({aluno.campusNome})
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => onOpenTermo(aluno)}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-ufersa-green-700" />
                    Ver Termo
                  </button>

                  {aluno.termoAssinado ? (
                    <button
                      onClick={() => onConfirmarPosse(aluno.id)}
                      className="px-3 py-1.5 bg-ufersa-green-700 hover:bg-ufersa-green-800 text-white rounded-lg font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      Registrar Posse Física & Ativar
                    </button>
                  ) : (
                    <span className="px-3 py-1.5 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                      Aguardando Assinatura do Discente
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Seção 3: Residentes Ativos */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="font-bold text-slate-800">
            Moradores Ativos com Posse Registrada ({ativos.length})
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filtrar por nome ou curso..."
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:outline-none"
            />
          </div>
        </div>

        {/* Cards Mobile (< md) */}
        <div className="divide-y divide-slate-100 md:hidden">
          {ativos
            .filter(
              (a) =>
                a.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
                a.curso.toLowerCase().includes(searchTerm.toLowerCase())
            )
            .map((morador) => (
              <div key={morador.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <strong className="text-slate-900 font-bold block">{morador.nome}</strong>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {morador.matricula} • {morador.curso}
                    </span>
                  </div>
                  {morador.termoAssinado ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-ufersa-green-700 bg-ufersa-green-50 px-2 py-0.5 rounded border border-ufersa-green-200 shrink-0">
                      <CheckCircle className="w-3 h-3 text-ufersa-green-600" />
                      Assinado
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 shrink-0">
                      Pendente
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-400 block">Vaga</span>
                    <strong className="text-slate-800">{morador.quarto} • {morador.camaId}</strong>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-400 block">Permanência</span>
                    <strong className="text-slate-800">{morador.tempoPermanenciaSemestres} semestres</strong>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => onOpenTermo(morador)}
                    className="flex-1 py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-ufersa-green-700" />
                    Ver Termo
                  </button>
                  <button
                    onClick={() => onOpenDesligamento(morador)}
                    className="flex-1 py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" />
                    Desligar
                  </button>
                </div>
              </div>
            ))}
        </div>

        {/* Tabela Desktop (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase text-xs tracking-wider">
              <tr>
                <th className="px-4 py-3.5">Morador / Matrícula</th>
                <th className="px-3 py-3.5">Campus / Vaga</th>
                <th className="px-3 py-3.5 text-center">Data Posse</th>
                <th className="px-3 py-3.5 text-center">Permanência</th>
                <th className="px-3 py-3.5 text-center">Termo Digital</th>
                <th className="px-4 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {ativos
                .filter(
                  (a) =>
                    a.nome.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    a.curso.toLowerCase().includes(searchTerm.toLowerCase())
                )
                .map((morador) => (
                  <tr key={morador.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3">
                      <strong className="text-slate-900 block">{morador.nome}</strong>
                      <span className="text-xs text-slate-500 font-mono">
                        {morador.matricula} • {morador.curso}
                      </span>
                    </td>

                    <td className="px-3 py-3">
                      <span className="font-semibold text-slate-800">
                        {morador.quarto} • {morador.camaId}
                      </span>
                      <span className="text-slate-500 text-xs block">{morador.campusNome}</span>
                    </td>

                    <td className="px-3 py-3 text-center text-slate-600 font-medium">
                      {morador.dataPosse || '15/03/2022'}
                    </td>

                    <td className="px-3 py-3 text-center font-bold text-slate-800">
                      {morador.tempoPermanenciaSemestres} semestres
                    </td>

                    <td className="px-3 py-3 text-center">
                      {morador.termoAssinado ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-ufersa-green-700 bg-ufersa-green-50 px-2 py-0.5 rounded border border-ufersa-green-200">
                          <CheckCircle className="w-3 h-3 text-ufersa-green-600" />
                          Assinado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                          Pendente
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => onOpenTermo(morador)}
                          className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3 h-3 text-ufersa-green-700" />
                          Termo
                        </button>
                        <button
                          onClick={() => onOpenDesligamento(morador)}
                          className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <UserX className="w-3 h-3" />
                          Desligar Morador
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
