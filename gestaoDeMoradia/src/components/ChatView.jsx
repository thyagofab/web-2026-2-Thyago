import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Bot,
  User,
  Wifi,
  WifiOff,
  Loader2,
  Image as ImageIcon,
  X,
  UploadCloud,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { createChatSocket } from '../services/chatSocket';
import { uploadProfileImage } from '../services/profileService';

const SUGGESTIONS_BY_ROLE = {
  morador: [
    'Qual é a situação atual da minha vaga, assinatura de termo e recadastramento?',
    'Quais são as exigências de matrícula mínima e limite de reprovações para manter o benefício?',
    'Como funciona a abertura e o acompanhamento de solicitações de manutenção no meu quarto?',
  ],
  gestor: [
    'Apresente um resumo geral da ocupação das moradias e das demandas pendentes.',
    'Quais são os critérios normativos da UFERSA para desligamento e convocação de suplentes?',
    'Como proceder quando um morador tranca o semestre ou acumula Auxílio Transporte?',
  ],
};

export default function ChatView() {
  const { authTokens, currentUser, setCurrentUser } = useAuth();
  const [status, setStatus] = useState('connecting');
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const socketRef = useRef(null);
  const endRef = useRef(null);
  const fileInputRef = useRef(null);

  const idToken = authTokens?.provider !== 'google' ? authTokens?.idToken : null;

  useEffect(() => {
    if (!idToken) return undefined;
    const socket = createChatSocket(idToken, {
      onOpen: () => setStatus('open'),
      onClose: () => setStatus('closed'),
      onError: () => setStatus('closed'),
      onMessage: (data) => {
        if (data?.type === 'typing') {
          setWaiting(true);
          return;
        }
        if (data?.type === 'history') {
          const restored = Array.isArray(data.messages)
            ? data.messages.map((m) => ({
                from: m.role === 'user' ? 'user' : 'bot',
                text: m.text,
              }))
            : [];
          setMessages(restored);
          return;
        }
        if (data?.type === 'memory_cleared') {
          setMessages([]);
          setWaiting(false);
          return;
        }
        if (!data?.type && /timed out/i.test(data?.message || '')) return;

        setWaiting(false);
        setMessages((prev) => [
          ...prev,
          { from: 'bot', text: data.message, error: data.type === 'error' },
        ]);
      },
    });
    socketRef.current = socket;
    return () => socket.close();
  }, [idToken]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, waiting, uploadingImage]);

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Por favor, selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }

    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setSelectedImage(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClearConversation = () => {
    if (socketRef.current && status === 'open') {
      socketRef.current.clearMemory();
    }
  };

  const sendTextMessage = (rawText) => {
    const text = rawText.trim();
    if (!text || status !== 'open') return;
    socketRef.current.send(text);
    setMessages((prev) => [...prev, { from: 'user', text }]);
    setInput('');
    setWaiting(true);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text && !selectedImage) return;

    if (selectedImage) {
      setUploadingImage(true);
      try {
        const res = await uploadProfileImage({
          file: selectedImage,
          token: idToken,
        });

        const uploadedUrl = res?.imageUrl || res?.user?.profileImageUrl || imagePreview;
        if (uploadedUrl && setCurrentUser) {
          setCurrentUser((prev) => (prev ? { ...prev, foto: uploadedUrl } : prev));
        }

        setMessages((prev) => [
          ...prev,
          {
            from: 'user',
            text: text || 'Foto de perfil atualizada:',
            imageUrl: uploadedUrl,
          },
        ]);

        if (socketRef.current && status === 'open') {
          const msgToSend = text
            ? `${text} [Atualizei minha foto de perfil]`
            : 'Acabei de atualizar minha foto de perfil no sistema.';
          socketRef.current.send(msgToSend);
          setWaiting(true);
        }

        handleRemoveImage();
        setInput('');
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            from: 'bot',
            text: 'Não foi possível atualizar sua foto de perfil no momento.',
            error: true,
          },
        ]);
      } finally {
        setUploadingImage(false);
      }
      return;
    }

    sendTextMessage(text);
  };

  if (!idToken) {
    return (
      <div className="p-6 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 space-y-2">
        <p className="font-bold text-sm">Acesso Institucional Necessário</p>
        <p className="text-xs leading-relaxed">
          Para utilizar o Assistente Virtual, entre na plataforma utilizando seu e-mail institucional e senha cadastrados.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-10rem)] bg-white border border-slate-200 rounded-2xl shadow-xs">
      {/* Header Limpo */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200 bg-slate-50/60 rounded-t-2xl">
        <div>
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-ufersa-blue-700" />
            <h2 className="font-bold text-slate-800">Assistente Virtual da Moradia</h2>
          </div>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Atendimento inteligente sobre normas, recadastramento e acompanhamento da residência
          </p>
        </div>

        <div className="flex items-center gap-2">
          {messages.length > 0 && status === 'open' && (
            <button
              type="button"
              onClick={handleClearConversation}
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200 transition cursor-pointer"
              title="Iniciar uma nova conversa"
            >
              <RotateCcw className="w-3 h-3" />
              Nova Conversa
            </button>
          )}

          <span
            className={`flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${
              status === 'open'
                ? 'bg-green-100 text-green-800'
                : status === 'connecting'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-rose-100 text-rose-800'
            }`}
          >
            {status === 'open' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {status === 'open' ? 'Online' : status === 'connecting' ? 'Conectando...' : 'Offline'}
          </span>
        </div>
      </div>

      {/* Messages Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {messages.length === 0 && !waiting && (
          <div className="max-w-xl mx-auto mt-6 space-y-4 text-center">
            <p className="text-sm text-slate-500">
              Olá, <strong>{currentUser?.nome?.split(' ')[0] || 'estudante'}</strong>! Como posso ajudar você hoje na gestão ou acompanhamento da moradia universitária?
            </p>
            <div className="space-y-2 text-left">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 text-center">
                Dúvidas frequentes:
              </p>
              {(currentUser?.role === 'morador'
                ? SUGGESTIONS_BY_ROLE.morador
                : SUGGESTIONS_BY_ROLE.gestor
              ).map((sug, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={status !== 'open'}
                  onClick={() => sendTextMessage(sug)}
                  className="w-full text-left text-xs p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-300 text-slate-700 transition cursor-pointer disabled:opacity-50"
                >
                  {sug}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`flex gap-2 ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}>
            {m.from === 'bot' && <Bot className="w-6 h-6 text-ufersa-blue-700 shrink-0 mt-1" />}
            <div
              className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm whitespace-pre-wrap ${
                m.from === 'user'
                  ? 'bg-ufersa-blue-700 text-white'
                  : m.error
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              {m.imageUrl && (
                <div className="mb-2 rounded-xl overflow-hidden border border-white/20 bg-black/10">
                  <img
                    src={m.imageUrl}
                    alt="Foto enviada"
                    className="max-h-56 w-auto max-w-full rounded-xl object-cover"
                  />
                </div>
              )}
              {m.text && <p>{m.text}</p>}
            </div>
            {m.from === 'user' && <User className="w-6 h-6 text-slate-500 shrink-0 mt-1" />}
          </div>
        ))}

        {uploadingImage && (
          <div className="flex items-center gap-2 text-slate-500 text-sm justify-end">
            <Loader2 className="w-4 h-4 animate-spin text-ufersa-blue-700" />
            <span>Atualizando foto de perfil...</span>
          </div>
        )}

        {waiting && (
          <div className="flex items-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Assistente está digitando...
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Preview da Imagem Selecionada */}
      {imagePreview && (
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-300">
              <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-700 truncate max-w-xs">
                {selectedImage?.name}
              </p>
              <p className="text-[10px] text-slate-400">Nova foto selecionada para o seu perfil</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRemoveImage}
            className="p-1 text-slate-400 hover:text-rose-600 transition cursor-pointer"
            title="Remover imagem"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSend} className="flex items-center gap-2 p-4 border-t border-slate-200">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageSelect}
          className="hidden"
          id="chat-image-input"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingImage}
          className="p-2.5 text-slate-500 hover:text-ufersa-blue-700 hover:bg-slate-100 rounded-xl transition cursor-pointer"
          title="Atualizar foto de perfil"
        >
          <ImageIcon className="w-5 h-5" />
        </button>

        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            selectedImage
              ? 'Adicione uma mensagem opcional...'
              : 'Digite sua dúvida sobre a moradia estudantil...'
          }
          className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-ufersa-blue-500"
        />

        <button
          type="submit"
          disabled={
            uploadingImage ||
            (!input.trim() && !selectedImage) ||
            (status !== 'open' && !selectedImage)
          }
          className="px-4 py-2 bg-ufersa-blue-700 text-white rounded-xl disabled:opacity-50 flex items-center gap-1 cursor-pointer font-medium text-sm transition hover:bg-ufersa-blue-800"
        >
          {uploadingImage ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Salvando...</span>
            </>
          ) : selectedImage ? (
            <>
              <UploadCloud className="w-4 h-4" />
              <span>Salvar Foto</span>
            </>
          ) : (
            <>
              <Send className="w-4 h-4" />
              <span>Enviar</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
