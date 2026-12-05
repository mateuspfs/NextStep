# NextStep — Plataforma Corporativa de Gestão do Conhecimento

Plataforma web corporativa de **Gestão do Conhecimento, Treinamento Contínuo, Gamificação e People Analytics Assistido por IA**, desenvolvida como projeto de TCC da **Fatec Praia Grande**.

O ecossistema é estruturado com separação estrita entre o **Portal do Colaborador** (`/login`) e o **Portal Administrativo** (`/admin/login`), unindo processos operacionais, base de conhecimento colaborativa, fórum técnico, atividades interativas multi-modalidade, inteligência artificial (Google Gemini com fallback resiliente) e gamificação completa.

> 📘 **Documentação Técnica Detalhada:** Para a especificação completa de arquitetura, lista de Requisitos Funcionais (`RF01–RF26`), Diagrama de Atores, Diagrama de Classes, MER completo das 29 tabelas PostgreSQL e arquitetura detalhada da integração de IA + Fallback em 3 níveis, consulte **[DOCUMENTACAO_TECNICA_NEXTSTEP.md](./DOCUMENTACAO_TECNICA_NEXTSTEP.md)**.

---

## Principais Funcionalidades

- **Dashboard Corporativo Sincronizado:** Exibe o Processo em Destaque e os 5 Principais Processos configurados pelo Admin (`DashboardConfigs`), além de KPIs, atividades recentes e progresso do colaborador.
- **Central de Processos e Revisões:** Processos operacionais com fluxo de homologação (`Pending → Approved/Rejected`), checklist interativo de etapas e envio de **Revisão de Processo (`+25 NexP`)** sujeita à aprovação administrativa.
- **Base de Conhecimento & Erros Conhecidos:** Repositório colaborativo com busca e filtros por tipo (`Estudo de Caso`, `Artigo`, `Erro Comum`) e categoria, além da Central de **Erros Conhecidos** com causa, severidade, solução e passo a passo de correção.
- **Fórum de Dúvidas e Incidentes:** Tópicos técnicos, respostas com suporte a mídia/prints, votação única por usuário, marcação de **Solução Recomendada**, promoção para Erro Conhecido e proteção anti-duplicação.
- **Atividades e Treinamento (5 Modalidades + Misto):** Criação manual ou por IA, execução e correção automática para:
  - **Múltipla Escolha (`mc`)**
  - **Verdadeiro ou Falso (`tf`)**
  - **Perguntas Abertas / Dissertativas (`open`)**
  - **Preencher Lacunas (`fill`)** com banco de palavras
  - **Arrastar e Soltar (`drag`)** com ordenação interativa de etapas
  - **Misto (`Misto (Múltiplos Tipos)`)** combinando vários tipos na mesma atividade
- **Inteligência Artificial (Google Gemini + Fallback em 3 Níveis):**
  - Geração automática de atividades (6 modos) a partir de Processos ou Artigos da Base de Conhecimento.
  - **Insight Pedagógico Individual** por tentativa (baseado no histórico completo salvo em `LearningLogs`).
  - **Insight Completo 360° do Colaborador** (últimas 5 atividades, ranking, streak, frequência em 30 dias, Fórum e publicações) e **Insight de Equipe**.
  - **Atividade de Reforço Dirigido por IA**, gerando novas questões reformuladas focadas nos erros cometidos e vinculando automaticamente ao colaborador.
  - **Gerador de SQL de Emblemas por IA**, traduzindo regras de negócio em linguagem natural para consultas `SELECT` PostgreSQL prontas para o Worker.
- **Gamificação Completa, Emblemas Automáticos e Loja NexP:**
  - **NexPoints & XP**, **Ranking Corporativo (`/ranking`)** e **Ofensiva (Streaks)**.
  - **Motor Agendado de Emblemas (`BadgeSchedulerWorker`):** `BackgroundService` que executa a cada **30 segundos** as queries SQL configuradas nos emblemas ativos, concedendo conquistas e notificando o colaborador em tempo real (`BadgeUnlockModal`).
  - **Loja NexP persistida em PostgreSQL:** Catálogo de recompensas (`StoreProducts`) e solicitações de resgate (`StoreRedemptions`) com validação de saldo, controle de estoque e aprovação administrativa.
- **Governança Administrativa e Notificações:**
  - **Visão Geral Administrativa** com KPIs, Fila de Aprovação unificada e **Status do Ecossistema** em tempo real (PostgreSQL + status/modelo da IA).
  - **Painel de Solicitações Unificado** (Processos, Revisões, Conteúdos, NexPoints de Atividades e Resgates da Loja) com motivo obrigatório em reprovações.
  - **Central de Notificações** persistida em `NotificationReads` e aba **Minhas Submissões** no perfil do colaborador.

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Back-end API** | `.NET 10`, ASP.NET Core Web API, Clean Architecture (4 projetos), JWT Bearer Auth, BCrypt (`PasswordService`), `BackgroundService` (`BadgeSchedulerWorker`) |
| **Banco de Dados & ORM** | **PostgreSQL**, Entity Framework Core (`Npgsql.EntityFrameworkCore.PostgreSQL`), Migrations automáticas (`MigrateAsync`) e `DbSeeder` corporativo |
| **Inteligência Artificial** | **Google Gemini API** (`v1beta/interactions` + fallback `v1beta/models/{model}:generateContent`), modelo padrão `gemini-3.8-flash`, cadeia multi-modelo e fallback determinístico local |
| **Front-end Web** | **React 18**, **TypeScript**, **Vite 5**, **Tailwind CSS 3**, React Router v6, Lucide Icons |
| **Deploy & Infraestrutura** | **Docker** (`api/Dockerfile`), **Render** (`render.yaml` com API + PostgreSQL), Terraform (`infra/` — referência AWS EC2/RDS/S3) |

---

## Arquitetura do Projeto

```mermaid
flowchart LR
    FE["Frontend SPA<br/>React 18 + TS + Vite"] -->|HTTPS / REST + JWT| API["NextStep.API<br/>16 Controllers + Workers"]
    API --> APP["NextStep.Application<br/>DTOs & Interfaces"]
    API --> INFRA["NextStep.Infrastructure<br/>EF Core, Services, Repositories"]
    INFRA --> DOM["NextStep.Domain<br/>29 Entidades & Enums"]
    INFRA --> PG[("PostgreSQL")]
    INFRA -->|Interactions API + Fallback| GEMINI["Google Gemini API"]
```

### Estrutura de Diretórios

```text
NextStep -TCC/
├── api/                                  # Back-end .NET 10 (Clean Architecture)
│   ├── Dockerfile                        # Container de produção da API (porta 8080)
│   ├── NextStep.sln
│   ├── NextStep.Domain/                  # 29 entidades de domínio e enums
│   ├── NextStep.Application/             # DTOs e interfaces de serviços/repositórios
│   ├── NextStep.Infrastructure/          # NextStepDbContext, Migrations, Seeders, Repositories e Services (incl. GeminiAiService)
│   └── NextStep.API/                     # Program.cs, 16 Controllers REST, BadgeSchedulerWorker e DesignTimeDbContextFactory
├── frontend/                             # Front-end React 18 + TypeScript + Vite + Tailwind CSS
│   └── src/
│       ├── components/                   # Layout, Header, Sidebar, ProtectedRoute, UI e componentes Admin
│       ├── contexts/                     # AuthContext e UserContext (polling 5s + BadgeUnlockModal)
│       ├── pages/                        # Telas do Colaborador e pages/admin/ (Governança ADM)
│       ├── services/                     # api.ts (cliente HTTP tipado com auto-logout em 401)
│       └── utils/                        # nexpStore.ts, mediaUtils.ts, toast.ts
├── infra/                                # Infraestrutura como Código (Terraform — referência AWS)
├── docs/                                 # Documentos de kick-off, pré-projeto e protótipos de tela
├── .github/workflows/                    # Esqueleto de pipelines CI/CD (disparo manual)
├── render.yaml                           # Blueprint de deploy (Render Web Service + PostgreSQL)
└── DOCUMENTACAO_TECNICA_NEXTSTEP.md      # Documentação técnica completa (RFs, UML, MER e IA)
```

---

## Como Executar Localmente

### Pré-requisitos

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js 18+](https://nodejs.org/) e `npm`
- [PostgreSQL 15+](https://www.postgresql.org/download/) (local ou serviço gerenciado como Neon/Render/Supabase)
- [Docker](https://www.docker.com/products/docker-desktop) *(opcional)*

### 1. Back-end (`.NET 10 API`)

1. **Restaure os pacotes:**
   ```bash
   cd api
   dotnet restore
   ```

2. **Configure a conexão com o PostgreSQL:**
   Defina a variável de ambiente `DATABASE_URL` (aceita formato URI `postgres://user:pass@host:5432/nextstep` ou padrão Npgsql) ou ajuste `ConnectionStrings:DefaultConnection` em `api/NextStep.API/appsettings.Development.json`:
   ```powershell
   # Windows (PowerShell)
   $env:DATABASE_URL="Host=localhost;Port=5432;Database=nextstep;Username=postgres;Password=postgres;"
   ```
   ```bash
   # Linux / macOS
   export DATABASE_URL="Host=localhost;Port=5432;Database=nextstep;Username=postgres;Password=postgres;"
   ```

3. **Configure a IA (opcional):**
   Se quiser usar o Google Gemini em tempo real, defina `GEMINI_API_KEY`. **Caso não configure**, a plataforma opera normalmente em **Modo Fallback** determinístico sem erros:
   ```powershell
   $env:GEMINI_API_KEY="sua-chave-gemini"
   ```

4. **Execute a API:**
   ```bash
   dotnet run --project NextStep.API
   ```
   - Na inicialização (`Program.cs`), a API aplica automaticamente as migrations pendentes (`MigrateAsync`) e executa o `DbSeeder.SeedDataOnlyAsync` populando categorias, usuários, processos, conteúdos, atividades, fórum, emblemas, loja e métricas iniciais.
   - A API ficará disponível em **`http://localhost:5001`** e **`https://localhost:5002`**.
   - Verifique a saúde do banco e o status da IA em: `GET http://localhost:5001/api/health`.

> **Migrations manuais (EF Core CLI):**
> ```bash
> dotnet ef migrations add NomeDaMigration --project NextStep.Infrastructure --startup-project NextStep.API
> dotnet ef database update --project NextStep.Infrastructure --startup-project NextStep.API
> ```

### 2. Front-end (`React + Vite`)

Em outro terminal, a partir da raiz do projeto:

```bash
cd frontend
npm install
npm run dev
```

- O front-end estará disponível em **`http://localhost:3000`** (com proxy automático de `/api` para `http://localhost:5001`).
- **Portal do Colaborador:** `http://localhost:3000/login`
- **Portal Administrativo:** `http://localhost:3000/admin/login`

---

## Variáveis de Ambiente

| Variável | Onde | Obrigatória | Descrição |
| :--- | :--- | :---: | :--- |
| `DATABASE_URL` ou `ConnectionStrings__DefaultConnection` | API | Sim | String de conexão PostgreSQL (suporta URI `postgres://` com SSL automático fora de localhost). |
| `JwtSettings__SecretKey` | API | Sim (Prod) | Chave simétrica HMAC-SHA256 para assinatura JWT (mínimo 32 bytes). |
| `JwtSettings__Issuer` / `Audience` / `ExpiryMinutes` | API | Opcional | Padrões: `NextStep`, `NextStep` e `60` minutos. |
| `GEMINI_API_KEY` (ou `Gemini__ApiKey`) | API | Recomendada | Chave da Google Gemini API. Se omitida, ativa automaticamente o **Modo Fallback** local. |
| `GEMINI_MODEL` (ou `Gemini__Model`) | API | Opcional | Modelo primário do Gemini (padrão no código: `gemini-3.8-flash`). |
| `ADMIN_RECOVERY_KEY` | API | Recomendada | Chave secreta usada em `POST /api/auth/admin-recovery` para recuperação emergencial de senha de administradores. |
| `VITE_API_URL` | Frontend | Sim (Build Prod) | URL pública da API (ex.: `https://nextstep-tcc.onrender.com/api`). |

---

## Integração de IA e Arquitetura de Fallback

A integração com o **Google Gemini** (`GeminiAiService`) foi projetada para **100% de disponibilidade operacional**, operando em **3 níveis sucessivos de fallback**:

1. **Nível 1 — Gemini Interactions API (`POST /v1beta/interactions`):** Usa `Api-Revision: 2026-05-20`, `store = false`, JSON Schema estrito para atividades e percorre uma cadeia de **7 modelos** (`GEMINI_MODEL`, `gemini-3.5-flash-lite`, `gemini-3.7-flash`, `gemini-3.6-flash`, `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-flash-lite-latest`), com retry automático de `1200ms` em erros transitórios (`503` / `429`).
2. **Nível 2 — Fallback `generateContent` (`POST /v1beta/models/{model}:generateContent`):** Se todos os modelos falharem na Interactions API, percorre automaticamente a mesma cadeia via endpoint clássico (`temperature = 0.4`, `responseMimeType = "application/json"` quando aplicável).
3. **Nível 3 — Fallback Determinístico Local (`usedGemini = false`):** Se a chave não estiver configurada ou a API externa estiver indisponível, o backend gera questões estruturadas (incluindo modo Misto), insights individuais/360° com dados reais do PostgreSQL e templates SQL válidos para emblemas sem interromper nenhum fluxo.

O status atual da IA (`Online` ou `Modo Fallback`) e o modelo ativo são monitorados em tempo real via `GET /api/health` e exibidos no painel **Visão Geral Administrativa**.

---

## Endpoints Principais da API

| Grupo | Rotas Principais | Acesso |
| :--- | :--- | :--- |
| **Saúde & Observabilidade** | `GET /api/health` (PostgreSQL + status/modelo da IA) | Público |
| **Autenticação** | `POST /api/auth/login`, `POST /api/auth/admin-login`, `POST /api/auth/register`, `POST /api/auth/admin-recovery`, troca/reset de senha | Público / Auth |
| **Processos & Home** | `GET/POST/PUT/DELETE /api/processes`, aprovação/reprovação, revisão (`+25 NexP`), `GET/PUT /api/processes/dashboard-config` | Auth / Admin |
| **Base de Conhecimento** | `GET/POST/PUT/DELETE /api/casestudies`, `/api/contents`, aprovação/reprovação (`+50 NexP`) | Auth / Autor / Admin |
| **Fórum & Erros Conhecidos** | `GET/POST /api/forum`, comentários, votos, solução recomendada, `GET/POST/PUT/DELETE /api/forum/known-errors` | Auth / Autor / Admin |
| **Atividades & IA** | `GET/POST/DELETE /api/quizzes`, `POST /api/quizzes/generate-ai`, `POST /api/quizzes/generate-insight`, `POST /api/quizzes/generate-user-profile-insight/{userId}`, atribuição e métricas | Auth / Admin |
| **Gamificação & Emblemas** | `GET/POST/PUT/DELETE /api/badges`, `POST /api/badges/generate-sql`, execução manual do Worker, `GET /api/ranks/leaderboard`, `GET /api/stats/user/{userId}` | Auth / Admin |
| **Loja NexP** | `GET/POST/PUT/DELETE /api/store/products`, `POST /api/store/redemptions`, aprovação/reprovação de resgates | Auth / Admin |
| **Notificações & Usuários** | `GET/POST /api/notifications`, `GET/POST/PUT/DELETE /api/users`, `POST /api/uploads` | Auth / Admin |

---

## Deploy, Docker, Infraestrutura e CI/CD

### Docker (API)

```bash
cd api
docker build -t nextstep-api .
docker run -p 8080:8080 \
  -e "DATABASE_URL=Host=host.docker.internal;Port=5432;Database=nextstep;Username=postgres;Password=postgres;" \
  -e "JwtSettings__SecretKey=sua-chave-secreta-com-32-caracteres-ou-mais" \
  -e "GEMINI_API_KEY=sua-chave-gemini" \
  nextstep-api
```

### Render (`render.yaml`)

O arquivo [render.yaml](./render.yaml) provisiona o banco **PostgreSQL (`nextstep-postgres`)** e o Web Service Docker **`nextstep-api`** na porta `8080`, com health check em `/api/health` e injeção automática de `ConnectionStrings__DefaultConnection` e `JwtSettings__SecretKey`.

### Infraestrutura Terraform (`infra/`) e CI/CD (`.github/workflows/`)

- A pasta `infra/` mantém a definição de Infraestrutura como Código em **Terraform (AWS — VPC, EC2, RDS, S3 e Security Groups)** como referência arquitetural.
- Os workflows do GitHub Actions em `.github/workflows/` (`deploy-api.yml` e `deploy-frontend.yml`) estão **desativados para disparo automático (`push`)** e preservados como esqueleto/referência com `workflow_dispatch` manual.

---

## Segurança e Resiliência

- **Autenticação & Senhas:** JWT Bearer com validação de assinatura, emissor, audiência e expiração (`ClockSkew = TimeSpan.Zero`); senhas armazenadas com **BCrypt**; fluxo de troca obrigatória (`MustChangePassword`) e recuperação emergencial de Admin via `ADMIN_RECOVERY_KEY`.
- **Autorização Estrita (RBAC + Ownership):** Separação de rotas de login (`/login` vs `/admin/login`), `[Authorize(Roles = "Admin")]` nas rotas administrativas e verificação de autoria (`AuthorId == currentUserId`) para edição na Base de Conhecimento e Erros Conhecidos.
- **Proteções de UX e API:** Auto-logout no front-end em respostas `401 Unauthorized`, proteção anti duplo clique (`Button.tsx` + travas `useRef` + deduplicação server-side de comentários no Fórum) e middleware global de exceções em `Program.cs` retornando payload padronizado com `traceId`.

---

## Contribuição e Licença

Projeto acadêmico (TCC) desenvolvido na **Fatec Praia Grande**. Consulte o arquivo [LICENSE](./LICENSE) para mais detalhes.
