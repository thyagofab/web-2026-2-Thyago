import { useState, useEffect, useRef } from 'react';
import {
  X,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  User,
  School,
  IdCard,
  BookOpen,
  MapPin,
} from 'lucide-react';
import { updateProfile, getProfileImage } from '../services/profileService';
import { useAuth } from '../context/useAuth';

const ROLE_LABELS = {
  morador: 'Morador (Discente Residente)',
  gestor_coae: 'Gestor Local (COAE)',
  gestor_proae: 'Gestor Central (PROAE)',
};

export default function ProfileModal({ isOpen, onClose }) {
  const { currentUser, authTokens, setCurrentUser } = useAuth();
  const token = authTokens?.idToken || authTokens?.accessToken || '';

  const [formData, setFormData] = useState({
    nome: currentUser?.nome || '',
    email: currentUser?.email || '',
    campus: currentUser?.campus && currentUser.campus !== 'todos' ? currentUser.campus : 'mossoro',
    matricula: currentUser?.matricula || '',
    curso: currentUser?.curso || '',
    role: currentUser?.role || 'morador',
    bio: currentUser?.bio || '',
  });

  const [currentImageUrl, setCurrentImageUrl] = useState(currentUser?.foto || null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: '', text: '' });

  const fileInputRef = useRef(null);

  const handleClose = () => {
    setStatusMessage({ type: '', text: '' });
    setSelectedFile(null);
    setPreviewUrl(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen || !token) return;
    let cancelled = false;

    getProfileImage({ token })
      .then((data) => {
        if (cancelled) return;
        if (data?.user) {
          setFormData((prev) => ({
            ...prev,
            nome: data.user.nome || currentUser?.nome || prev.nome,
            email: data.user.email || currentUser?.email || prev.email,
            campus:
              data.user.campus && data.user.campus !== 'todos'
                ? data.user.campus
                : prev.campus,
            matricula: data.user.matricula || prev.matricula,
            curso: data.user.curso || prev.curso,
            role: currentUser?.role || data.user.role || prev.role,
            bio: data.user.bio || prev.bio,
          }));
        }
        if (data?.imageUrl) {
          setCurrentImageUrl(data.imageUrl);
          setCurrentUser?.((prev) => (prev ? { ...prev, foto: data.imageUrl } : prev));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, token, currentUser?.nome, currentUser?.email, currentUser?.role, setCurrentUser]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setStatusMessage({
        type: 'error',
        text: 'Selecione um arquivo de imagem válido (PNG, JPEG ou WebP).',
      });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'A imagem deve ter no máximo 5 MB.' });
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setStatusMessage({ type: '', text: '' });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setLoading(true);
    setStatusMessage({ type: '', text: '' });

    try {
      const res = await updateProfile({
        userData: {
          ...formData,
          role: currentUser?.role || formData.role,
        },
        file: selectedFile,
        token,
      });

      const savedPhotoUrl = res.imageUrl || res.user?.profileImageUrl || previewUrl || currentImageUrl;
      if (savedPhotoUrl) {
        setCurrentImageUrl(savedPhotoUrl);
      }

      if (setCurrentUser) {
        setCurrentUser((prev) => ({
          ...prev,
          nome: res.user?.nome || formData.nome,
          campus:
            prev?.role === 'gestor_proae'
              ? 'todos'
              : res.user?.campus || formData.campus,
          matricula: res.user?.matricula || formData.matricula,
          curso: res.user?.curso || formData.curso,
          bio: res.user?.bio || formData.bio,
          ...(savedPhotoUrl ? { foto: savedPhotoUrl } : {}),
        }));
      }

      setStatusMessage({
        type: 'success',
        text: 'Seus dados e foto de perfil foram salvos com sucesso!',
      });

      setSelectedFile(null);
      setPreviewUrl(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Não foi possível salvar as alterações do perfil no momento. Tente novamente.',
      });
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const displayedAvatar = previewUrl || currentImageUrl || currentUser?.foto || null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden border border-slate-200">
        {/* Header Institucional Limpo */}
        <div className="bg-ufersa-blue-900 text-white px-6 py-4 flex items-center justify-between border-b border-ufersa-blue-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-ufersa-blue-800 rounded-xl">
              <User className="w-5 h-5 text-ufersa-green-400" />
            </div>
            <div>
              <h3 className="font-bold text-base">Meu Perfil</h3>
              <p className="text-xs text-ufersa-blue-200">
                Dados cadastrais e foto de identificação institucional
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-ufersa-blue-200 hover:text-white hover:bg-ufersa-blue-800 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          <form onSubmit={handleSaveProfile} className="space-y-5">
            {/* Foto de Perfil */}
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center gap-5">
              <div className="relative w-24 h-24 rounded-full overflow-hidden border-4 border-white shadow-md bg-slate-200 flex items-center justify-center shrink-0">
                {displayedAvatar ? (
                  <img
                    src={displayedAvatar}
                    alt="Foto de perfil"
                    className="w-full h-full object-cover"
                    onError={() => setCurrentImageUrl(null)}
                  />
                ) : (
                  <div className="flex flex-col items-center text-slate-400">
                    <ImageIcon className="w-7 h-7 mb-1" />
                    <span className="text-[10px]">Sem foto</span>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-2 text-center sm:text-left">
                <div>
                  <h4 className="text-sm font-bold text-slate-800">Foto de Identificação</h4>
                  <p className="text-xs text-slate-500">
                    Escolha uma imagem nítida nos formatos JPG, PNG ou WebP (máximo de 5 MB).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                    id="profile-file-input"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 bg-ufersa-blue-700 hover:bg-ufersa-blue-800 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer transition shadow-xs"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Alterar Foto</span>
                  </button>
                </div>

                {selectedFile && (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    ✓ Nova foto selecionada: <strong>{selectedFile.name}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Dados Cadastrais */}
            <div className="space-y-3">
              <div className="border-b border-slate-200 pb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Informações Pessoais e Vínculo
                </h4>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-slate-400" /> Nome Completo:
                  </label>
                  <input
                    type="text"
                    name="nome"
                    value={formData.nome}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500 font-medium text-slate-800"
                    placeholder="Seu nome completo"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    E-mail Institucional:
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    readOnly
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-100 text-slate-500 rounded-xl focus:outline-none font-medium cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> Campus de Vinculação:
                  </label>
                  <select
                    name="campus"
                    value={formData.campus}
                    disabled={currentUser?.role === 'gestor_coae'}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500 font-medium text-slate-800 bg-white disabled:bg-slate-100"
                  >
                    <option value="mossoro">Campus Mossoró</option>
                    <option value="angicos">Campus Angicos</option>
                    <option value="caraubas">Campus Caraúbas</option>
                    <option value="pau_dos_ferros">Campus Pau dos Ferros</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <IdCard className="w-3.5 h-3.5 text-slate-400" /> Matrícula / SIAPE:
                  </label>
                  <input
                    type="text"
                    name="matricula"
                    value={formData.matricula}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500 font-medium text-slate-800"
                    placeholder="Informe sua matrícula"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 text-slate-400" /> Curso / Setor:
                  </label>
                  <input
                    type="text"
                    name="curso"
                    value={formData.curso}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500 font-medium text-slate-800"
                    placeholder="Seu curso ou setor"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <School className="w-3.5 h-3.5 text-slate-400" /> Perfil de Acesso:
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={ROLE_LABELS[currentUser?.role] || ROLE_LABELS[formData.role] || 'Morador'}
                    className="w-full px-3 py-2 border border-slate-200 bg-slate-100 text-slate-600 rounded-xl font-semibold cursor-not-allowed"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Observações / Apresentação:
                  </label>
                  <textarea
                    name="bio"
                    rows={2}
                    value={formData.bio}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500 font-medium text-slate-800 resize-none"
                    placeholder="Informações adicionais de contato ou observações..."
                  />
                </div>
              </div>
            </div>

            {statusMessage.text && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 ${
                  statusMessage.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                )}
                <p className="font-semibold">{statusMessage.text}</p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-6 py-2.5 text-xs font-bold text-slate-950 bg-ufersa-green-400 hover:bg-ufersa-green-300 disabled:opacity-50 rounded-xl shadow-xs transition cursor-pointer"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Salvando...</span>
                  </>
                ) : (
                  <span>Salvar Alterações</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
