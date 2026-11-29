/**
 * Lambda do API Gateway WebSocket (chat.thyago.soneca.web.ufersa.dev.br).
 * Protegido no $connect por Custom Authorizer validando exclusivamente JWT do AWS Cognito.
 * Mantém memória conversacional persistente por usuário no DynamoDB + contexto do perfil/sistema,
 * permitindo ao agente Gemini responder levando em consideração conversas anteriores.
 */
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from "@aws-sdk/client-apigatewaymanagementapi";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";

const REGION = process.env.AWS_REGION || "us-east-1";
const CONNECTIONS_TABLE = process.env.CONNECTIONS_TABLE || "ChatConnections";
const DATA_TABLE = process.env.TABLE_NAME || "Thyago-message-2026.2";
const MAX_MEMORY_MESSAGES = 24;

const ddbDoc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));

function getCallbackClient(event) {
  if (process.env.CALLBACK_URL) {
    return new ApiGatewayManagementApiClient({ endpoint: process.env.CALLBACK_URL });
  }
  const { domainName, stage } = event.requestContext;
  const endpoint = domainName.includes("amazonaws.com")
    ? `https://${domainName}/${stage}`
    : `https://${domainName}`;
  return new ApiGatewayManagementApiClient({ endpoint });
}

async function enviar(apiClient, connectionId, payload) {
  try {
    await apiClient.send(
      new PostToConnectionCommand({
        ConnectionId: connectionId,
        Data: Buffer.from(JSON.stringify(payload)),
      })
    );
  } catch (err) {
    console.error("Erro ao enviar para conexao WebSocket:", err.name, err.message);
  }
}

function getUserIdentity(event) {
  const auth = event.requestContext?.authorizer || {};
  const email = (auth.email || auth.principalId || "").toLowerCase().trim();
  const sub = auth.sub || auth.principalId || "usuario-autenticado";
  const name = auth.name || auth.username || email || "Usuário UFERSA";
  const groups = auth.groups || "";
  const userKey = email || sub;
  return { userKey, email, sub, name, groups };
}

async function loadUserContextAndMemory(userKey, email, groups = "") {
  const memoryKey = `chat_memory#${userKey}`;
  let history = [];
  let profile = null;
  let sgmSummary = "";

  const groupsUpper = String(groups || "").toUpperCase();
  const isManager =
    groupsUpper.includes("PROAE") ||
    groupsUpper.includes("COAE") ||
    groupsUpper.includes("ADMIN");

  try {
    const [memRes, profRes, stateRes] = await Promise.all([
      ddbDoc.send(new GetCommand({ TableName: DATA_TABLE, Key: { userId: memoryKey } })),
      email
        ? ddbDoc.send(new GetCommand({ TableName: DATA_TABLE, Key: { userId: email } }))
        : Promise.resolve({ Item: null }),
      ddbDoc.send(new GetCommand({ TableName: DATA_TABLE, Key: { userId: "sgm_app_state" } })),
    ]);

    if (Array.isArray(memRes.Item?.messages)) {
      history = memRes.Item.messages;
    }
    if (profRes?.Item) {
      profile = profRes.Item;
    }
    if (stateRes?.Item?.state) {
      const st = stateRes.Item.state;
      if (isManager) {
        const roomsCount = Array.isArray(st.rooms) ? st.rooms.length : 0;
        const activeRes = Array.isArray(st.residents)
          ? st.residents.filter((r) => r.status !== "Desligado")
          : [];
        const openDemands = Array.isArray(st.demands)
          ? st.demands.filter((d) => d.status !== "Resolvido")
          : [];
        const alertsCount = activeRes.filter(
          (r) =>
            r.reprovacaoFalta ||
            r.reprovacaoMediaQtd > 2 ||
            r.componentesMatriculados < 4 ||
            r.trancamentoRegistrado ||
            r.acumulaAuxilioTransporte
        ).length;
        sgmSummary = `Visão Gerencial SGM UFERSA: ${roomsCount} quartos cadastrados, ${activeRes.length} moradores ativos/aguardando posse, ${alertsCount} moradores com alerta acadêmico/benefício e ${openDemands.length} demandas em aberto.`;
      } else {
        // SIGILO ESTRITO PARA MORADOR: injeta exclusivamente os dados do próprio morador autenticado
        const myResident =
          Array.isArray(st.residents) && email
            ? st.residents.find((r) => r.email?.toLowerCase() === email.toLowerCase())
            : null;
        const myDemands =
          Array.isArray(st.demands) && email
            ? st.demands.filter(
                (d) =>
                  d.moradorEmail?.toLowerCase() === email.toLowerCase() ||
                  (myResident && d.moradorId === myResident.id)
              )
            : [];
        if (myResident) {
          sgmSummary = `Dados exclusivos da vaga do próprio morador autenticado: Nome ${myResident.nome}, Matrícula ${myResident.matricula}, Curso ${myResident.curso}, Vaga ${myResident.quarto} (${myResident.camaId}) no ${myResident.campusNome}, Status ${myResident.status}, Termo assinado: ${myResident.termoAssinado ? "Sim" : "Pendente"}, Disciplinas matriculadas: ${myResident.componentesMatriculados}, Situação acadêmica própria: ${myResident.statusAcademico}, Recadastramento 2026.1: ${myResident.recadastramentoStatus}, Minhas demandas abertas: ${myDemands.length}.`;
        }
      }
    }
  } catch (err) {
    console.warn("Aviso ao carregar memoria do DynamoDB:", err.message);
  }

  return { memoryKey, history, profile, sgmSummary, isManager };
}

async function saveMemory(memoryKey, userKey, messages) {
  const trimmed = messages.slice(-MAX_MEMORY_MESSAGES);
  await ddbDoc.send(
    new PutCommand({
      TableName: DATA_TABLE,
      Item: {
        userId: memoryKey,
        owner: userKey,
        messages: trimmed,
        updatedAt: new Date().toISOString(),
      },
    })
  );
  return trimmed;
}

function buildContextualPrompt({ identity, profile, sgmSummary, history, question, isManager }) {
  const partes = [
    "Você é o Assistente Virtual oficial do Sistema de Gestão de Moradias Estudantis da UFERSA (SGM - PROAE/COAE).",
    "Responda sempre em português de forma clara, prestativa e objetiva.",
    "Diretrizes oficiais do Regimento e Edital da Moradia UFERSA: exigir matrícula mínima de 4 disciplinas no semestre; vedar reprovação por falta ou mais de 2 reprovações por média; proibir trancamento de semestre; prazo máximo de permanência igual à duração regular do curso mais 2 semestres; proibir acúmulo da Moradia com Auxílio Transporte; exigir recadastramento semestral obrigatório. Nunca cite siglas internas de requisitos de software nas respostas ao usuário.",
    isManager
      ? "O usuário atual é um GESTOR (PROAE/COAE) com permissão administrativa."
      : "SIGILO E CONFIDENCIALIDADE: O usuário atual é um MORADOR (Discente). Forneça apenas informações sobre o próprio cadastro dele e sobre normas gerais da UFERSA. Jamais exponha ou comente situação acadêmica ou desligamento de terceiros.",
    "IMPORTANTE: Utilize o histórico da conversa anterior abaixo (memória persistente no DynamoDB) para lembrar informações, contexto e preferências informadas anteriormente pelo usuário.",
  ];

  const userDesc = [
    `Usuário autenticado via AWS Cognito: ${profile?.nome || identity.name}`,
    identity.email ? `E-mail: ${identity.email}` : null,
    identity.groups ? `Grupo/Perfil Cognito: ${identity.groups}` : null,
    profile?.curso ? `Curso: ${profile.curso}` : null,
    profile?.matricula ? `Matrícula: ${profile.matricula}` : null,
    profile?.campus ? `Campus: ${profile.campus}` : null,
    profile?.bio ? `Bio: ${profile.bio}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  partes.push(`\n[DADOS DO USUÁRIO]\n${userDesc}`);

  if (sgmSummary) {
    partes.push(`\n[CONTEXTO DO SISTEMA]\n${sgmSummary}`);
  }

  if (history.length > 0) {
    const formattedHistory = history
      .slice(-16)
      .map((m) => `${m.role === "user" ? "Usuário" : "Assistente"}: ${m.text}`)
      .join("\n");
    partes.push(`\n[MEMÓRIA DA CONVERSA ANTERIOR (${history.length} mensagens salvas no DynamoDB)]\n${formattedHistory}`);
  } else {
    partes.push("\n[MEMÓRIA DA CONVERSA ANTERIOR]\n(Nenhuma mensagem anterior registrada ainda para este usuário.)");
  }

  partes.push(`\n[NOVA MENSAGEM DO USUÁRIO]\nUsuário: ${question}\nAssistente:`);
  return partes.join("\n");
}

// Chama a API Interactions do Gemini (configurada no ambiente)
async function chamarGeminiInteractions(modelo, promptCompleto) {
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/interactions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
          "Api-Revision": "2026-05-20",
        },
        body: JSON.stringify({ model: modelo, input: promptCompleto }),
        signal: AbortSignal.timeout(16000),
      }
    );

    const data = await r.json();
    if (!r.ok) {
      console.log(`ERRO GEMINI INTERACTIONS (${modelo}):`, r.status, JSON.stringify(data).slice(0, 300));
      return null;
    }

    const textoSteps = (data?.steps ?? [])
      .filter((s) => s.type === "model_output")
      .flatMap((s) => s.content ?? [])
      .filter((c) => c.type === "text")
      .map((c) => c.text)
      .join("");

    const textoOutputs = (data?.outputs ?? [])
      .filter((o) => o.type === "text" || typeof o.text === "string")
      .map((o) => o.text)
      .join("");

    const texto = textoSteps || textoOutputs || data?.output_text || "";
    return texto || null;
  } catch (e) {
    console.log(`FALHA GEMINI INTERACTIONS (${modelo}):`, e.message);
    return null;
  }
}

// Fallback para generateContent caso modelo padrão seja usado
async function chamarGeminiGenerateContent(modelo, promptCompleto) {
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: promptCompleto }] }],
          generationConfig: { maxOutputTokens: 1024 },
        }),
        signal: AbortSignal.timeout(16000),
      }
    );
    if (!r.ok) return null;
    const data = await r.json();
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || null;
  } catch {
    return null;
  }
}

export const handler = async (event) => {
  const routeKey = event.requestContext?.routeKey;
  const connectionId = event.requestContext?.connectionId;
  const identity = getUserIdentity(event);

  if (routeKey === "$connect") {
    try {
      await ddbDoc.send(
        new PutCommand({
          TableName: CONNECTIONS_TABLE,
          Item: {
            connectionId,
            userKey: identity.userKey,
            email: identity.email,
            name: identity.name,
            groups: identity.groups,
            connectedAt: new Date().toISOString(),
          },
        })
      );
    } catch (e) {
      console.warn("Aviso ao registrar $connect:", e.message);
    }
    return { statusCode: 200 };
  }

  if (routeKey === "$disconnect") {
    try {
      await ddbDoc.send(
        new DeleteCommand({
          TableName: CONNECTIONS_TABLE,
          Key: { connectionId },
        })
      );
    } catch (e) {
      console.warn("Aviso ao remover $disconnect:", e.message);
    }
    return { statusCode: 200 };
  }

  const apiClient = getCallbackClient(event);

  // Caso o authorizer context não venha em $default, busca na tabela ChatConnections
  if (!identity.email) {
    try {
      const conn = await ddbDoc.send(
        new GetCommand({ TableName: CONNECTIONS_TABLE, Key: { connectionId } })
      );
      if (conn.Item) {
        identity.userKey = conn.Item.userKey || identity.userKey;
        identity.email = conn.Item.email || identity.email;
        identity.name = conn.Item.name || identity.name;
        identity.groups = conn.Item.groups || identity.groups;
      }
    } catch {}
  }

  let payload = {};
  try {
    payload = JSON.parse(event.body ?? "{}");
  } catch {
    payload = { action: "sendMessage", message: String(event.body || "") };
  }

  const action = payload.action || "sendMessage";
  const { memoryKey, history, profile, sgmSummary, isManager } = await loadUserContextAndMemory(
    identity.userKey,
    identity.email,
    identity.groups
  );

  // Retornar histórico salvo na memória do DynamoDB ao abrir o chat
  if (action === "getHistory") {
    await enviar(apiClient, connectionId, {
      type: "history",
      userKey: identity.userKey,
      memoryCount: history.length,
      messages: history,
    });
    return { statusCode: 200 };
  }

  // Limpar memória conversacional do usuário no DynamoDB
  if (action === "clearMemory") {
    await ddbDoc.send(
      new DeleteCommand({
        TableName: DATA_TABLE,
        Key: { userId: memoryKey },
      })
    );
    await enviar(apiClient, connectionId, {
      type: "memory_cleared",
      memoryCount: 0,
      message: "Memória da conversa limpa com sucesso no DynamoDB.",
    });
    return { statusCode: 200 };
  }

  const pergunta = String(payload.message ?? "").trim();
  if (!pergunta) {
    return { statusCode: 200 };
  }

  await enviar(apiClient, connectionId, { type: "typing" });

  const promptCompleto = buildContextualPrompt({
    identity,
    profile,
    sgmSummary,
    history,
    question: pergunta,
    isManager,
  });

  const modelos = [
    ...new Set(
      [
        process.env.GEMINI_MODEL,
        process.env.GEMINI_MODEL_FALLBACK,
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemma-4-26b-a4b-it",
      ].filter(Boolean)
    ),
  ];

  let resposta = null;
  for (const modelo of modelos) {
    resposta = await chamarGeminiInteractions(modelo, promptCompleto);
    if (resposta) break;
  }

  if (!resposta) {
    for (const fallbackModel of ["gemini-2.5-flash", "gemini-2.0-flash"]) {
      resposta = await chamarGeminiGenerateContent(fallbackModel, promptCompleto);
      if (resposta) break;
    }
  }

  if (!resposta) {
    await enviar(apiClient, connectionId, {
      type: "error",
      message: "O Gemini está indisponível no momento. Tente novamente em instantes.",
    });
    return { statusCode: 200 };
  }

  const nowIso = new Date().toISOString();
  const updatedHistory = await saveMemory(memoryKey, identity.userKey, [
    ...history,
    { role: "user", text: pergunta, timestamp: nowIso },
    { role: "assistant", text: resposta, timestamp: nowIso },
  ]);

  await enviar(apiClient, connectionId, {
    type: "answer",
    question: pergunta,
    message: resposta,
    memoryCount: updatedHistory.length,
    timestamp: Date.now(),
  });

  return { statusCode: 200 };
};
