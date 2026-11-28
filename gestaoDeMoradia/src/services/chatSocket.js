/**
 * Cliente WebSocket autenticado com o API Gateway via DNS customizado:
 * wss://chat.thyago.soneca.web.ufersa.dev.br
 * O idToken JWT emitido exclusivamente pelo AWS Cognito é enviado na query string (?token=)
 * e validado criptograficamente pelo Lambda Authorizer (ws-authorizer) no $connect.
 */
export const DEFAULT_WS_URL =
  import.meta.env?.VITE_WS_URL || 'wss://chat.thyago.soneca.web.ufersa.dev.br';

export function createChatSocket(idToken, { onOpen, onMessage, onClose, onError } = {}) {
  const ws = new WebSocket(`${DEFAULT_WS_URL}?token=${encodeURIComponent(idToken)}`);

  ws.onopen = () => {
    onOpen?.();
    // Solicita automaticamente o histórico salvo na memória do DynamoDB ao conectar
    try {
      ws.send(JSON.stringify({ action: 'getHistory' }));
    } catch {
      // ignora caso ainda esteja abrindo
    }
  };
  ws.onclose = (e) => onClose?.(e);
  ws.onerror = (e) => onError?.(e);
  ws.onmessage = (e) => {
    try {
      onMessage?.(JSON.parse(e.data));
    } catch {
      onMessage?.({ type: 'answer', message: e.data });
    }
  };

  return {
    send: (message) => ws.send(JSON.stringify({ action: 'sendMessage', message })),
    requestHistory: () => ws.send(JSON.stringify({ action: 'getHistory' })),
    clearMemory: () => ws.send(JSON.stringify({ action: 'clearMemory' })),
    close: () => ws.close(),
    get readyState() {
      return ws.readyState;
    },
  };
}
