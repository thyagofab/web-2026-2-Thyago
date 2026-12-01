# Documentação de Infraestrutura e Arquitetura Cloud (`docs.md`)
## Sistema de Gestão de Moradias Estudantis da UFERSA (SGM - PROAE / COAE)

Esta documentação descreve a arquitetura em nuvem, as principais tecnologias utilizadas na infraestrutura AWS, o mapeamento dos critérios de avaliação final e as contas de teste pré-configuradas para apresentação em sala de aula.

---

## 1. Visão Geral da Arquitetura em Nuvem

A plataforma **SGM UFERSA** adota uma arquitetura **100% Serverless e Cloud-Native na AWS** (`us-east-1`), garantindo alta disponibilidade (24/7), escalabilidade automática, isolamento por papéis (RBAC) e segurança baseada em tokens criptográficos **JWT emitidos pelo AWS Cognito**.

```mermaid
flowchart TD
    User["Navegador do Usuário (SPA React 19 + Vite)"]

    subgraph DNS_SSL["DNS & Certificados (Route 53 + ACM)"]
        WWW["www.thyago.soneca.web.ufersa.dev.br"]
        API_DNS["api.thyago.soneca.web.ufersa.dev.br"]
        CHAT_DNS["chat.thyago.soneca.web.ufersa.dev.br"]
    end

    subgraph Frontend_CDN["Hospedagem & Entrega Global"]
        Amplify["AWS Amplify Hosting + Amazon CloudFront"]
    end

    subgraph Auth["Identidade & Controle de Acesso"]
        Cognito["Amazon Cognito User Pool (us-east-1_02yJNx6xh)<br/>Grupos: PROAE | COAE | MORADOR (SRP + JWT RS256)"]
    end

    subgraph Persistence_Layer["Camada de API REST & Persistência"]
        APIGW_REST["Amazon API Gateway REST (Stage: prod)"]
        Lambda_Profile["AWS Lambda: ProfileFunction (Node.js 20)"]
        DDB_Main[("Amazon DynamoDB<br/>Thyago-message-2026.2<br/>Perfis + Estado SGM + Memória IA")]
        S3_Bucket[("Amazon S3<br/>thyago-profile-2026.2<br/>Fotos de Perfil")]
    end

    subgraph Realtime_AI["Camada de Chat IA em Tempo Real"]
        APIGW_WS["Amazon API Gateway WebSocket (Stage: production)"]
        Lambda_Auth["AWS Lambda: ws-authorizer<br/>Validação JWKS Cognito JWT"]
        Lambda_Chat["AWS Lambda: ws-chat<br/>Orquestração IA + Memória"]
        DDB_Conn[("Amazon DynamoDB<br/>ChatConnections")]
        Gemini["Google Gemini API"]
    end

    User -->|HTTPS| WWW --> Amplify
    User -->|SRP Auth| Cognito
    User -->|HTTPS + Bearer JWT| API_DNS --> APIGW_REST --> Lambda_Profile
    Lambda_Profile --> DDB_Main
    Lambda_Profile --> S3_Bucket
    Lambda_Profile -->|AdminCreateUser| Cognito

    User -->|WSS + ?token=JWT| CHAT_DNS --> APIGW_WS
    APIGW_WS -->|$connect| Lambda_Auth
    Lambda_Auth -.->|Valida JWKS| Cognito
    APIGW_WS -->|$connect / $default / $disconnect| Lambda_Chat
    Lambda_Chat --> DDB_Conn
    Lambda_Chat <-->|Lê/Grava Histórico & Contexto| DDB_Main
    Lambda_Chat -->|Prompt + Memória| Gemini
```

---

## 2. Principais Tecnologias Utilizadas na Infraestrutura

### 2.1. Rede, DNS e Segurança de Transporte
* **Amazon Route 53**: Gerenciamento da zona hospedada `thyago.soneca.web.ufersa.dev.br` (`Z0070490XAZNU11TBAXF`), roteando os subdomínios dedicados da aplicação:
  * `https://www.thyago.soneca.web.ufersa.dev.br` (e domínio raiz `thyago.soneca.web.ufersa.dev.br`) → Frontend SPA na CDN CloudFront/Amplify;
  * `https://api.thyago.soneca.web.ufersa.dev.br` → API Gateway REST de persistência de dados;
  * `wss://chat.thyago.soneca.web.ufersa.dev.br` → API Gateway WebSocket do Assistente Virtual de IA.
* **AWS Certificate Manager (ACM)**: Emissão e renovação automática de certificados digitais SSL/TLS públicos (`TLS 1.2`) validados via DNS para todos os subdomínios customizados (`www`, `api` e `chat`).

### 2.2. Hospedagem Frontend e Entrega de Conteúdo
* **AWS Amplify Hosting & Amazon CloudFront**: Pipeline automatizado de build e entrega contínua (CI/CD) integrado ao repositório Git, distribuindo os artefatos estáticos com baixa latência, compressão e rewrite das rotas SPA para `/index.html` com HTTP 200, preservando os recursos estáticos.
* **React 19 + Vite + Tailwind CSS v4**: Interface responsiva *mobile-first* com controle de rotas por perfil (`gestor_proae`, `gestor_coae`, `morador`).

### 2.3. Autenticação, Autorização e Segurança (IAM / Cognito)
* **Amazon Cognito User Pool (`us-east-1_02yJNx6xh`)**:
  * Autenticação direta via protocolo criptográfico **SRP (*Secure Remote Password*)** com cálculo nativo de `SECRET_HASH` via Web Crypto API no navegador (a senha nunca trafega em texto puro).
  * Emissão de tokens padrão OIDC/OAuth 2.0 (`idToken`, `accessToken`, `refreshToken`) assinados com chave assimétrica **RSA-SHA256 (`RS256`)**.
  * Controle de acesso baseado em grupos (**RBAC**): `PROAE` (gestão central multi-campi), `COAE` (gestão local por campus) e `MORADOR` (portal restrito ao discente).
* **AWS IAM (`LabRole`)**: Execução das funções Lambda sob princípio de privilégio gerenciado para leitura/escrita no S3, DynamoDB, API Gateway Management API e administração de usuários no Cognito.

### 2.4. Computação Serverless, APIs e Infraestrutura como Código (IaC)
* **AWS Serverless Application Model (AWS SAM / CloudFormation)**: Definição declarativa da stack `gestao-moradia-profile` em [`template.yaml`](./template.yaml), automatizando o provisionamento do API Gateway e das funções Lambda.
* **Amazon API Gateway (REST API — `api.thyago.soneca.web.ufersa.dev.br`)**:
  * `GET /profile` e `PUT /profile`: leitura e atualização de dados cadastrais no DynamoDB e upload de foto de perfil no Amazon S3.
  * `GET /state` e `PUT /state`: sincronização e persistência em nuvem de todas as alterações operacionais do SGM (cadastro de quartos, alocações de vagas, assinaturas eletrônicas de termos, posse física, abertura/despacho de demandas, recadastramento e trilha de auditoria).
  * `POST /members`: criação administrativa de novos usuários diretamente no AWS Cognito e no DynamoDB pela PROAE.
* **Amazon API Gateway (WebSocket API — `chat.thyago.soneca.web.ufersa.dev.br`)**:
  * Canal full-duplex persistente com rotas `$connect`, `$default` e `$disconnect`.
  * **Lambda Custom Authorizer (`ws-authorizer`)**: intercepta o handshake `$connect`, baixa e faz cache das chaves públicas JWKS do User Pool Cognito (`/.well-known/jwks.json`) e verifica criptograficamente assinatura `RS256`, expiração (`exp`), emissor (`iss`), audiência (`aud`) e uso (`id`), bloqueando qualquer token que não tenha sido emitido pelo AWS Cognito.
  * **Lambda de Chat e Memória (`ws-chat`)**: processa mensagens em tempo real via `ApiGatewayManagementApiClient` (`PostToConnectionCommand`), gerencia sessões e injeta memória persistente nas chamadas ao **Google Gemini**.

### 2.5. Camada de Persistência de Dados e Armazenamento
* **Amazon DynamoDB**:
  * **Tabela `Thyago-message-2026.2`** (chave de partição `userId`): armazena de forma persistente:
    1. Os perfis individuais dos usuários (`userId = <email>`);
    2. O estado operacional completo da plataforma SGM (`userId = sgm_app_state`);
    3. A **memória conversacional de longo prazo** de cada usuário no chat de IA (`userId = chat_memory#<email>`), preservando as últimas interações mesmo após logout ou atualização de página.
  * **Tabela `ChatConnections`** (chave de partição `connectionId`): registra metadados das conexões WebSocket ativas (`userKey`, `email`, `groups`, `connectedAt`).
* **Amazon S3 (`thyago-profile-2026.2`)**: Armazenamento de objetos para imagens de perfil (`profiles/<usuario>.<ext>`) com verificação `HeadObject` e geração dinâmica de *Presigned URLs* seguras (`forcePathStyle` para compatibilidade total com certificados SSL).

---

## 3. Mapeamento dos Critérios de Avaliação Final (Avaliação 15)

| Critério da Avaliação | Implementação no Projeto | Como Verificar na Apresentação |
| :--- | :--- | :--- |
| **1. DNS da aplicação em `www.thyago.soneca.web.ufersa.dev.br`** | Configurado no Route 53 (CNAME `www` e Alias `A` raiz) apontando para a distribuição CloudFront/Amplify com SSL ACM válido. | Acessar `https://www.thyago.soneca.web.ufersa.dev.br` no navegador. |
| **2. Alteração na camada de persistência via `api.thyago.soneca.web.ufersa.dev.br`** | Custom Domain Regional no API Gateway mapeado para a REST API (`ProfileFunction` + DynamoDB + S3). Acionado tanto ao salvar perfil/foto (`PUT /profile`) quanto ao criar quartos, demandas, alocações ou assinar termos (`PUT /state`). | Abrir DevTools (**F12 → Network**), editar o perfil/foto ou cadastrar uma demanda/quarto, verificar o `PUT https://api.thyago.soneca.web.ufersa.dev.br/...` (`200 OK`) e recarregar a página (`F5`) confirmando a persistência. |
| **3. Chat IA via `chat.thyago.soneca.web.ufersa.dev.br` protegido com JWT do AWS Cognito** | Custom Domain Regional no API Gateway v2 mapeado para a WebSocket API (`g60nu4qhp1`) com `ws-authorizer` validando exclusivamente o `idToken` RS256 do User Pool Cognito (`us-east-1_02yJNx6xh`). Logins de outros provedores são bloqueados no chat. | Na aba **Assistente Virtual**, inspecionar a conexão `wss://chat.thyago.soneca.web.ufersa.dev.br?token=eyJ...` no DevTools (**Network → WS**). |
| **4. Agente de IA respondendo com base em memória** | A Lambda `ws-chat` persiste e recupera automaticamente no DynamoDB (`chat_memory#<email>`) o histórico de mensagens do usuário + dados do perfil e da vaga no SGM, restaurando também o histórico visual ao reconectar. | Enviar um fato pessoal no chat (ex.: horário de estudo ou preferência), fazer uma nova pergunta referenciando o fato anterior (mesmo após dar `F5` na página!) e observar o agente responder usando a memória salva no DynamoDB. |

---

## 4. Contas de E-mail Configuradas no AWS Cognito para Testes em Sala

Todas as contas abaixo foram **criadas, verificadas e confirmadas diretamente no AWS Cognito** (`us-east-1_02yJNx6xh`), gerando tokens JWT reais para testar todos os módulos, permissões e o chat com memória:

| Perfil / Grupo Cognito | E-mail de Login | Senha | O que testar com esta conta |
| :--- | :--- | :--- | :--- |
| **Gestor PROAE** (`PROAE`) | `proae.teste@ufersa.edu.br` | `Teste@2026` | Visão multi-campi, cadastro de novos quartos, alocação de suplentes, campanhas de recadastramento, auditoria, criação real de membros no Cognito, Perfil S3/DynamoDB e Chat IA. |
| **Avaliador / Professor** (`PROAE`) | `avaliador.teste@ufersa.edu.br` | `Teste@2026` | Conta dedicada para o professor testar livremente todas as funcionalidades administrativas, persistência e memória isolada no Chat IA. |
| **Gestor COAE** (`COAE`) | `coae.mossoro@ufersa.edu.br` | `Teste@2026` | Escopo restrito ao Campus Mossoró: confirmação de posse física, despacho/mudança de status de demandas e monitoramento acadêmico. |
| **Morador Ativo** (`MORADOR`) | `thyago.fernandes@alunos.ufersa.edu.br` | `Teste@2026` | Portal do Morador (Quarto 101), abertura de solicitações de manutenção 24h, recadastramento semestral, upload de foto no `/profile` e Chat IA contextualizado com dados da vaga. |
| **Moradora Convocada** (`MORADOR`) | `juliana.rocha@alunos.ufersa.edu.br` | `Teste@2026` | Fluxo de recém-convocada (*Aguardando Posse* e *Recadastramento Pendente*), ideal para demonstrar transição de posse junto ao perfil Gestor. |
