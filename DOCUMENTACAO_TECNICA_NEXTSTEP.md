# Documentação Técnica — Plataforma NextStep

> **Versão:** 1.0 (Estado Atual do Código)  
> **Stack:** Backend `.NET 10 (ASP.NET Core Web API + EF Core 10 + PostgreSQL)` | Frontend `React 18 + TypeScript + Vite + Tailwind CSS` | IA `Google Gemini (Interactions API + GenerateContent Fallback)`

---

## Sumário

1. [Visão Geral e Stack Tecnológica](#1-visão-geral-e-stack-tecnológica)
2. [Estrutura Atual do Código](#2-estrutura-atual-do-código)
3. [Requisitos Funcionais (Ferramentas do Sistema)](#3-requisitos-funcionais-ferramentas-do-sistema)
4. [Diagrama de Atores e Casos de Uso](#4-diagrama-de-atores-e-casos-de-uso)
5. [Estrutura de Classes](#5-estrutura-de-classes)
6. [Diagramação do Banco de Dados (MER / PostgreSQL)](#6-diagramação-do-banco-de-dados-mer--postgresql)
7. [Integração com Inteligência Artificial (Google Gemini) e Arquitetura de Fallback](#7-integração-com-inteligência-artificial-google-gemini-e-arquitetura-de-fallback)
8. [Segurança, Variáveis de Ambiente e Operação](#8-segurança-variáveis-de-ambiente-e-operação)

---

## 1. Visão Geral e Stack Tecnológica

A plataforma **NextStep** é um ecossistema corporativo de **Gestão do Conhecimento, Treinamento Contínuo, Gamificação e People Analytics Assistido por IA**, estruturado com separação estrita entre o **Portal do Colaborador (Usuário Comum)** e o **Portal Administrativo (Admin)**.

| Camada | Tecnologias e Bibliotecas |
| :--- | :--- |
| **Backend API** | .NET 10, ASP.NET Core Web API, Clean Architecture (4 projetos), JWT Bearer Auth, BCrypt (`PasswordService`), `BackgroundService` (`BadgeSchedulerWorker`) |
| **Persistência / ORM** | PostgreSQL, Entity Framework Core 10 (`Npgsql.EntityFrameworkCore.PostgreSQL`), Migrations versionadas (`MigrateAsync`), `DbSeeder` corporativo |
| **Inteligência Artificial** | Google Gemini API (`v1beta/interactions` + fallback `v1beta/models/{model}:generateContent`), modelo primário `gemini-3.8-flash` com cadeia de fallback multi-modelo e fallback determinístico local |
| **Frontend Web** | React 18, TypeScript, Vite 5, Tailwind CSS, React Router v6, Lucide Icons, CKEditor / `DescriptionField` com suporte a mídia |
| **Infraestrutura / Deploy** | Docker (`api/Dockerfile`), Render (API + PostgreSQL), variáveis de ambiente seguras |

---

## 2. Estrutura Atual do Código

### 2.1 Visão Arquitetural em Camadas (Clean Architecture)

```mermaid
flowchart TB
    FE["Frontend SPA<br/>React + TypeScript + Vite"] -->|HTTPS / REST + JWT| API["NextStep.API<br/>Controllers, Workers, Middlewares, Program.cs"]
    API --> APP["NextStep.Application<br/>DTOs, Interfaces de Serviços e Repositórios"]
    API --> INFRA["NextStep.Infrastructure<br/>NextStepDbContext, Migrations, Repositories, Services, DbSeeder"]
    INFRA --> APP
    INFRA --> DOM["NextStep.Domain<br/>29 Entidades de Domínio e Enums"]
    APP --> DOM
    INFRA --> PG[("PostgreSQL")]
    INFRA -->|HTTPS| GEMINI["Google Gemini API"]
```

### 2.2 Árvore de Diretórios — Backend (`api/`)

```text
api/
├── NextStep.sln
├── Dockerfile
├── NextStep.Domain/
│   └── Entities/                           # 29 entidades de domínio e enums
│       ├── Activity.cs                     # Activity, ActivityType, TechnicalLevel
│       ├── Answer.cs
│       ├── Badge.cs                        # Badge, BadgeRarity
│       ├── Category.cs
│       ├── Content.cs                      # Content, ContentType, ContentStatus
│       ├── Course.cs
│       ├── CourseLesson.cs
│       ├── DashboardConfig.cs              # Destaque e 5 principais processos da Home
│       ├── ForumComment.cs
│       ├── ForumQuestion.cs
│       ├── ForumQuestionVote.cs
│       ├── KnownError.cs                   # Erros conhecidos (com AuthorId)
│       ├── LearningLog.cs                  # Auditoria de tentativas, revisões e aprovações
│       ├── NotificationRead.cs             # Leitura de notificações por usuário
│       ├── Process.cs                      # Process, ProcessStatus
│       ├── Question.cs
│       ├── Quiz.cs                         # Quiz (com Modality)
│       ├── QuizOption.cs                   # QuizOption (com OrderIndex)
│       ├── QuizQuestion.cs                 # QuizQuestion (com QuestionType: mc/tf/open/fill/drag)
│       ├── Rank.cs
│       ├── StoreProduct.cs                 # Produtos da Loja NexP
│       ├── StoreRedemption.cs              # Pedidos de resgate (StoreRedemptionStatus)
│       ├── User.cs                         # User, UserRole, MustChangePassword, PasswordResetRequested
│       ├── UserActivity.cs
│       ├── UserBadge.cs
│       ├── UserCourse.cs
│       ├── UserLessonProgress.cs
│       ├── UserRank.cs
│       └── UserStats.cs
├── NextStep.Application/
│   ├── DTOs/                               # Contratos de entrada/saída (Auth, Badges, Contents, etc.)
│   └── Interfaces/
│       ├── Repositories/                   # IRepository<T>, IUserRepository, IContentRepository, etc.
│       └── Services/                       # IGeminiAiService, IAuthService, IBadgeService, IUserStatsService, etc.
├── NextStep.Infrastructure/
│   ├── Data/
│   │   ├── NextStepDbContext.cs            # Mapeamento Fluent API das 29 tabelas
│   │   └── Seeders/DbSeeder.cs             # Seed corporativo completo e realista
│   ├── Migrations/
│   │   ├── 20261204035946_InitialCreate.cs
│   │   ├── 20261205185013_AddStoreAndKnownErrorAuthor.cs
│   │   ├── 20261205192914_AddQuizTypeColumns.cs
│   │   └── NextStepDbContextModelSnapshot.cs
│   ├── Repositories/                       # 11 repositórios EF Core
│   └── Services/                           # 11 serviços (incluindo GeminiAiService, AuthService, JwtService, BadgeService, etc.)
└── NextStep.API/
    ├── Program.cs                          # DI, JWT, CORS, Global Exception Middleware, MigrateAsync + DbSeeder
    ├── DesignTimeDbContextFactory.cs       # Fábrica para EF Core CLI (migrations)
    ├── Workers/
    │   └── BadgeSchedulerWorker.cs         # BackgroundService (intervalo de 30s) executando queries SQL de emblemas
    └── Controllers/                        # 16 Controllers REST
        ├── AuthController.cs               # Login separado (User/Admin), troca de senha, recuperação Admin
        ├── BadgesController.cs             # CRUD emblemas, worker manual, geração de SQL por IA
        ├── CaseStudiesController.cs        # Conteúdos da Base de Conhecimento (CRUD + aprovação/reprovação)
        ├── CategoriesController.cs         # Taxonomia de categorias
        ├── ContentsController.cs           # Operações de conteúdo
        ├── CoursesController.cs            # Cursos e lições
        ├── ForumController.cs              # Fórum (perguntas, respostas, votos, soluções) + Erros Conhecidos
        ├── HealthController.cs             # Saúde do PostgreSQL + status em tempo real da IA integrada
        ├── NotificationsController.cs      # Central de notificações (persistida em NotificationReads)
        ├── ProcessesController.cs          # Processos, DashboardConfig, Revisão de Processos (+25 NexP)
        ├── QuizzesController.cs            # Atividades (5 tipos + Misto), IA, Insights, 360°, Equipe, Métricas, XP
        ├── RanksController.cs              # Leaderboard / Ranking de NexPoints
        ├── StatsController.cs              # Estatísticas e XP do usuário
        ├── StoreController.cs              # Loja NexP (produtos e resgates com aprovação ADM)
        ├── UploadsController.cs            # Upload de mídias/imagens
        └── UsersController.cs              # Gestão de usuários, reset temporário de senha
```

### 2.3 Árvore de Diretórios — Frontend (`frontend/src/`)

```text
frontend/src/
├── App.tsx                                 # Roteamento SPA (rotas públicas /login, /admin/login + rotas protegidas)
├── contexts/
│   ├── AuthContext.tsx                     # Sessão JWT, usuário atual, login/logout
│   └── UserContext.tsx                     # Stats, NexPoints (polling 5s), emblemas e modal de desbloqueio
├── services/
│   └── api.ts                              # Cliente HTTP tipado (authApi, processesApi, caseStudiesApi, quizzesApi, storeApi, forumApi, badgesApi, notificationsApi, healthApi, etc.)
├── hooks/
│   └── useApi.ts                           # Hook reativo para chamadas assíncronas
├── utils/
│   ├── nexpStore.ts                        # Helpers locais (preferências, categorias de produto, insights salvos, votos)
│   ├── mediaUtils.ts                       # Resolução de URLs de mídia
│   └── toast.ts                            # Notificações toast e diálogos de confirmação
├── components/
│   ├── Layout.tsx, Header.tsx, Sidebar.tsx, ProtectedRoute.tsx
│   ├── ui/                                 # Button (anti duplo clique), Card, Badge, Avatar, DescriptionField, DescriptionRenderer, ImageUploadField, BadgeUnlockModal, etc.
│   └── admin/                              # Componentes administrativos auxiliares
└── pages/
    ├── Login.tsx                           # Login exclusivo do Colaborador Comum (/login)
    ├── AdminLogin.tsx                      # Login exclusivo do Administrador + recuperação emergencial (/admin/login)
    ├── Dashboard.tsx                       # Dashboard principal (Destaque + 5 Principais Processos + Atividades)
    ├── Processes.tsx                       # Central de Processos (checklist interativo + revisão +25 NexP)
    ├── KnowledgeBase.tsx                   # Base de Conhecimento (Estudos de Caso, Artigos, Erros Comuns) + Erros Conhecidos
    ├── SubmitCaseStudy.tsx                 # Submissão de novo conteúdo na Base de Conhecimento
    ├── Forum.tsx                           # Fórum de Dúvidas e Incidentes
    ├── Training.tsx                        # Atividades (Player das 5 modalidades + Misto, Gerador IA e Criador Manual Multi-Tipo)
    ├── NexP.tsx                            # Loja NexP (usuário: resgates / admin: gestão de catálogo e pedidos)
    ├── Ranking.tsx                         # Ranking dedicado de colaboradores por NexPoints
    ├── Profile.tsx                         # Perfil, Conquistas, Minhas Submissões (com motivos de reprovação) e Conta
    ├── AdminPanel.tsx                      # Visão Geral Administrativa (KPIs, Fila de Aprovação unificada, Status do Ecossistema + IA)
    └── admin/
        ├── ApprovalsManagement.tsx         # Painel de Solicitações unificado (Pendentes, Aprovados, Reprovados com motivo)
        ├── UsersManagement.tsx             # Gestão de Colaboradores, Detalhes, Insights IA (Individual, 360° e Equipe) e Reforço
        ├── BadgesManagement.tsx            # Gestão de Emblemas + Editor SQL + Gerador de Query SQL por IA
        └── CategoriesManagement.tsx        # Gestão de Categorias
```

---

## 3. Requisitos Funcionais (Ferramentas do Sistema)

### 3.1 Autenticação, Acesso e Segurança

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF01** | **Login separado por perfil:** Colaboradores autenticam-se em `/login` (`POST /api/auth/login`) e Administradores exclusivamente em `/admin/login` (`POST /api/auth/admin-login`), bloqueando acesso cruzado. | Colaborador, Admin | `AuthController.cs`, `Login.tsx`, `AdminLogin.tsx` |
| **RF02** | **Solicitação de redefinição de senha (Colaborador):** Colaborador pode solicitar reset de senha; o Admin gera uma senha temporária e o sistema ativa `MustChangePassword = true`, notificando o colaborador para trocar sua senha. | Colaborador, Admin | `AuthController.cs`, `UsersController.cs`, `Profile.tsx` |
| **RF03** | **Recuperação emergencial de senha (Admin):** Administrador pode redefinir sua própria senha na rota `/admin/login` mediante chave secreta de ambiente (`ADMIN_RECOVERY_KEY`) validada no servidor (`POST /api/auth/admin-recovery`). | Admin | `AuthController.cs`, `AdminLogin.tsx` |
| **RF04** | **Controle de permissões baseado em papel e autoria (RBAC + Ownership):** Processos só podem ser editados/excluídos por Admin; itens da Base de Conhecimento e Erros Conhecidos só podem ser editados pelo Admin ou pelo próprio autor (`AuthorId == currentUserId`), e excluídos apenas por Admin. | Colaborador, Admin | `ProcessesController.cs`, `CaseStudiesController.cs`, `ForumController.cs` |

### 3.2 Dashboard e Central de Processos

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF05** | **Dashboard corporativo sincronizado:** Exibe o Processo em Destaque e os 5 Principais Processos configurados pelo Admin e persistidos em PostgreSQL (`DashboardConfigs`), além das últimas atividades e KPIs do colaborador. | Colaborador, Admin | `ProcessesController.cs`, `Dashboard.tsx` |
| **RF06** | **Submissão e homologação de Processos:** Colaboradores submetem processos com etapas (`Status = Pending`); Admin aprova (+50 NexP ao autor) ou reprova com motivo obrigatório. | Colaborador, Admin | `ProcessesController.cs`, `Processes.tsx`, `ApprovalsManagement.tsx` |
| **RF07** | **Checklist interativo e Revisão de Processo (+25 NexP):** Colaborador marca etapas concluídas no processo e pode enviar 1 revisão por processo (`PROCESS_REVIEW_PENDING`), creditando +25 NexP somente após aprovação do Admin. | Colaborador, Admin | `ProcessesController.cs`, `Processes.tsx` |

### 3.3 Base de Conhecimento, Erros Conhecidos e Fórum

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF08** | **Base de Conhecimento Colaborativa:** Publicação, busca, filtro por tipo (`Estudo de Caso`, `Artigo`, `Erro Comum`) e categoria, leitura completa e fluxo de aprovação/reprovação (+50 NexP ao aprovar). | Colaborador, Admin | `CaseStudiesController.cs`, `KnowledgeBase.tsx`, `SubmitCaseStudy.tsx` |
| **RF09** | **Central de Erros Conhecidos:** Cadastro e consulta de erros/avisos críticos com causa, solução e passo a passo de correção, podendo ser vinculados a discussões do Fórum. | Colaborador, Admin | `ForumController.cs`, `KnowledgeBase.tsx` |
| **RF10** | **Fórum de Dúvidas e Incidentes:** Criação de tópicos, respostas técnicas com suporte a mídia/prints, marcação de **Solução Recomendada**, votos/curtidas, classificação como Erro Conhecido e proteção anti-duplicação (frontend + backend). | Colaborador, Admin | `ForumController.cs`, `Forum.tsx` |

### 3.4 Atividades, Treinamento e Modalidades Interativas

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF11** | **Suporte a 5 modalidades + Atividades Mistas:** O sistema cria, renderiza e corrige automaticamente: **Múltipla Escolha (`mc`)**, **Verdadeiro ou Falso (`tf`)**, **Perguntas Abertas / Dissertativas (`open`)**, **Preencher Lacunas com palavra + banco de palavras (`fill`)**, **Arrastar e Soltar com ordenação interativa (`drag`)** e **Misto (`Misto (Múltiplos Tipos)`)** combinando vários tipos na mesma atividade. | Colaborador, Admin | `QuizzesController.cs`, `Training.tsx` |
| **RF12** | **Criação manual multi-tipo e mista:** Admin cria atividades manualmente escolhendo o tipo individual de cada questão, gabaritos, distratores, lacunas (`__________`) ou sequência ordenada de etapas. | Admin | `QuizzesController.cs`, `Training.tsx` |
| **RF13** | **Vinculação em massa, métricas e exclusão em massa:** Admin vincula colaboradores a atividades, audita métricas detalhadas (taxa de aprovação, média, tentativas) e exclui atividades individualmente ou em lote. | Admin | `QuizzesController.cs`, `Training.tsx` |
| **RF14** | **Correção automática e aprovação de NexPoints:** Ao concluir uma atividade, o sistema corrige cada questão conforme seu tipo, salva o `qaList` completo em `LearningLogs` e envia os NexPoints ganhos (`QUIZ_XP_PENDING`) para validação do Admin. | Colaborador, Admin | `QuizzesController.cs`, `Training.tsx`, `ApprovalsManagement.tsx` |

### 3.5 Inteligência Artificial (Google Gemini)

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF15** | **Geração automática de atividades por IA:** A partir de qualquer documento da Base de Conhecimento ou Processo, o Admin gera automaticamente questões via Gemini em qualquer das 5 modalidades ou em modo **Misto**. | Admin, Gemini IA | `QuizzesController.cs`, `GeminiAiService.cs`, `Training.tsx` |
| **RF16** | **Insight pedagógico individual (por atividade):** Busca automaticamente no banco (`LearningLogs`) as perguntas, respostas e erros do colaborador e gera diagnóstico estruturado em 3 blocos (Pontos Fortes, Lacunas e Plano de Reforço). | Admin, Gemini IA | `QuizzesController.cs`, `GeminiAiService.cs`, `UsersManagement.tsx` |
| **RF17** | **Insight Completo 360° do Colaborador:** Consolida as **5 últimas atividades respondidas**, posição no ranking, ofensiva, frequência nos últimos 30 dias, colaboração no Fórum e publicações, gerando relatório executivo 360° salvo na aba Insights. | Admin, Gemini IA | `QuizzesController.cs`, `GeminiAiService.cs`, `UsersManagement.tsx` |
| **RF18** | **Insight de Equipe / Grupo:** Analisa desempenho agregado de toda a equipe ou de um grupo selecionado de colaboradores, destacando lacunas recorrentes. | Admin, Gemini IA | `QuizzesController.cs`, `UsersManagement.tsx` |
| **RF19** | **Atividade de Reforço Dirigido por IA:** A partir de qualquer Insight (individual, 360° ou de equipe), gera via Gemini **novas questões reformuladas** focadas exatamente nas questões erradas (mantendo a modalidade) e vincula automaticamente ao(s) colaborador(es) alvo. | Admin, Gemini IA | `QuizzesController.cs`, `UsersManagement.tsx` |
| **RF20** | **Geração de Query SQL de Emblemas por IA:** A partir do nome e da regra descrita em linguagem natural, a IA recebe o schema completo do banco PostgreSQL e gera a consulta `SELECT u."Id"` pronta para o Worker de emblemas. | Admin, Gemini IA | `BadgesController.cs`, `GeminiAiService.cs`, `BadgesManagement.tsx` |

### 3.6 Gamificação, Emblemas, Ranking e Loja NexP

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF21** | **Motor agendado de Emblemas (Worker SQL):** `BadgeSchedulerWorker` executa a cada 30s (ou sob demanda pelo Admin) a query SQL configurada em cada emblema (`Criteria`), atribuindo conquistas automaticamente sem depender de campo fixo de pontos. | Worker, Admin, Colaborador | `BadgeSchedulerWorker.cs`, `BadgesController.cs`, `BadgesManagement.tsx` |
| **RF22** | **Ranking Corporativo (`/ranking`):** Exibe a classificação dos colaboradores comuns ordenada por NexPoints/XP com destaque para o Top 3 e posição atual do usuário logado. | Colaborador, Admin | `RanksController.cs`, `Ranking.tsx` |
| **RF23** | **Loja NexP persistida em PostgreSQL:** Admin gerencia catálogo de benefícios (`StoreProducts`); Colaboradores solicitam resgates (`StoreRedemptions`, limite de 1 pendente por vez e validação de saldo); Admin aprova (debitando NexPoints e estoque) ou reprova com motivo. | Colaborador, Admin | `StoreController.cs`, `NexP.tsx`, `ApprovalsManagement.tsx` |

### 3.7 Governança Administrativa, Notificações e Observabilidade

| ID | Requisito Funcional | Atores | Implementação |
| :--- | :--- | :--- | :--- |
| **RF24** | **Visão Geral Administrativa:** Exibe KPIs gerais, **Fila de Aprovação unificada** (somando Processos, Revisões, Conteúdos, NexPoints de Atividades e Resgates da Loja) e **Status do Ecossistema** (PostgreSQL + status e modelo da IA integrada). | Admin | `HealthController.cs`, `AdminPanel.tsx` |
| **RF25** | **Painel de Solicitações unificado:** Centraliza Pendentes, Aprovados e Reprovados de todos os tipos com busca, paginação, motivo obrigatório na reprovação e exibição do motivo tanto no card quanto no modal. | Admin | `ApprovalsManagement.tsx` |
| **RF26** | **Minhas Submissões e Central de Notificações:** Colaborador acompanha todas as suas submissões (Conteúdos, Processos, Revisões e Resgates) com status e motivo de reprovação em `/profile?tab=submissions`, além de sino de notificações em tempo real (polling 5s, leitura persistida em `NotificationReads`, fuso `America/Sao_Paulo`). | Colaborador | `NotificationsController.cs`, `Profile.tsx`, `Header.tsx` |

---

## 4. Diagrama de Atores e Casos de Uso

```mermaid
flowchart LR
    subgraph Atores
        COLAB(["👤 Colaborador Comum"])
        ADMIN(["🛡️ Administrador"])
        WORKER(["⚙️ BadgeSchedulerWorker<br/>(Cron 30s)"])
        GEMINI(["✨ Google Gemini IA<br/>(API Externa)"])
    end

    subgraph "Módulos NextStep"
        AUTH["Autenticação & Perfil<br/>(/login, /admin/login, /profile)"]
        PROC["Central de Processos<br/>& Checklists (+25 NexP)"]
        KB["Base de Conhecimento<br/>& Erros Conhecidos"]
        FORUM["Fórum de Dúvidas<br/>& Soluções"]
        TRAIN["Atividades & Quizzes<br/>(5 Tipos + Misto)"]
        AI_MOD["Motor de IA<br/>(Quizzes, Insights, 360°, SQL)"]
        GAMIF["Gamificação<br/>(Ranking, Emblemas, Loja NexP)"]
        GOV["Governança ADM<br/>(Aprovações, Usuários, Health)"]
    end

    COLAB --> AUTH
    COLAB --> PROC
    COLAB --> KB
    COLAB --> FORUM
    COLAB --> TRAIN
    COLAB --> GAMIF

    ADMIN --> AUTH
    ADMIN --> PROC
    ADMIN --> KB
    ADMIN --> FORUM
    ADMIN --> TRAIN
    ADMIN --> AI_MOD
    ADMIN --> GAMIF
    ADMIN --> GOV

    AI_MOD <-->|Prompts JSON / Texto + Fallback| GEMINI
    WORKER -->|Executa SQL Criteria| GAMIF
```

---

## 5. Estrutura de Classes

### 5.1 Diagrama de Classes — Domínio, Serviços e Controllers Principais

```mermaid
classDiagram
    class User {
        +Guid Id
        +string FullName
        +string Email
        +string PasswordHash
        +string? PhotoUrl
        +UserRole Role
        +int NexPoints
        +bool MustChangePassword
        +bool PasswordResetRequested
        +DateTime CreatedAt
    }

    class UserStats {
        +Guid Id
        +Guid UserId
        +int TotalXp
        +int ActivitiesCompleted
        +int CurrentStreak
        +int LongestStreak
        +DateTime LastActivityDate
    }

    class Process {
        +Guid Id
        +string Title
        +string Subtitle
        +string Description
        +Guid CategoryId
        +Guid AuthorId
        +ProcessStatus Status
        +string? RejectionReason
        +DateTime CreatedAt
        +DateTime UpdatedAt
    }

    class Content {
        +Guid Id
        +string Title
        +string Subtitle
        +string Description
        +ContentType Type
        +Guid CategoryId
        +Guid AuthorId
        +string? ImageUrl
        +ContentStatus Status
        +string? RejectionReason
        +DateTime CreatedAt
    }

    class Activity {
        +Guid Id
        +string Title
        +string Description
        +ActivityType Type
        +int XpAmount
        +TechnicalLevel Level
        +Guid? ProcessId
        +Guid? ContentId
        +Guid AuthorId
    }

    class Quiz {
        +Guid Id
        +string Title
        +string? Description
        +string Modality
        +Guid ActivityId
        +DateTime CreatedAt
    }

    class QuizQuestion {
        +Guid Id
        +string QuestionText
        +string QuestionType
        +Guid QuizId
        +DateTime CreatedAt
    }

    class QuizOption {
        +Guid Id
        +string OptionText
        +bool IsCorrect
        +int OrderIndex
        +Guid QuizQuestionId
    }

    class UserActivity {
        +Guid Id
        +Guid UserId
        +Guid ActivityId
        +int Score
        +bool Completed
        +DateTime AssignedAt
        +DateTime? CompletedAt
    }

    class LearningLog {
        +Guid Id
        +Guid UserId
        +string Action
        +string? Details
        +DateTime CreatedAt
    }

    class Badge {
        +Guid Id
        +string Name
        +string Description
        +string IconUrl
        +BadgeRarity Rarity
        +int RequiredPoints
        +string? Criteria
        +bool IsActive
    }

    class UserBadge {
        +Guid Id
        +Guid UserId
        +Guid BadgeId
        +DateTime EarnedAt
        +bool IsDisplayed
    }

    class StoreProduct {
        +Guid Id
        +string Title
        +string Description
        +int Cost
        +string ImageUrl
        +string Category
        +int Stock
        +bool IsActive
    }

    class StoreRedemption {
        +Guid Id
        +Guid? ProductId
        +string ProductTitle
        +int Cost
        +Guid UserId
        +StoreRedemptionStatus Status
        +string? RejectionReason
        +DateTime CreatedAt
    }

    class ForumQuestion {
        +Guid Id
        +string Title
        +string Description
        +string Author
        +Guid? AuthorId
        +string Tag
        +int Votes
        +int Views
        +bool HasBestAnswer
        +bool IsKnownError
    }

    class ForumComment {
        +Guid Id
        +Guid ForumQuestionId
        +string Author
        +Guid? AuthorId
        +string Content
        +int Votes
        +bool IsSolution
    }

    class KnownError {
        +Guid Id
        +string Title
        +string Description
        +string Type
        +string Category
        +string Severity
        +string Solution
        +string StepsToFixJson
        +string Source
        +Guid? RelatedForumId
        +Guid? AuthorId
    }

    class DashboardConfig {
        +int Id
        +string? FeaturedProcessId
        +string? MainProcessIdsJson
        +DateTime UpdatedAt
    }

    class NotificationRead {
        +Guid Id
        +Guid UserId
        +string NotificationId
        +bool IsRead
        +DateTime ReadAt
    }

    User "1" -- "0..1" UserStats
    User "1" -- "*" Process
    User "1" -- "*" Content
    User "1" -- "*" UserActivity
    User "1" -- "*" LearningLog
    User "1" -- "*" UserBadge
    User "1" -- "*" StoreRedemption
    User "1" -- "*" NotificationRead
    Badge "1" -- "*" UserBadge
    Activity "1" -- "0..*" Quiz
    Activity "1" -- "*" UserActivity
    Quiz "1" -- "*" QuizQuestion
    QuizQuestion "1" -- "*" QuizOption
    StoreProduct "0..1" -- "*" StoreRedemption
    ForumQuestion "1" -- "*" ForumComment
    ForumQuestion "1" -- "*" ForumQuestionVote
    Category "1" -- "*" Process
    Category "1" -- "*" Content
    Category "1" -- "*" Course
    Activity "1" -- "*" Question
    Question "1" -- "*" Answer
    Course "1" -- "*" CourseLesson
    Course "1" -- "*" UserCourse
    UserCourse "1" -- "*" UserLessonProgress
    Rank "1" -- "*" UserRank
    User "1" -- "*" UserRank
    User "1" -- "*" UserCourse
```

### 5.1.1 Entidades Complementares e Enumerações de Domínio

| Entidade / Enum | Campos / Valores | Papel no Domínio |
| :--- | :--- | :--- |
| `Category` | `Id`, `Name` (único), `Description`, `CreatedAt` | Taxonomia única compartilhada por Processos, Conteúdos e Cursos. |
| `Question` / `Answer` | `Question(Id, Text, ActivityId)` / `Answer(Id, Text, IsCorrect, QuestionId)` | Suporte a questões/respostas vinculadas diretamente à entidade `Activity`. |
| `Course` / `CourseLesson` / `UserCourse` / `UserLessonProgress` | `Course(Id, Title, Description, ThumbnailUrl, Level, CategoryId, AuthorId)` + lições e progresso por matrícula | Estrutura de trilhas de cursos e acompanhamento de progresso por lição. |
| `Rank` / `UserRank` | `Rank(Id, Name, Description, IconUrl, Color, MinXp, MaxXp)` / `UserRank(Id, UserId, RankId, AchievedAt)` | Faixas de classificação e histórico de evolução de patente dos colaboradores. |
| `ForumQuestionVote` | `Id`, `ForumQuestionId`, `UserId`, `CreatedAt` | Controle de voto único por usuário em cada tópico do Fórum. |
| `UserRole` | `Common = 0`, `Admin = 1` | Segregação estrita de acesso e endpoints de login. |
| `ProcessStatus` / `ContentStatus` / `StoreRedemptionStatus` | `Pending = 0`, `Approved = 1`, `Rejected = 2` | Máquina de estados dos fluxos de homologação administrativa. |
| `ContentType` | `CaseStudy = 0`, `Article = 1`, `CommonError = 2` | Classificação dos itens da Base de Conhecimento. |
| `ActivityType` / `TechnicalLevel` | `Quiz = 0, OpenQuestion = 1` / `Beginner = 0, Intermediate = 1, Advanced = 2` | Metadados pedagógicos das atividades de treinamento. |
| `BadgeRarity` | `Comum = 0`, `Raro = 1`, `Epico = 2`, `Lendario = 3` | Raridade visual e hierarquia dos emblemas. |

### 5.1.2 Arquitetura de Classes — Camadas de Aplicação, Serviços e Repositórios

```mermaid
classDiagram
    class IRepository~T~ {
        <<interface>>
        +GetByIdAsync(Guid id) Task~T?~
        +GetAllAsync() Task~IEnumerable~T~~
        +AddAsync(T entity) Task~T~
        +UpdateAsync(T entity) Task
        +DeleteAsync(Guid id) Task
    }

    class Repository~T~ {
        #NextStepDbContext _context
        #DbSet~T~ _dbSet
    }

    class IGeminiAiService {
        <<interface>>
        +bool IsConfigured
        +GenerateQuizQuestionsAsync(...) Task~List~GeneratedQuizQuestionDto~?~
        +GenerateLearningInsightAsync(...) Task~string?~
        +GenerateUserProfileInsightAsync(...) Task~string?~
        +GenerateBadgeSqlAsync(...) Task~string?~
    }

    class GeminiAiService {
        -HttpClient _httpClient
        -string _apiKey
        -string _model
        -CallGeminiAsync(...)
        -CallInteractionsApiAsync(...)
        -CallGenerateContentFallbackAsync(...)
        -ExtractOutputText(string jsonBody)
        -StripMarkdownCodeFences(string text)
    }

    class IBadgeService {
        <<interface>>
        +EvaluateAllBadgesReportsAsync() Task~int~
    }

    class BadgeSchedulerWorker {
        -IServiceScopeFactory _scopeFactory
        -TimeSpan Interval
        #ExecuteAsync(CancellationToken) Task
    }

    IRepository~T~ <|.. Repository~T~
    IGeminiAiService <|.. GeminiAiService
    BadgeSchedulerWorker ..> IBadgeService : executa a cada 30s
```

### 5.2 Serviços de Aplicação / Infraestrutura (`NextStep.Infrastructure.Services`)

| Classe | Interface | Responsabilidade Principal |
| :--- | :--- | :--- |
| `GeminiAiService` | `IGeminiAiService` | Comunicação HTTP com Google Gemini (Interactions API + fallback `generateContent`), geração de questões (6 modalidades), insights individuais/360° e geração de SQL de emblemas. |
| `AuthService` | `IAuthService` | Validação de credenciais, registro e fluxo de autenticação. |
| `JwtService` | `IJwtService` | Geração e assinatura de tokens JWT com claims `NameIdentifier`, `Email`, `Name` e `Role`. |
| `PasswordService` | `IPasswordService` | Hash e verificação segura de senhas com BCrypt. |
| `UserService` | `IUserService` | Gestão de cadastro e atualização de usuários. |
| `UserStatsService` | `IUserStatsService` | Sincronização atômica de `NexPoints`, `TotalXp`, `ActivitiesCompleted` e `Streak`. |
| `BadgeService` | `IBadgeService` | Consulta e concessão de emblemas. |
| `ContentService` | `IContentService` | Fluxo de submissão, aprovação (+50 NexP) e reprovação de conteúdos da Base de Conhecimento. |
| `CourseService` | `ICourseService` | Gestão de cursos e progresso em lições. |
| `RankService` | `IRankService` | Cálculo de ranking/leaderboard por XP/NexPoints. |
| `MediaService` | `IMediaService` | Armazenamento e serviço de uploads de imagens. |
| `BadgeSchedulerWorker` | `BackgroundService` | Job em segundo plano (30s) que executa as queries SQL `Criteria` de cada emblema ativo no PostgreSQL. |

---

## 6. Diagramação do Banco de Dados (MER / PostgreSQL)

### 6.1 Diagrama Entidade-Relacionamento Completo (`NextStepDbContext`)

```mermaid
erDiagram
    Users {
        uuid Id PK
        varchar FullName
        varchar Email UK
        text PasswordHash
        varchar PhotoUrl
        int Role "0=Common, 1=Admin"
        int NexPoints
        boolean MustChangePassword
        boolean PasswordResetRequested
        timestamp CreatedAt
    }

    UserStats {
        uuid Id PK
        uuid UserId FK
        int TotalXp
        int ActivitiesCompleted
        int CurrentStreak
        int LongestStreak
        timestamp LastActivityDate
    }

    Categories {
        uuid Id PK
        varchar Name
        varchar Description
        timestamp CreatedAt
    }

    Processes {
        uuid Id PK
        varchar Title
        varchar Subtitle
        text Description
        uuid CategoryId FK
        uuid AuthorId FK
        int Status "0=Pending, 1=Approved, 2=Rejected"
        text RejectionReason
        timestamp CreatedAt
        timestamp UpdatedAt
    }

    Contents {
        uuid Id PK
        varchar Title
        varchar Subtitle
        text Description
        int Type "0=CaseStudy, 1=Article, 2=CommonError"
        uuid CategoryId FK
        uuid AuthorId FK
        text ImageUrl
        int Status "0=Pending, 1=Approved, 2=Rejected"
        text RejectionReason
        timestamp CreatedAt
        timestamp UpdatedAt
    }

    Activities {
        uuid Id PK
        varchar Title
        text Description
        int Type "0=Quiz, 1=OpenQuestion"
        int XpAmount
        int Level "0=Beginner, 1=Intermediate, 2=Advanced"
        uuid ContentId FK
        uuid ProcessId FK
        uuid AuthorId FK
        timestamp CreatedAt
    }

    Questions {
        uuid Id PK
        text Text
        uuid ActivityId FK
    }

    Answers {
        uuid Id PK
        text Text
        boolean IsCorrect
        uuid QuestionId FK
    }

    Quizzes {
        uuid Id PK
        varchar Title
        text Description
        varchar Modality
        uuid ActivityId FK
        timestamp CreatedAt
    }

    QuizQuestions {
        uuid Id PK
        text QuestionText
        varchar QuestionType "mc, tf, open, fill, drag"
        uuid QuizId FK
        timestamp CreatedAt
    }

    QuizOptions {
        uuid Id PK
        text OptionText
        boolean IsCorrect
        int OrderIndex
        uuid QuizQuestionId FK
        timestamp CreatedAt
    }

    UserActivities {
        uuid Id PK
        uuid UserId FK
        uuid ActivityId FK
        int Score
        boolean Completed
        timestamp AssignedAt
        timestamp CompletedAt
    }

    LearningLogs {
        uuid Id PK
        uuid UserId FK
        varchar Action
        text Details "JSON completo incluindo qaList"
        timestamp CreatedAt
    }

    Badges {
        uuid Id PK
        varchar Name
        varchar Description
        varchar IconUrl
        int Rarity "0=Comum, 1=Raro, 2=Epico, 3=Lendario"
        int RequiredPoints
        text Criteria "SQL SELECT PostgreSQL"
        boolean IsActive
        timestamp CreatedAt
    }

    UserBadges {
        uuid Id PK
        uuid UserId FK
        uuid BadgeId FK
        timestamp EarnedAt
        boolean IsDisplayed
    }

    StoreProducts {
        uuid Id PK
        varchar Title
        text Description
        int Cost
        text ImageUrl
        varchar Category
        int Stock
        boolean IsActive
        timestamp CreatedAt
    }

    StoreRedemptions {
        uuid Id PK
        uuid ProductId FK
        varchar ProductTitle
        text ProductDescription
        text ProductImageUrl
        int Cost
        uuid UserId FK
        int Status "0=Pending, 1=Approved, 2=Rejected"
        text RejectionReason
        timestamp CreatedAt
        timestamp UpdatedAt
    }

    ForumQuestions {
        uuid Id PK
        varchar Title
        text Description
        varchar Author
        uuid AuthorId
        varchar Tag
        int Votes
        int Views
        boolean HasBestAnswer
        boolean IsKnownError
        timestamp CreatedAt
    }

    ForumComments {
        uuid Id PK
        uuid ForumQuestionId FK
        varchar Author
        uuid AuthorId
        text Content
        int Votes
        boolean IsSolution
        timestamp CreatedAt
    }

    ForumQuestionVotes {
        uuid Id PK
        uuid ForumQuestionId FK
        uuid UserId
        timestamp CreatedAt
    }

    KnownErrors {
        uuid Id PK
        varchar Title
        text Description
        varchar Type
        varchar Category
        varchar Severity
        text Solution
        text StepsToFixJson
        varchar Source
        uuid RelatedForumId
        uuid AuthorId
        timestamp CreatedAt
    }

    DashboardConfigs {
        int Id PK "Singleton Id = 1"
        text FeaturedProcessId
        text MainProcessIdsJson
        timestamp UpdatedAt
    }

    NotificationReads {
        uuid Id PK
        uuid UserId FK
        text NotificationId
        boolean IsRead
        timestamp ReadAt
    }

    Ranks {
        uuid Id PK
        varchar Name
        int MinXp
        int MaxXp
    }

    UserRanks {
        uuid Id PK
        uuid UserId FK
        uuid RankId FK
        timestamp AchievedAt
    }

    Courses {
        uuid Id PK
        varchar Title
        text Description
        uuid CategoryId FK
        uuid AuthorId FK
    }

    CourseLessons {
        uuid Id PK
        uuid CourseId FK
        varchar Title
        text Content
    }

    UserCourses {
        uuid Id PK
        uuid UserId FK
        uuid CourseId FK
    }

    UserLessonProgresses {
        uuid Id PK
        uuid UserId FK
        uuid LessonId FK
        uuid UserCourseId FK
    }

    Users ||--o| UserStats : "possui"
    Users ||--o{ Processes : "cria"
    Users ||--o{ Contents : "publica"
    Users ||--o{ Activities : "cria"
    Users ||--o{ UserActivities : "responde"
    Users ||--o{ LearningLogs : "registra"
    Users ||--o{ UserBadges : "conquista"
    Users ||--o{ StoreRedemptions : "solicita"
    Users ||--o{ NotificationReads : "le"
    Users ||--o{ UserRanks : "atinge"
    Users ||--o{ UserCourses : "cursa"
    Categories ||--o{ Processes : "classifica"
    Categories ||--o{ Contents : "classifica"
    Categories ||--o{ Courses : "classifica"
    Activities ||--o{ Quizzes : "contem"
    Activities ||--o{ Questions : "possui"
    Questions ||--o{ Answers : "tem"
    Activities ||--o{ UserActivities : "possui"
    Quizzes ||--o{ QuizQuestions : "composto_por"
    QuizQuestions ||--o{ QuizOptions : "tem"
    Badges ||--o{ UserBadges : "atribuido_em"
    StoreProducts ||--o{ StoreRedemptions : "resgatado_em"
    ForumQuestions ||--o{ ForumComments : "recebe"
    ForumQuestions ||--o{ ForumQuestionVotes : "recebe"
    Ranks ||--o{ UserRanks : "classifica"
    Courses ||--o{ CourseLessons : "possui"
    Courses ||--o{ UserCourses : "matriculas"
    UserCourses ||--o{ UserLessonProgresses : "progresso"
```

### 6.2 Restrições de Integridade, Índices Únicos e Políticas de Deleção

| Tabela | Restrição / Índice | Política / Observação |
| :--- | :--- | :--- |
| `Users` | `UNIQUE (Email)` | Garante unicidade de conta; `CreatedAt` com default `CURRENT_TIMESTAMP`. |
| `Categories` | `UNIQUE (Name)` | Impede duplicidade de categorias no catálogo corporativo. |
| `ForumQuestionVotes` | `UNIQUE (ForumQuestionId, UserId)` | Garante no máximo 1 voto por usuário por tópico; `OnDelete(Cascade)` ao excluir tópico. |
| `ForumComments` | FK `ForumQuestionId` → `ForumQuestions.Id` | `OnDelete(Cascade)` ao remover tópico do fórum. |
| `NotificationReads` | `UNIQUE (UserId, NotificationId)` | Garante 1 registro de leitura por notificação/usuário; `OnDelete(Cascade)` com `Users`. |
| `StoreRedemptions` | FK `UserId` → `Users.Id` / FK `ProductId` → `StoreProducts.Id` | `OnDelete(Cascade)` no usuário; `OnDelete(SetNull)` no produto preservando snapshot (`ProductTitle`, `Cost`). |
| `DashboardConfigs` | `PK (Id)` com `ValueGeneratedNever()` | Registro singleton (`Id = 1`) para configuração global da Home. |

### 6.3 Histórico de Migrations EF Core (`NextStep.Infrastructure/Migrations`)

| Migration | Descrição |
| :--- | :--- |
| `20261204035946_InitialCreate` | Criação completa do schema inicial, incluindo `DashboardConfigs`, `NotificationReads`, `LearningLogs.Details` como `text`, `RejectionReason` em `Processes`/`Contents` e campos de controle de senha em `Users`. |
| `20261205185013_AddStoreAndKnownErrorAuthor` | Criação das tabelas `StoreProducts` e `StoreRedemptions` (persistência da Loja NexP) e adição da coluna `AuthorId` em `KnownErrors` para controle de autoria. |
| `20261205192914_AddQuizTypeColumns` | Adição das colunas `Modality` em `Quizzes`, `QuestionType` em `QuizQuestions` e `OrderIndex` em `QuizOptions` para suporte nativo a todas as 5 modalidades e atividades mistas. |

No startup da API (`Program.cs`), `await context.Database.MigrateAsync()` aplica automaticamente qualquer migration pendente antes de executar `DbSeeder.SeedDataOnlyAsync(context)`.

---

## 7. Integração com Inteligência Artificial (Google Gemini) e Arquitetura de Fallback

A integração de IA é encapsulada em `GeminiAiService` (`NextStep.Infrastructure/Services/GeminiAiService.cs`), injetada via `IGeminiAiService` com `HttpClient` configurado com timeout de 45s.

### 7.1 Arquitetura de Resiliência e Fallback em 3 Níveis

Para garantir **100% de disponibilidade operacional** (mesmo diante de quota esgotada `429`, pico de demanda `503`, indisponibilidade de um modelo específico ou ausência de `GEMINI_API_KEY` em ambiente local), a plataforma opera com **3 camadas sucessivas de fallback**:

```mermaid
flowchart TD
    START(["Requisição de IA<br/>(Quiz, Reforço, Insight, 360°, SQL)"]) --> CHECK{"GEMINI_API_KEY<br/>configurada?"}
    CHECK -- Não --> L3["Nível 3: Fallback Determinístico Local<br/>(QuizzesController / BadgesController)"]
    CHECK -- Sim --> L1["Nível 1: Gemini Interactions API<br/>POST /v1beta/interactions<br/>Header Api-Revision: 2026-05-20"]

    L1 --> LOOP1{"Para cada modelo na cadeia:<br/>1. GEMINI_MODEL (gemini-3.8-flash)<br/>2. gemini-3.5-flash-lite<br/>3. gemini-3.7-flash<br/>4. gemini-3.6-flash<br/>5. gemini-2.5-flash<br/>6. gemini-2.5-flash-lite<br/>7. gemini-flash-lite-latest"}
    LOOP1 -->|HTTP 503 ou 429| RETRY["Retry após 1.2s<br/>(2ª tentativa no mesmo modelo)"]
    RETRY -->|Sucesso 200| PARSE["Extração de output_text / steps<br/>+ StripMarkdownCodeFences + Validação"]
    LOOP1 -->|Sucesso 200| PARSE
    RETRY -->|Falha| NEXT1["Próximo modelo da cadeia"]
    NEXT1 --> LOOP1

    LOOP1 -->|Todos falharam na Interactions API| L2["Nível 2: Fallback GenerateContent API<br/>POST /v1beta/models/{model}:generateContent<br/>(percorre a mesma cadeia de modelos)"]
    L2 -->|Sucesso 200| PARSE
    L2 -->|Todos falharam| L3

    PARSE -->|JSON/Texto válido| OK(["Retorna resultado com usedGemini = true"])
    PARSE -->|JSON inválido / vazio| L3
    L3 --> OK_FB(["Retorna resultado estruturado com usedGemini = false"])
```

### 7.1.1 Detalhes Técnicos da Execução, Parsing e Resiliência (`GeminiAiService.cs`)

1. **Resolução de Configuração e Timeout:** `GEMINI_API_KEY` (com fallback para `Gemini:ApiKey`) e `GEMINI_MODEL` (com fallback para `Gemini:Model`, padrão `gemini-3.8-flash`). O `HttpClient` tipado é registrado via `AddHttpClient<IGeminiAiService, GeminiAiService>()` com timeout fixo de **45 segundos**.
2. **Nível 1 — Interactions API (`POST /v1beta/interactions`):**
   - Headers obrigatórios: `x-goog-api-key` e `Api-Revision: 2026-05-20`.
   - Envia `store = false` (privacidade: não retém conversas no provedor).
   - Para geração de atividades (`expectJson = true`), impõe `response_format` com `mime_type = "application/json"` e **JSON Schema estrito** (`questions[]` contendo `questionText`, `questionType` e `options[]`).
   - Percorre sequencialmente os 7 modelos candidatos (sem duplicatas via `Distinct(OrdinalIgnoreCase)`), trocando o campo `"model"` dinamicamente via `ReplaceModelInJson`.
   - Em falhas transitórias (**HTTP `503` ou `429`**), aguarda **1200 ms** e executa **1 retry automático** no mesmo modelo antes de avançar para o próximo modelo da cadeia.
3. **Extração Resiliente de Saída (`ExtractOutputText` + `StripMarkdownCodeFences`):**
   - Suporta **3 formatos de payload** da API: (a) campo direto `output_text` na raiz; (b) array `steps[]` filtrando `type == "model_output"` e concatenando `content[]` onde `type == "text"`; (c) fallback `outputs[]` concatenando `text`.
   - Remove eventuais cercas de código Markdown (` ```json ... ``` `) antes de desserializar ou retornar SQL puro.
4. **Nível 2 — Fallback `generateContent` (`POST /v1beta/models/{model}:generateContent`):**
   - Acionado automaticamente se **todos os modelos** falharem na Interactions API.
   - Percorre a mesma lista de 7 modelos enviando `system_instruction`, `contents` (`role: "user"`) e `generationConfig` com `temperature = 0.4` (e `responseMimeType = "application/json"` quando `expectJson = true`), extraindo o texto de `candidates[0].content.parts[].text`.
5. **Nível 3 — Fallback Determinístico Local (`usedGemini = false`):**
   - Acionado se `GEMINI_API_KEY` não estiver configurada, se ambos os níveis HTTP falharem ou se o JSON retornado não passar na pós-validação. Os controllers (`QuizzesController` e `BadgesController`) geram respostas estruturadas válidas localmente sem interromper a experiência do usuário.

### 7.2 Fluxo Sequencial — Insight Individual → Reforço Dirigido por IA

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Frontend (UsersManagement)
    participant API as QuizzesController
    participant DB as PostgreSQL
    participant AI as GeminiAiService
    participant GEM as Google Gemini API

    Admin->>UI: Clica em "Gerar Insights com IA"
    UI->>API: POST /api/quizzes/generate-insight (attemptLogId, userId)
    API->>DB: Busca LearningLog + qaList completo (ou Quiz fallback)
    DB-->>API: Retorna perguntas, respostas do usuário e gabaritos
    API->>AI: GenerateLearningInsightAsync(userName, title, score, qaList)
    AI->>GEM: Interactions API (com retry 503/429 + fallback de modelos)
    GEM-->>AI: Diagnóstico estruturado em 3 blocos
    AI-->>API: Texto do diagnóstico
    API-->>UI: { insight, usedGemini, qaList, wrongQaItems }

    Admin->>UI: Clica em "Criar Atividade de Reforço"
    UI->>API: POST /api/quizzes/generate-ai (topic, modality, reinforcementContext, wrongQuestions)
    API->>AI: GenerateQuizQuestionsAsync (prompt enriquecido com erros e gabaritos)
    AI->>GEM: Gera novas questões reformuladas na mesma modalidade
    GEM-->>AI: JSON validado e normalizado por questionType
    API->>DB: Salva Activity + Quiz + QuizQuestions + QuizOptions
    UI->>API: POST /api/quizzes/{id}/assign (vincula ao colaborador)
    API->>DB: Cria UserActivity (Completed = false)
```

### 7.3 Detalhamento de Cada Caso de Uso de IA e Seu Fallback Local

| Caso de Uso | Endpoint | O que vai no Prompt para o Gemini | Pós-Validação no Backend | Comportamento do Fallback Local (`usedGemini = false`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Geração de Atividades (6 modos)** | `POST /api/quizzes/generate-ai` | Conteúdo real do Processo ou Artigo da Base de Conhecimento (até 4000 chars), nível técnico, categoria e regras estritas da modalidade (`mc`, `tf`, `open`, `fill`, `drag` ou `Misto`). | Remove cercas markdown, desserializa JSON, normaliza `tf` para exatamente `Verdadeiro`/`Falso`, `open` para 1 gabarito, `drag` para 1 sequência separada por ` → `, `fill` garantindo `__________` e garante ao menos 1 `isCorrect = true`. | `BuildAiQuestionsForTopic` gera questões didáticas específicas para cada uma das 5 modalidades e, no modo **Misto**, gera 5 questões (1 de cada tipo: `mc`, `tf`, `fill`, `drag`, `open`). |
| **2. Atividade de Reforço Dirigido** | `POST /api/quizzes/generate-ai` (com `wrongQuestions` e `reinforcementContext`) | Título da atividade original, diagnóstico do insight, lista das questões erradas + gabaritos esperados + instrução para criar **novas questões reformuladas** sem copiar literalmente os enunciados antigos. | Mesma normalização rigorosa por `questionType` + persistência com `CustomTitle`/`CustomDescription` e vinculação automática ao(s) usuário(s). | Usa o gerador local contextualizado no tema e modalidade originais, garantindo criação e atribuição sem interromper o fluxo. |
| **3. Insight Individual por Atividade** | `POST /api/quizzes/generate-insight` | Busca `LearningLogs` diretamente no PostgreSQL (evitando tráfego pesado do frontend), monta lista de perguntas/respostas/erros e solicita diagnóstico em 3 blocos (Pontos Fortes, Lacunas, Plano de Reforço). | Retorna `insight`, `usedGemini`, `qaList`, `wrongQaItems` e `wrongQuestionsSummary`. | Gera diagnóstico objetivo identificando a principal questão errada (ou parabenizando por 100% de acerto) e recomendando reforço dirigido. |
| **4. Insight Completo 360° do Colaborador** | `POST /api/quizzes/generate-user-profile-insight/{userId}` | Consolida do PostgreSQL: **5 últimas atividades** + erros, **posição real no Ranking**, NexPoints, emblemas, ofensiva (streak), dias ativos nos últimos 30 dias, participação no **Fórum** (tópicos, respostas, soluções, votos) e publicações aprovadas. | Retorna o relatório 360° estruturado + objeto `summary` com todas as métricas + `wrongQaItems` para criação imediata de atividade de reforço. | Monta relatório executivo estruturado nos mesmos 5 blocos usando todos os números reais calculados diretamente do banco. |
| **5. Geração de SQL de Emblemas** | `POST /api/badges/generate-sql` | Envia a **especificação completa das 12 tabelas PostgreSQL** (nomes exatos em PascalCase com aspas duplas, tipos, valores de enums e relacionamentos) + regra de negócio do emblema, exigindo apenas `SELECT u."Id"` com `u."Role" = 0` e `NOT EXISTS` em `UserBadges`. | Remove cercas markdown e ponto e vírgula final (`;`). | `BuildFallbackBadgeSql` identifica palavras-chave na descrição (`quiz`, `processo`, `ofensiva/streak`, `artigo/conteúdo`) e retorna um template PostgreSQL válido pronto para o Worker. |

### 7.4 Monitoramento de Status da IA

O endpoint `GET /api/health` (`HealthController.cs`) consulta `IGeminiAiService.IsConfigured` e a variável `GEMINI_MODEL` (padrão `gemini-3.8-flash`), retornando:
- `aiConfigured`: `true` / `false`
- `aiStatus`: `"Online"` ou `"Modo Fallback"`
- `aiProvider`: `"Google Gemini"`
- `aiModel`: modelo ativo configurado

Esses dados são exibidos em tempo real no quadro **Status do Ecossistema NextStep** da tela **Visão Geral Administrativa** (`AdminPanel.tsx`).

---

## 8. Segurança, Variáveis de Ambiente e Operação

| Variável de Ambiente | Obrigatória | Descrição |
| :--- | :---: | :--- |
| `ConnectionStrings__DefaultConnection` ou `DATABASE_URL` | Sim | String de conexão PostgreSQL (suporta formato URI `postgres://` do Render/Neon/Supabase com SSL automático). |
| `JwtSettings__SecretKey` | Sim | Chave simétrica HMAC-SHA256 para assinatura dos tokens JWT Bearer (`JwtService.ResolveSecretKey`, mínimo 32 bytes com padding automático). |
| `GEMINI_API_KEY` (ou `Gemini__ApiKey`) | Recomendada | Chave da Google Gemini API. Se ausente, o sistema entra automaticamente em **Modo Fallback** sem indisponibilidade. |
| `GEMINI_MODEL` (ou `Gemini__Model`) | Opcional | Sobrescreve o modelo primário (padrão: `gemini-3.8-flash`). |
| `ADMIN_RECOVERY_KEY` | Recomendada | Chave secreta usada exclusivamente pelo endpoint `POST /api/auth/admin-recovery` para recuperação emergencial de senha de administradores. |
| `VITE_API_URL` (Frontend) | Sim (Build) | URL pública da API (ex.: `https://nextstep-tcc.onrender.com/api`). |

### Proteções Implementadas
- **Anti duplo clique:** Componente `Button.tsx` com cooldown automático (1200ms para `submit`), travas síncronas `useRef` em formulários críticos (`Forum.tsx`) e deduplicação server-side de 5s em `ForumController.AddComment`.
- **Autorização estrita e sessão resiliente:** `[Authorize(Roles = "Admin")]` em rotas administrativas, verificação de autoria (`AuthorId == currentUserId`) para edição na Base de Conhecimento/Erros Conhecidos, separação de endpoints de login e **auto-logout automático no frontend** quando o token JWT expira ou é invalidado (`401 Unauthorized`).
- **Notificação em tempo real de conquistas:** Polling sincronizado (`UserContext.tsx`) detecta novos emblemas concedidos pelo `BadgeSchedulerWorker` e exibe o `BadgeUnlockModal` em tempo real ao colaborador.
- **Tratamento global de erros:** Middleware global em `Program.cs` mapeando exceções (`UnauthorizedAccessException` → 401, `KeyNotFoundException` → 404, `InvalidOperationException`/`ArgumentException` → 400, demais → 500) com `TraceId` estruturado.
