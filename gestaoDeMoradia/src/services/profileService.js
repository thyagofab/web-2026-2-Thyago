/**
 * Serviço para gerenciamento de persistência via API Gateway customizado (DNS):
 * https://api.thyago.soneca.web.ufersa.dev.br
 * Integra S3 (fotos de perfil), DynamoDB (perfis e estado do SGM) e AWS Cognito JWT.
 */

export const DEFAULT_API_BASE_URL =
  import.meta.env?.VITE_API_GATEWAY_URL ||
  import.meta.env?.VITE_PROFILE_API_URL ||
  'https://api.thyago.soneca.web.ufersa.dev.br';

function buildAuthHeader(token) {
  if (!token) return {};
  const formatted = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
  return { Authorization: formatted };
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = (error) => reject(error);
  });
}

/**
 * Atualiza os dados cadastrais no DynamoDB e a foto de perfil no Bucket S3 via PUT /profile
 */
export async function updateProfile({ userData = {}, file, token, customUrl }) {
  const baseUrl = (customUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const endpoint = `${baseUrl}/profile`;

  let base64Image = null;
  let contentType = null;
  if (file) {
    base64Image = await fileToBase64(file);
    contentType = file.type || 'image/jpeg';
  }

  const payload = {
    ...userData,
    ...(base64Image ? { image: base64Image, contentType } : {}),
  };

  const response = await fetch(endpoint, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeader(token),
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || data.message || `Erro ${response.status} ao atualizar perfil`);
  }

  return data;
}

/**
 * Envia uma imagem para a rota /profile
 */
export async function uploadProfileImage({ file, token, customUrl }) {
  return updateProfile({ userData: {}, file, token, customUrl });
}

/**
 * Busca os dados cadastrais do DynamoDB e a foto do S3 via GET /profile
 */
export async function getProfileImage({ token, customUrl }) {
  const baseUrl = (customUrl || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
  const endpoint = `${baseUrl}/profile`;

  const response = await fetch(endpoint, {
    method: 'GET',
    headers: {
      ...buildAuthHeader(token),
    },
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 404) {
      return null;
    }
    throw new Error(data.error || data.message || `Erro ${response.status} ao carregar dados do perfil`);
  }

  return {
    ...data,
    imageUrl: data.user?.profileImageUrl || data.imageUrl || '',
    user: data.user,
  };
}

/**
 * Carrega o estado persistido do SGM (quartos, moradores, demandas, logs) via GET /state
 */
export async function fetchPersistedSgmState({ token } = {}) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/state`, {
    method: 'GET',
    headers: {
      ...buildAuthHeader(token),
    },
  });

  if (!response.ok) return null;
  return response.json().catch(() => null);
}

export async function fetchDemands({ token } = {}) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/demands`, {
    method: 'GET',
    headers: {
      ...buildAuthHeader(token),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro ${response.status} ao carregar demandas`);
  }
  return Array.isArray(data.demands) ? data.demands : [];
}

export async function createDemand({ demand, token }) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/demands`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeader(token),
    },
    body: JSON.stringify({ demand }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro ${response.status} ao criar demanda`);
  }
  return data;
}

export async function updateDemand({ id, changes, token }) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/demands/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeader(token),
    },
    body: JSON.stringify(changes),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro ${response.status} ao atualizar demanda`);
  }
  return data;
}

/**
 * Persiste alterações de dados do SGM no DynamoDB via PUT https://api.thyago.soneca.web.ufersa.dev.br/state
 */
export async function persistSgmState({ state, actionType, token }) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/state`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeader(token),
    },
    body: JSON.stringify({ state, actionType }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Erro ${response.status} ao persistir dados na API`);
  }
  return data;
}

/**
 * Cria um novo membro real no AWS Cognito e no DynamoDB via POST /members
 */
export async function createCognitoMember({ memberData, token }) {
  const baseUrl = DEFAULT_API_BASE_URL.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/members`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeader(token),
    },
    body: JSON.stringify(memberData),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || data.details || `Erro ${response.status} ao cadastrar membro no Cognito`);
  }
  return data;
}
