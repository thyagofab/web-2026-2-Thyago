import { createPublicKey, verify } from "node:crypto";

const USER_POOL_ID = process.env.USER_POOL_ID || "us-east-1_02yJNx6xh";
const CLIENT_ID = process.env.CLIENT_ID || "75vuavgtpvl9akhscgvekbfv3l";
const REGION = USER_POOL_ID.split("_")[0] || "us-east-1";
const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`;
const TOKEN_USE = process.env.TOKEN_USE || "id";

let jwksCache = null;

async function buscarChaves() {
  const r = await fetch(`${ISSUER}/.well-known/jwks.json`);
  if (!r.ok) throw new Error("Falha ao buscar as chaves JWKS do Cognito");
  return (await r.json()).keys;
}

const decodificar = (s) => Buffer.from(s, "base64url");

async function validarToken(token) {
  if (!token) throw new Error("Token JWT do Cognito ausente");

  const partes = token.split(".");
  if (partes.length !== 3) throw new Error("Formato de token JWT invalido");
  const [h, p, s] = partes;

  const header = JSON.parse(decodificar(h).toString());
  const payload = JSON.parse(decodificar(p).toString());
  if (header.alg !== "RS256") throw new Error("Algoritmo invalido");

  if (!jwksCache) jwksCache = await buscarChaves();
  let jwk = jwksCache.find((k) => k.kid === header.kid);
  if (!jwk) {
    jwksCache = await buscarChaves();
    jwk = jwksCache.find((k) => k.kid === header.kid);
  }
  if (!jwk) throw new Error("Chave de assinatura nao encontrada no User Pool Cognito");

  const chave = createPublicKey({ key: jwk, format: "jwk" });
  const assinaturaOk = verify(
    "RSA-SHA256",
    Buffer.from(`${h}.${p}`),
    chave,
    decodificar(s)
  );
  if (!assinaturaOk) throw new Error("Assinatura criptografica invalida");

  const agora = Math.floor(Date.now() / 1000);
  if (payload.exp < agora) throw new Error("Token expirado");
  if (payload.iss !== ISSUER) throw new Error("Emissor invalido (apenas AWS Cognito permitido)");
  if (payload.token_use !== TOKEN_USE) {
    throw new Error(`Tipo de token invalido: ${payload.token_use}`);
  }

  const clientDoToken = TOKEN_USE === "id" ? payload.aud : payload.client_id;
  if (clientDoToken !== CLIENT_ID) {
    throw new Error("App Client ID invalido");
  }

  return payload;
}

const gerarPolicy = (principalId, effect, resource, context = {}) => ({
  principalId,
  policyDocument: {
    Version: "2012-10-17",
    Statement: [
      { Action: "execute-api:Invoke", Effect: effect, Resource: resource },
    ],
  },
  context,
});

export const handler = async (event) => {
  const token = event.queryStringParameters?.token;
  try {
    const payload = await validarToken(token);
    const email = String(payload.email || "").toLowerCase();
    const groups = Array.isArray(payload["cognito:groups"])
      ? payload["cognito:groups"].join(",")
      : String(payload["cognito:groups"] || "");

    console.log("TOKEN COGNITO VALIDO:", payload.sub, email, groups);

    return gerarPolicy(email || payload.sub, "Allow", event.methodArn, {
      sub: String(payload.sub || ""),
      email,
      username: String(payload["cognito:username"] || ""),
      name: String(payload.name || payload["cognito:username"] || email),
      groups,
    });
  } catch (err) {
    console.log("TOKEN REJEITADO:", err.message);
    return gerarPolicy("anonimo", "Deny", event.methodArn);
  }
};
