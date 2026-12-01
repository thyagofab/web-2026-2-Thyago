import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { createPublicKey, randomUUID, verify } from "node:crypto";

const REGION = process.env.AWS_REGION || "us-east-1";
const BUCKET_NAME = process.env.BUCKET_NAME || "thyago-profile-2026.2";
const TABLE_NAME = process.env.TABLE_NAME || "Thyago-message-2026.2";
const USER_POOL_ID = process.env.USER_POOL_ID || "us-east-1_02yJNx6xh";
const ISSUER = `https://cognito-idp.${REGION}.amazonaws.com/${USER_POOL_ID}`;

// forcePathStyle evita erro de certificado SSL em buckets com ponto no nome (ex: thyago-profile-2026.2)
const s3Client = new S3Client({ region: REGION, forcePathStyle: true });
const ddbClient = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(ddbClient, {
  marshallOptions: { removeUndefinedValues: true },
});

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token",
  "Access-Control-Allow-Methods": "GET,PUT,POST,DELETE,OPTIONS",
};

let jwksCache = null;

async function verifyCognitoJwt(rawToken) {
  const parts = rawToken.split(".");
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;
  const header = JSON.parse(Buffer.from(h, "base64url").toString("utf-8"));
  const payload = JSON.parse(Buffer.from(p, "base64url").toString("utf-8"));

  if (payload.iss === ISSUER && header.alg === "RS256") {
    if (!jwksCache) {
      const r = await fetch(`${ISSUER}/.well-known/jwks.json`);
      if (r.ok) jwksCache = (await r.json()).keys;
    }
    const jwk = jwksCache?.find((k) => k.kid === header.kid);
    if (jwk) {
      const pubKey = createPublicKey({ key: jwk, format: "jwk" });
      const valid = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), pubKey, Buffer.from(s, "base64url"));
      if (!valid) throw new Error("Assinatura JWT Cognito inválida.");
      if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
        throw new Error("Token JWT Cognito expirado.");
      }
      return { ...payload, verifiedCognito: true };
    }
  }
  return payload;
}

async function getUserInfo(event, body = {}) {
  const claims = event.requestContext?.authorizer?.claims;
  if (claims) {
    return {
      userId: (claims.email || claims.sub || claims["cognito:username"]).toLowerCase(),
      email: (claims.email || "").toLowerCase(),
      nome: claims.name || claims["cognito:username"],
      campus: claims["custom:campus"] || claims.campus || null,
      groups: claims["cognito:groups"] || [],
      verified: true,
    };
  }

  const authHeader = event.headers?.Authorization || event.headers?.authorization;
  if (authHeader) {
    const rawToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (rawToken) {
      try {
        const payload = await verifyCognitoJwt(rawToken);
        if (payload) {
          const email = (payload.email || "").toLowerCase();
          return {
            userId: email || payload.sub || "thyago-usuario",
            email: email || `${payload.sub}@alunos.ufersa.edu.br`,
            nome: payload.name || payload.given_name || payload["cognito:username"] || "Usuário UFERSA",
            campus: payload["custom:campus"] || payload.campus || null,
            groups: payload["cognito:groups"] || [],
            verified: Boolean(payload.verifiedCognito),
          };
        }
      } catch (e) {
        console.warn("Aviso ao validar JWT:", e.message);
      }
    }
  }

  const userId = (
    body.email ||
    body.userId ||
    event.queryStringParameters?.userId ||
    "thyago-usuario"
  ).toLowerCase();

  return {
    userId,
    email: body.email || userId,
    nome: body.nome || "Usuário UFERSA",
    groups: [],
    verified: false,
  };
}

function apiResponse(statusCode, payload) {
  return {
    statusCode,
    headers: CORS_HEADERS,
    body: JSON.stringify(payload),
  };
}

async function getDemandAccess(userInfo) {
  if (!userInfo.verified || !userInfo.email) {
    return { error: apiResponse(401, { error: "Autenticação Cognito obrigatória." }) };
  }

  const groups = new Set(
    (Array.isArray(userInfo.groups) ? userInfo.groups : [userInfo.groups])
      .filter(Boolean)
      .map((group) => String(group).toUpperCase())
  );
  const isProae = groups.has("PROAE") || groups.has("ADMIN");
  const isCoae = groups.has("COAE");
  const isStudent = groups.has("MORADOR");
  if (!isProae && !isCoae && !isStudent) {
    return { error: apiResponse(403, { error: "Perfil sem acesso às demandas." }) };
  }

  const profileRes = await docClient.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { userId: userInfo.userId } })
  );
  const profile = profileRes.Item || {};
  const campus = profile.campus || userInfo.campus || null;
  if (isCoae && !campus) {
    return {
      error: apiResponse(403, {
        error: "O perfil COAE não possui campus associado no DynamoDB.",
      }),
    };
  }

  return {
    isCoae,
    isProae,
    isStudent,
    userId: userInfo.userId,
    campus,
    nome: profile.nome || userInfo.nome || "Usuário UFERSA",
    email: userInfo.email.toLowerCase(),
    profile,
  };
}

async function getStoredSgmState() {
  const res = await docClient.send(
    new GetCommand({
      TableName: TABLE_NAME,
      Key: { userId: "sgm_app_state" },
    })
  );
  return res.Item?.state || {};
}

async function appendStoredDemand(demand, userInfo) {
  const key = { userId: "sgm_app_state" };
  await docClient.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: key,
      UpdateExpression: "SET #state = if_not_exists(#state, :emptyState)",
      ExpressionAttributeNames: { "#state": "state" },
      ExpressionAttributeValues: { ":emptyState": {} },
    })
  );
  await docClient.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: key,
      UpdateExpression:
        "SET #state.#demands = list_append(if_not_exists(#state.#demands, :emptyList), :newDemand), #updatedAt = :updatedAt, #updatedBy = :updatedBy",
      ExpressionAttributeNames: {
        "#state": "state",
        "#demands": "demands",
        "#updatedAt": "updatedAt",
        "#updatedBy": "updatedBy",
      },
      ExpressionAttributeValues: {
        ":emptyList": [],
        ":newDemand": [demand],
        ":updatedAt": new Date().toISOString(),
        ":updatedBy": userInfo.email || userInfo.userId,
      },
    })
  );
}

async function resolveSignedProfileUrl(userId, storedKey) {
  const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const candidateKeys = [
    storedKey,
    `profiles/${safeUserId}.jpg`,
    `profiles/${safeUserId}.png`,
    `profiles/${safeUserId}.webp`,
    `profiles/${safeUserId}.jpeg`,
  ].filter(Boolean);

  const seen = new Set();
  for (const key of candidateKeys) {
    if (seen.has(key)) continue;
    seen.add(key);
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: key }));
      const getCmd = new GetObjectCommand({ Bucket: BUCKET_NAME, Key: key });
      const url = await getSignedUrl(s3Client, getCmd, { expiresIn: 604800 });
      return { key, url };
    } catch {
      // Objeto não existe com essa extensão
    }
  }
  return { key: "", url: "" };
}

export const handler = async (event) => {
  const method = event.httpMethod || event.requestContext?.http?.method || "GET";
  const rawPath = event.path || event.rawPath || "/profile";

  console.log(`Requisição ${method} ${rawPath}`);

  if (method === "OPTIONS") {
    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ message: "CORS OK" }),
    };
  }

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      body = {};
    }
  }

  const userInfo = await getUserInfo(event, body);
  const userId = userInfo.userId;

  try {
    const demandPath = rawPath.match(/\/demands(?:\/([^/]+))?\/?$/);
    if (demandPath) {
      const access = await getDemandAccess(userInfo);
      if (access.error) return access.error;

      const demandId = demandPath[1] ? decodeURIComponent(demandPath[1]) : null;
      if (method === "GET" && !demandId) {
        const state = await getStoredSgmState();
        let demands = Array.isArray(state.demands) ? state.demands : [];
        if (access.isStudent) {
          const myResident = Array.isArray(state.residents)
            ? state.residents.find((resident) => resident.email?.toLowerCase() === access.email)
            : null;
          demands = demands.filter(
            (demand) =>
              demand.moradorEmail?.toLowerCase() === access.email ||
              (myResident && demand.moradorId === myResident.id)
          );
        } else if (access.isCoae && !access.isProae) {
          demands = demands.filter((demand) => demand.campusId === access.campus);
        }
        return apiResponse(200, {
          demands,
          scope: access.isProae
            ? "proae_central"
            : access.isCoae
              ? "coae_campus"
              : "morador_restrito",
        });
      }

      if (method === "POST" && !demandId) {
        const input = body.demand && typeof body.demand === "object" ? body.demand : body;
        const titulo = String(input.titulo || "").trim();
        const descricao = String(input.descricao || "").trim();
        if (
          titulo.length < 5 ||
          titulo.length > 120 ||
          descricao.length < 15 ||
          descricao.length > 2000
        ) {
          return apiResponse(400, {
            error: "Informe título (5–120 caracteres) e descrição (15–2000 caracteres) válidos.",
          });
        }

        const state = await getStoredSgmState();
        const residents = Array.isArray(state.residents) ? state.residents : [];
        const inputEmail =
          typeof input.moradorEmail === "string" ? input.moradorEmail.trim().toLowerCase() : "";
        const isCurrentUser = inputEmail === access.email;
        const residentId =
          input.moradorId &&
          input.moradorId !== access.profile.id &&
          input.moradorId !== access.userId &&
          input.moradorId !== access.email
            ? input.moradorId
            : null;
        const residentEmail = inputEmail && !isCurrentUser ? inputEmail : null;
        const resident = access.isStudent
          ? residents.find((item) => item.email?.toLowerCase() === access.email)
          : residents.find(
              (item) =>
                (residentId && item.id === residentId) ||
                (residentEmail && item.email?.toLowerCase() === residentEmail)
            );
        if ((residentId || residentEmail) && !resident) {
          return apiResponse(404, { error: "Morador vinculado à demanda não encontrado." });
        }
        if (
          access.isCoae &&
          !access.isProae &&
          resident &&
          resident.campusId !== access.campus
        ) {
          return apiResponse(403, {
            error: "COAE só pode registrar demandas do próprio campus.",
          });
        }

        const campusId = access.isStudent
          ? resident?.campusId || access.campus
          : access.isCoae && !access.isProae
            ? access.campus
            : resident?.campusId || input.campusId || access.campus;
        if (!campusId) {
          return apiResponse(409, { error: "Não foi possível determinar o campus da demanda." });
        }

        const now = new Date();
        const dateLabel = now.toLocaleString("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        });
        const demand = {
          id: `DEM-${now.getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
          moradorId: resident?.id || (access.isStudent ? access.profile.id || access.email : ""),
          moradorEmail: access.isStudent ? access.email : resident?.email || "",
          moradorNome: resident?.nome || (access.isStudent ? access.nome : "Vistoria da gestão"),
          matricula: resident?.matricula || (access.isStudent ? access.profile.matricula || "" : ""),
          campusId,
          campusNome:
            resident?.campusNome ||
            access.profile.campusNome ||
            (campusId === "mossoro" ? "Campus Mossoró" : `Campus ${campusId}`),
          quarto: resident?.quarto
            ? `${resident.quarto}${resident.ala ? ` (${resident.ala})` : ""}`
            : "Área Comum / Residência",
          tipo: String(input.tipo || "Atendimento"),
          titulo,
          descricao,
          prioridade: String(input.prioridade || "Média"),
          status: "Pendente",
          dataAbertura: dateLabel,
          dataAtualizacao: dateLabel,
          origem: access.isStudent
            ? "Solicitação do Morador"
            : "Vistoria In Loco (Gestor COAE/PROAE)",
          respostas: [],
        };
        await appendStoredDemand(demand, userInfo);
        return apiResponse(201, { message: "Demanda registrada com sucesso.", demand });
      }

      if (method === "PUT" && demandId) {
        const requestedStatus = body.status;
        const responseMessage =
          typeof body.response === "string" ? body.response.trim() : "";
        if (requestedStatus === undefined && !responseMessage) {
          return apiResponse(400, {
            error: "Informe um status ou uma mensagem para atualizar.",
          });
        }
        if (access.isStudent && requestedStatus !== undefined) {
          return apiResponse(403, {
            error: "Moradores não podem alterar o status da demanda.",
          });
        }
        const allowedStatuses = new Set([
          "Pendente",
          "Em Análise",
          "Em Atendimento",
          "Resolvido",
        ]);
        if (requestedStatus !== undefined && !allowedStatuses.has(requestedStatus)) {
          return apiResponse(400, { error: "Status de demanda inválido." });
        }
        if (responseMessage.length > 2000) {
          return apiResponse(400, { error: "A mensagem deve ter no máximo 2000 caracteres." });
        }

        const state = await getStoredSgmState();
        const demands = Array.isArray(state.demands) ? state.demands : [];
        const demandIndex = demands.findIndex((demand) => demand.id === demandId);
        if (demandIndex === -1) {
          return apiResponse(404, { error: "Demanda não encontrada." });
        }
        const currentDemand = demands[demandIndex];
        if (access.isStudent && currentDemand.moradorEmail?.toLowerCase() !== access.email) {
          return apiResponse(403, {
            error: "Moradores só podem atualizar as próprias demandas.",
          });
        }
        if (
          access.isCoae &&
          !access.isProae &&
          currentDemand.campusId !== access.campus
        ) {
          return apiResponse(403, {
            error: "COAE só pode atender demandas do próprio campus.",
          });
        }

        const now = new Date();
        const updatedDemand = {
          ...currentDemand,
          ...(requestedStatus !== undefined ? { status: requestedStatus } : {}),
          ...(responseMessage
            ? {
                respostas: [
                  ...(Array.isArray(currentDemand.respostas) ? currentDemand.respostas : []),
                  {
                    autor: access.isStudent ? `${access.nome} (Discente)` : access.nome,
                    data: now.toLocaleString("pt-BR", {
                      dateStyle: "short",
                      timeStyle: "short",
                    }),
                    mensagem: responseMessage,
                  },
                ],
              }
            : {}),
          dataAtualizacao: now.toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
          }),
        };
        await docClient.send(
          new UpdateCommand({
            TableName: TABLE_NAME,
            Key: { userId: "sgm_app_state" },
            UpdateExpression:
              `SET #state.#demands[${demandIndex}] = :demand, #updatedAt = :updatedAt, #updatedBy = :updatedBy`,
            ExpressionAttributeNames: {
              "#state": "state",
              "#demands": "demands",
              "#updatedAt": "updatedAt",
              "#updatedBy": "updatedBy",
            },
            ExpressionAttributeValues: {
              ":demand": updatedDemand,
              ":updatedAt": now.toISOString(),
              ":updatedBy": userInfo.email || userInfo.userId,
            },
          })
        );
        return apiResponse(200, {
          message: "Demanda atualizada com sucesso.",
          demand: updatedDemand,
        });
      }

      return apiResponse(405, { error: `Método ${method} não suportado para demandas.` });
    }

    // =================================================================
    // ROTA /state : Persistência com isolamento de sigilo por perfil (RNF01)
    // =================================================================
    if (rawPath.endsWith("/state")) {
      const groupsUpper = (Array.isArray(userInfo.groups) ? userInfo.groups : [userInfo.groups])
        .filter(Boolean)
        .map((g) => String(g).toUpperCase());
      const isProae = groupsUpper.includes("PROAE") || groupsUpper.includes("ADMIN");
      const isCoae = groupsUpper.includes("COAE");
      const isManager = isProae || isCoae;
      const callerEmail = (userInfo.email || "").toLowerCase();

      if (method === "GET") {
        const res = await docClient.send(
          new GetCommand({
            TableName: TABLE_NAME,
            Key: { userId: "sgm_app_state" },
          })
        );
        const fullState = res.Item?.state || null;

        // Se for MORADOR, filtra estritamente apenas os próprios dados (confidencialidade RNF01)
        if (fullState && !isManager) {
          const myResident = Array.isArray(fullState.residents)
            ? fullState.residents.find((r) => r.email?.toLowerCase() === callerEmail)
            : null;
          const myDemands = Array.isArray(fullState.demands)
            ? fullState.demands.filter(
                (d) =>
                  d.moradorEmail?.toLowerCase() === callerEmail ||
                  (myResident && d.moradorId === myResident.id)
              )
            : [];
          return {
            statusCode: 200,
            headers: CORS_HEADERS,
            body: JSON.stringify({
              state: {
                residents: myResident ? [myResident] : [],
                demands: myDemands,
              },
              scope: "morador_restrito",
              updatedAt: res.Item?.updatedAt || null,
              table: TABLE_NAME,
            }),
          };
        }

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({
            state: fullState,
            scope: isProae ? "proae_central" : "coae_campus",
            updatedAt: res.Item?.updatedAt || null,
            updatedBy: res.Item?.updatedBy || null,
            table: TABLE_NAME,
          }),
        };
      }

      if (method === "PUT" || method === "POST") {
        const now = new Date().toISOString();
        const incomingState = body.state || body;
        const actionType = String(body.actionType || "Atualização de Dados SGM");

        // Bloqueia ações exclusivas de gestão caso o usuário autenticado seja MORADOR
        const forbiddenForStudent = [
          "Desligamento",
          "Novo Quarto",
          "Alocação de Vaga",
          "Posse Registrada",
          "Inadimplência Recadastramento",
          "Homologação de Recadastramento",
          "Auxílio Transporte",
          "Avaliação Acadêmica",
          "Novo Membro",
        ];
        if (!isManager && forbiddenForStudent.includes(actionType)) {
          return {
            statusCode: 403,
            headers: CORS_HEADERS,
            body: JSON.stringify({
              error: "Acesso negado: ação administrativa restrita à equipe gestora PROAE/COAE.",
            }),
          };
        }

        const existingRes = await docClient.send(
          new GetCommand({ TableName: TABLE_NAME, Key: { userId: "sgm_app_state" } })
        );
        const existingState = existingRes.Item?.state;
        const savedDemands = Array.isArray(existingState?.demands)
          ? existingState.demands
          : Array.isArray(incomingState.demands)
            ? incomingState.demands
            : [];
        let stateToSave = { ...incomingState, demands: savedDemands };

        // Se for MORADOR, mescla de forma segura apenas o próprio registro e próprias demandas
        if (!isManager) {
          if (existingState) {
            const incomingMe = Array.isArray(incomingState.residents)
              ? incomingState.residents.find((r) => r.email?.toLowerCase() === callerEmail)
              : null;

            const mergedResidents = Array.isArray(existingState.residents)
              ? existingState.residents.map((r) => {
                  if (r.email?.toLowerCase() !== callerEmail || !incomingMe) return r;
                  return {
                    ...r,
                    termoAssinado: Boolean(incomingMe.termoAssinado),
                    componentesMatriculados:
                      incomingMe.componentesMatriculados ?? r.componentesMatriculados,
                    comprovanteAnexado: incomingMe.comprovanteAnexado ?? r.comprovanteAnexado,
                    telefone: incomingMe.telefone ?? r.telefone,
                    previsaoConclusao: incomingMe.previsaoConclusao ?? r.previsaoConclusao,
                    recadastramentoStatus:
                      incomingMe.recadastramentoStatus === "Em Análise"
                        ? "Em Análise"
                        : r.recadastramentoStatus,
                  };
                })
              : [];

            const latestIncomingLog = Array.isArray(incomingState.logs)
              ? incomingState.logs[0]
              : null;
            const mergedLogs = latestIncomingLog
              ? [latestIncomingLog, ...(existingState.logs || []).filter((l) => l.id !== latestIncomingLog.id)]
              : existingState.logs || [];

            stateToSave = {
              ...existingState,
              residents: mergedResidents,
              demands: savedDemands,
              logs: mergedLogs,
            };
          }
        }

        const item = {
          userId: "sgm_app_state",
          state: stateToSave,
          lastAction: actionType,
          updatedBy: userInfo.email || userId,
          updatedAt: now,
        };
        await docClient.send(
          new PutCommand({
            TableName: TABLE_NAME,
            Item: item,
          })
        );
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({
            message: "Estado do SGM persistido com sucesso no DynamoDB!",
            updatedAt: now,
            updatedBy: item.updatedBy,
            table: TABLE_NAME,
          }),
        };
      }
    }

    // =================================================================
    // ROTA /members : Criação real de membros no Cognito (Exclusivo PROAE)
    // =================================================================
    if (rawPath.endsWith("/members") && method === "POST") {
      const callerGroups = (Array.isArray(userInfo.groups) ? userInfo.groups : [userInfo.groups])
        .filter(Boolean)
        .map((g) => String(g).toUpperCase());
      if (!userInfo.verified || !callerGroups.includes("PROAE")) {
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({
            error: "Acesso restrito: apenas gestores autenticados no grupo PROAE podem cadastrar membros.",
          }),
        };
      }
      const email = String(body.email || "").trim().toLowerCase();
      const nome = String(body.nome || "").trim();
      const role = String(body.role || "morador").trim().toLowerCase();
      const password = String(body.password || body.tempPassword || "Ufersa@2026");
      const campus = String(body.campus || "mossoro");

      if (!email || !nome) {
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: "Informe nome e e-mail institucional." }),
        };
      }

      const username = email.replace(/[^a-zA-Z0-9._-]/g, "_");
      const groupName =
        role === "gestor_proae" ? "PROAE" : role === "gestor_coae" ? "COAE" : "MORADOR";

      const {
        CognitoIdentityProviderClient,
        AdminCreateUserCommand,
        AdminSetUserPasswordCommand,
        AdminAddUserToGroupCommand,
      } = await import("@aws-sdk/client-cognito-identity-provider");
      const cognitoClient = new CognitoIdentityProviderClient({ region: REGION });

      let cognitoCreated = false;
      try {
        await cognitoClient.send(
          new AdminCreateUserCommand({
            UserPoolId: USER_POOL_ID,
            Username: username,
            MessageAction: "SUPPRESS",
            UserAttributes: [
              { Name: "email", Value: email },
              { Name: "email_verified", Value: "true" },
              { Name: "name", Value: nome },
            ],
          })
        );
        cognitoCreated = true;
      } catch (err) {
        if (err.name !== "UsernameExistsException") {
          throw err;
        }
      }

      await cognitoClient.send(
        new AdminSetUserPasswordCommand({
          UserPoolId: USER_POOL_ID,
          Username: username,
          Password: password,
          Permanent: true,
        })
      );

      await cognitoClient.send(
        new AdminAddUserToGroupCommand({
          UserPoolId: USER_POOL_ID,
          Username: username,
          GroupName: groupName,
        })
      );

      const now = new Date().toISOString();
      const profileItem = {
        userId: email,
        email,
        nome,
        campus,
        matricula: body.matricula || "2026.2-RU",
        curso: body.curso || (role === "morador" ? "Ciência da Computação" : "Administração Pública"),
        role,
        bio: `Membro ${groupName} cadastrado pela PROAE`,
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: profileItem,
        })
      );

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          message: cognitoCreated
            ? `Usuário ${email} criado no AWS Cognito (grupo ${groupName}) e salvo no DynamoDB!`
            : `Usuário ${email} atualizado no AWS Cognito (grupo ${groupName}) e salvo no DynamoDB!`,
          username,
          email,
          group: groupName,
          user: profileItem,
        }),
      };
    }

    // =================================================================
    // ROTA /profile : Upload no S3 + Persistência no DynamoDB
    // =================================================================
    if (method === "PUT" || method === "POST") {
      const existingRes = await docClient.send(
        new GetCommand({ TableName: TABLE_NAME, Key: { userId } })
      );
      const existing = existingRes.Item || {};
      let profileImageKey = existing.profileImageKey || "";
      let imageUrl = "";

      if (body.image) {
        const contentType = body.contentType || "image/jpeg";
        const base64Data = body.image.replace(/^data:image\/\w+;base64,/, "");
        const imageBuffer = Buffer.from(base64Data, "base64");

        let ext = "jpg";
        if (contentType.includes("png")) ext = "png";
        else if (contentType.includes("webp")) ext = "webp";
        else if (contentType.includes("gif")) ext = "gif";

        const safeUserId = userId.replace(/[^a-zA-Z0-9_-]/g, "_");
        profileImageKey = `profiles/${safeUserId}.${ext}`;

        await s3Client.send(
          new PutObjectCommand({
            Bucket: BUCKET_NAME,
            Key: profileImageKey,
            Body: imageBuffer,
            ContentType: contentType,
            Metadata: {
              uploadedBy: safeUserId,
              updatedAt: new Date().toISOString(),
            },
          })
        );

        const getCmd = new GetObjectCommand({
          Bucket: BUCKET_NAME,
          Key: profileImageKey,
        });
        imageUrl = await getSignedUrl(s3Client, getCmd, { expiresIn: 604800 });
      } else {
        const resolved = await resolveSignedProfileUrl(userId, profileImageKey);
        profileImageKey = resolved.key;
        imageUrl = resolved.url;
      }

      const now = new Date().toISOString();
      const userItem = {
        userId,
        email: body.email || existing.email || userInfo.email,
        nome: body.nome || existing.nome || userInfo.nome,
        campus: body.campus || existing.campus || "mossoro",
        matricula: body.matricula || existing.matricula || "2026.2-RU",
        curso: body.curso || existing.curso || "Ciência da Computação",
        role: body.role || existing.role || "morador",
        bio: body.bio || existing.bio || "Residente na Moradia Estudantil UFERSA",
        profileImageKey,
        profileImageUrl: imageUrl || "",
        updatedAt: now,
      };

      await docClient.send(
        new PutCommand({
          TableName: TABLE_NAME,
          Item: userItem,
        })
      );

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          message: "Perfil e foto atualizados com sucesso no S3 e DynamoDB!",
          bucket: BUCKET_NAME,
          table: TABLE_NAME,
          imageUrl,
          user: userItem,
        }),
      };
    }

    if (method === "GET") {
      const getRes = await docClient.send(
        new GetCommand({
          TableName: TABLE_NAME,
          Key: { userId },
        })
      );

      let user = getRes.Item;
      if (!user) {
        user = {
          userId,
          email: userInfo.email,
          nome: userInfo.nome,
          campus: "mossoro",
          matricula: "2026.2-RU",
          curso: "Ciência da Computação",
          role: "morador",
          bio: "Residente na Moradia Estudantil UFERSA",
          profileImageKey: "",
          profileImageUrl: "",
          updatedAt: new Date().toISOString(),
        };
      }

      const resolved = await resolveSignedProfileUrl(userId, user.profileImageKey);
      user.profileImageKey = resolved.key;
      user.profileImageUrl = resolved.url;

      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({
          user,
          imageUrl: resolved.url,
          table: TABLE_NAME,
          bucket: BUCKET_NAME,
        }),
      };
    }

    return {
      statusCode: 405,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: `Método ${method} não suportado.` }),
    };
  } catch (error) {
    console.error("Erro na execução da Lambda:", error);
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({
        error: "Erro interno no servidor ao processar a requisição.",
        details: error.message,
      }),
    };
  }
};
