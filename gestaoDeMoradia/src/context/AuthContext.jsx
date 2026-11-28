import { useState, useEffect } from 'react';
import { AuthContext } from './authContextInstance';
import { authenticateWithCognito, respondToNewPasswordChallenge } from '../services/cognitoAuth';
import { DEMO_ACCOUNTS } from './authConstants';
import { decodeGoogleCredential } from '../services/googleAuth';

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const stored = localStorage.getItem('sgm_auth_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [authTokens, setAuthTokens] = useState(() => {
    try {
      const stored = localStorage.getItem('sgm_auth_tokens');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [challenge, setChallenge] = useState(null);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    if (currentUser) {
      localStorage.setItem('sgm_auth_user', JSON.stringify(currentUser));
    } else {
      localStorage.removeItem('sgm_auth_user');
    }
  }, [currentUser]);

  useEffect(() => {
    if (authTokens) {
      localStorage.setItem('sgm_auth_tokens', JSON.stringify(authTokens));
    } else {
      localStorage.removeItem('sgm_auth_tokens');
    }
  }, [authTokens]);

  /**
   * Realiza autenticação real com AWS Cognito (SRP) gerando tokens JWT válidos (idToken / accessToken)
   */
  const login = async (username, password) => {
    setLoading(true);
    setAuthError(null);
    setChallenge(null);

    const normalizedInput = username.trim();
    const presetMeta = DEMO_ACCOUNTS.find(
      (acc) => acc.email.toLowerCase() === normalizedInput.toLowerCase()
    );

    try {
      const result = await authenticateWithCognito(normalizedInput, password);

      if (result.challenge === 'NEW_PASSWORD_REQUIRED') {
        setChallenge({
          type: 'NEW_PASSWORD_REQUIRED',
          session: result.session,
          username: result.username,
        });
        setLoading(false);
        return { success: false, requiresNewPassword: true };
      }

      const resolvedRole = result.profile.role;
      const userObj = {
        id: result.profile.email || normalizedInput,
        email: result.profile.email || normalizedInput,
        nome: presetMeta?.nome || result.profile.nome || normalizedInput,
        role: resolvedRole,
        roleLabel:
          resolvedRole === 'gestor_proae'
            ? 'Gestor PROAE (Central)'
            : resolvedRole === 'gestor_coae'
            ? 'Gestor COAE (Campus Local)'
            : 'Morador (Discente)',
        campus: presetMeta?.campus || result.profile.campus,
        campusNome:
          presetMeta?.campusNome ||
          (resolvedRole === 'gestor_proae' ? 'Todos os Campi (PROAE Central)' : 'Campus Mossoró'),
        matricula: presetMeta?.matricula || result.profile.matricula || null,
        curso: presetMeta?.curso || null,
        groups: result.profile.groups || [],
        provider: 'cognito',
        isDemo: false,
      };

      setCurrentUser(userObj);
      setAuthTokens({
        provider: 'cognito',
        accessToken: result.accessToken,
        idToken: result.idToken,
        refreshToken: result.refreshToken,
      });

      setLoading(false);
      return { success: true, user: userObj };
    } catch (err) {
      console.error('Erro no login Cognito:', err);
      let friendlyMessage = err.message || 'Erro ao realizar login.';
      if (friendlyMessage.includes('SECRET_HASH')) {
        friendlyMessage =
          'O App Client do Cognito requer Client Secret configurado (VITE_COGNITO_CLIENT_SECRET).';
      } else if (
        friendlyMessage.includes('NotAuthorizedException') ||
        friendlyMessage.includes('Incorrect username or password')
      ) {
        friendlyMessage = 'Usuário ou senha incorretos no AWS Cognito.';
      } else if (friendlyMessage.includes('UserNotFoundException')) {
        friendlyMessage = 'Usuário não encontrado no AWS Cognito.';
      } else if (friendlyMessage.includes('ROLE_NOT_CONFIGURED')) {
        friendlyMessage =
          'Usuário autenticado, mas sem cargo configurado no Cognito. Solicite inclusão no grupo PROAE, COAE ou MORADOR.';
      }
      setAuthError(friendlyMessage);
      setLoading(false);
      return { success: false, error: friendlyMessage };
    }
  };

  /**
   * Responde ao desafio de nova senha inicial do Cognito
   */
  const completeNewPassword = async (newPassword) => {
    if (!challenge) return { success: false, error: 'Nenhum desafio pendente.' };
    setLoading(true);
    setAuthError(null);

    try {
      const result = await respondToNewPasswordChallenge(
        challenge.username,
        newPassword,
        challenge.session
      );
      const userObj = {
        id: result.profile.email,
        email: result.profile.email,
        nome: result.profile.nome || challenge.username,
        role: result.profile.role,
        campus: result.profile.campus,
        provider: 'cognito',
        isDemo: false,
      };

      setCurrentUser(userObj);
      setAuthTokens({
        provider: 'cognito',
        accessToken: result.accessToken,
        idToken: result.idToken,
        refreshToken: result.refreshToken,
      });
      setChallenge(null);
      setLoading(false);
      return { success: true, user: userObj };
    } catch (err) {
      setAuthError(err.message || 'Erro ao definir nova senha.');
      setLoading(false);
      return { success: false, error: err.message };
    }
  };

  /**
   * Login federado com Google OAuth 2.0
   */
  const loginWithGoogle = (credential) => {
    setAuthError(null);
    try {
      const payload = decodeGoogleCredential(credential);
      console.group('%c[Google OAuth] ID Token JWT recebido', 'color:#1a73e8;font-weight:bold');
      console.log('JWT (credential):', credential);
      console.log('Payload decodificado:', payload);
      console.groupEnd();

      const demo = DEMO_ACCOUNTS.find(
        (acc) => acc.email.toLowerCase() === payload.email.toLowerCase()
      );
      const isAluno = payload.email.toLowerCase().endsWith('@alunos.ufersa.edu.br');
      const role = demo?.role || (isAluno ? 'morador' : 'gestor_coae');
      const userObj = {
        id: payload.sub,
        email: payload.email,
        nome: payload.name || payload.email,
        foto: payload.picture || null,
        role,
        roleLabel:
          demo?.roleLabel || (isAluno ? 'Morador (Discente)' : 'Gestor COAE (Campus Local)'),
        campus: demo?.campus || 'mossoro',
        campusNome: demo?.campusNome || 'Campus Mossoró',
        matricula: demo?.matricula || null,
        curso: demo?.curso || null,
        provider: 'google',
        isDemo: false,
      };
      setCurrentUser(userObj);
      setAuthTokens({ provider: 'google', idToken: credential });
      return { success: true, user: userObj };
    } catch (err) {
      setAuthError(err.message);
      return { success: false, error: err.message };
    }
  };

  const logout = () => {
    window.google?.accounts?.id?.disableAutoSelect();
    setCurrentUser(null);
    setAuthTokens(null);
    setChallenge(null);
    localStorage.removeItem('sgm_auth_user');
    localStorage.removeItem('sgm_auth_tokens');
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        setCurrentUser,
        authTokens,
        isAuthenticated: !!currentUser,
        role: currentUser?.role || null,
        campus: currentUser?.campus || 'todos',
        loading,
        authError,
        challenge,
        login,
        loginWithGoogle,
        logout,
        completeNewPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
