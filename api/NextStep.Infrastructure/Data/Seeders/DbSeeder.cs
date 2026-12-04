using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using NextStep.Domain.Entities;

namespace NextStep.Infrastructure.Data.Seeders;

public static class DbSeeder
{
    public static async Task SeedAsync(NextStepDbContext context)
    {
        await context.Database.EnsureCreatedAsync();
        await SeedDataOnlyAsync(context);
    }

    public static async Task SeedDataOnlyAsync(NextStepDbContext context)
    {
        if (!await context.Categories.AnyAsync())
            await SeedCategories(context);

        if (!await context.Users.AnyAsync())
            await SeedUsers(context);

        if (!await context.Badges.AnyAsync())
            await SeedBadges(context);

        if (!await context.Ranks.AnyAsync())
            await SeedRanks(context);

        if (!await context.UserStats.AnyAsync())
            await SeedUserStats(context);

        if (!await context.UserBadges.AnyAsync())
            await SeedUserBadges(context);

        if (!await context.UserRanks.AnyAsync())
            await SeedUserRanks(context);

        if (!await context.Processes.AnyAsync())
            await SeedProcesses(context);

        if (!await context.Contents.AnyAsync())
            await SeedContents(context);

        if (!await context.Quizzes.AnyAsync())
            await SeedQuizzesAndAttempts(context);

        if (!await context.ForumQuestions.AnyAsync())
            await SeedForumAndKnownErrors(context);
    }

    private static async Task SeedCategories(NextStepDbContext context)
    {
        var now = DateTime.UtcNow;
        var categories = new List<Category>
        {
            new() { Id = Guid.NewGuid(), Name = "Tecnologia & DevOps", Description = "Arquitetura, CI/CD, observabilidade e boas práticas de engenharia", CreatedAt = now.AddDays(-60) },
            new() { Id = Guid.NewGuid(), Name = "Segurança & LGPD", Description = "Proteção de dados, resposta a incidentes e controle de acessos", CreatedAt = now.AddDays(-58) },
            new() { Id = Guid.NewGuid(), Name = "Operações & Processos", Description = "Procedimentos operacionais padrão, SLAs e rotinas internas", CreatedAt = now.AddDays(-55) },
            new() { Id = Guid.NewGuid(), Name = "Atendimento ao Cliente", Description = "Suporte técnico, escalonamento de chamados e experiência do cliente", CreatedAt = now.AddDays(-52) },
            new() { Id = Guid.NewGuid(), Name = "Financeiro & Compliance", Description = "Faturamento, prestação de contas, reembolsos e auditoria fiscal", CreatedAt = now.AddDays(-50) },
            new() { Id = Guid.NewGuid(), Name = "Recursos Humanos", Description = "Onboarding, cultura organizacional, benefícios e gestão de pessoas", CreatedAt = now.AddDays(-48) },
            new() { Id = Guid.NewGuid(), Name = "Marketing & Produto", Description = "Campanhas, posicionamento, SEO, identidade visual e lançamentos", CreatedAt = now.AddDays(-45) },
            new() { Id = Guid.NewGuid(), Name = "Qualidade & Auditoria", Description = "Homologação, testes de regressão, checklists e melhoria contínua", CreatedAt = now.AddDays(-42) },
            new() { Id = Guid.NewGuid(), Name = "Integrações & APIs", Description = "Webhooks, gateways de pagamento, autenticação e conectores externos", CreatedAt = now.AddDays(-40) },
            new() { Id = Guid.NewGuid(), Name = "Infraestrutura Cloud", Description = "Servidores, bancos de dados, backups, redes e alta disponibilidade", CreatedAt = now.AddDays(-38) },
        };

        await context.Categories.AddRangeAsync(categories);
        await context.SaveChangesAsync();
    }

    private static async Task SeedUsers(NextStepDbContext context)
    {
        var passwordService = new Services.PasswordService();
        var adminHash = passwordService.HashPassword("Admin123!");
        var userHash = passwordService.HashPassword("User123!");
        var now = DateTime.UtcNow;

        var users = new List<User>
        {
            // 2 Administradores
            new() { Id = Guid.NewGuid(), FullName = "Luis Henrique", Email = "admin@nextstep.com", PasswordHash = adminHash, Role = UserRole.Admin, NexPoints = 0, CreatedAt = now.AddDays(-90), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Mariana Duarte", Email = "admin2@nextstep.com", PasswordHash = adminHash, Role = UserRole.Admin, NexPoints = 0, CreatedAt = now.AddDays(-85), UpdatedAt = now.AddDays(-3) },

            // 20 Colaboradores Comuns (gera paginação no Ranking e visão rica no Painel de Usuários)
            new() { Id = Guid.NewGuid(), FullName = "Ana Beatriz Silva", Email = "ana@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 4850, CreatedAt = now.AddDays(-80), UpdatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), FullName = "Carlos Eduardo Mendes", Email = "carlos@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 4320, CreatedAt = now.AddDays(-78), UpdatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), FullName = "Maria Clara Santos", Email = "maria@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 3980, CreatedAt = now.AddDays(-75), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Pedro Henrique Lima", Email = "pedro@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 3540, CreatedAt = now.AddDays(-72), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Juliana Martins", Email = "juliana@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 3210, CreatedAt = now.AddDays(-68), UpdatedAt = now.AddDays(-3) },
            new() { Id = Guid.NewGuid(), FullName = "Rafael Oliveira", Email = "rafael@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 2950, CreatedAt = now.AddDays(-65), UpdatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), FullName = "Fernanda Costa", Email = "fernanda@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 2680, CreatedAt = now.AddDays(-62), UpdatedAt = now.AddDays(-4) },
            new() { Id = Guid.NewGuid(), FullName = "Lucas Gabriel Rocha", Email = "lucas@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 2410, CreatedAt = now.AddDays(-58), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Camila Nogueira", Email = "camila@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 2190, CreatedAt = now.AddDays(-55), UpdatedAt = now.AddDays(-3) },
            new() { Id = Guid.NewGuid(), FullName = "Bruno Almeida", Email = "bruno@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 1940, CreatedAt = now.AddDays(-50), UpdatedAt = now.AddDays(-5) },
            new() { Id = Guid.NewGuid(), FullName = "Larissa Ferreira", Email = "larissa@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 1720, CreatedAt = now.AddDays(-46), UpdatedAt = now.AddDays(-4) },
            new() { Id = Guid.NewGuid(), FullName = "Thiago Nascimento", Email = "thiago@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 1580, PasswordResetRequested = true, PasswordResetRequestedAt = now.AddHours(-3), CreatedAt = now.AddDays(-42), UpdatedAt = now.AddHours(-3) },
            new() { Id = Guid.NewGuid(), FullName = "Patrícia Barbosa", Email = "patricia@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 1390, CreatedAt = now.AddDays(-38), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Diego Cavalcante", Email = "diego@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 1180, CreatedAt = now.AddDays(-34), UpdatedAt = now.AddDays(-6) },
            new() { Id = Guid.NewGuid(), FullName = "Amanda Ribeiro", Email = "amanda@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 960, CreatedAt = now.AddDays(-30), UpdatedAt = now.AddDays(-3) },
            new() { Id = Guid.NewGuid(), FullName = "Gabriel Teixeira", Email = "gabriel@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 820, PasswordResetRequested = true, PasswordResetRequestedAt = now.AddHours(-1), CreatedAt = now.AddDays(-25), UpdatedAt = now.AddHours(-1) },
            new() { Id = Guid.NewGuid(), FullName = "Beatriz Cardoso", Email = "beatriz@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 690, CreatedAt = now.AddDays(-20), UpdatedAt = now.AddDays(-2) },
            new() { Id = Guid.NewGuid(), FullName = "Vinicius Correia", Email = "vinicius@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 540, CreatedAt = now.AddDays(-16), UpdatedAt = now.AddDays(-4) },
            new() { Id = Guid.NewGuid(), FullName = "Letícia Monteiro", Email = "leticia@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 380, CreatedAt = now.AddDays(-10), UpdatedAt = now.AddDays(-1) },
            new() { Id = Guid.NewGuid(), FullName = "Matheus Azevedo", Email = "matheus@nextstep.com", PasswordHash = userHash, Role = UserRole.Common, NexPoints = 180, MustChangePassword = true, CreatedAt = now.AddDays(-5), UpdatedAt = now.AddDays(-1) },
        };

        await context.Users.AddRangeAsync(users);
        await context.SaveChangesAsync();
    }

    private static async Task SeedBadges(NextStepDbContext context)
    {
        var now = DateTime.UtcNow;
        var sqlPoints = @"SELECT u.""Id""
FROM ""Users"" u
LEFT JOIN ""UserStats"" s ON s.""UserId"" = u.""Id""
WHERE u.""Role"" = 0
  AND (u.""NexPoints"" >= @RequiredPoints OR COALESCE(s.""TotalXp"", 0) >= @RequiredPoints)
  AND NOT EXISTS (SELECT 1 FROM ""UserBadges"" ub WHERE ub.""UserId"" = u.""Id"" AND ub.""BadgeId"" = @BadgeId)";

        static string SqlActivities(int min) => $@"SELECT u.""Id""
FROM ""Users"" u
INNER JOIN ""UserStats"" s ON s.""UserId"" = u.""Id""
WHERE u.""Role"" = 0
  AND s.""ActivitiesCompleted"" >= {min}
  AND NOT EXISTS (SELECT 1 FROM ""UserBadges"" ub WHERE ub.""UserId"" = u.""Id"" AND ub.""BadgeId"" = @BadgeId)";

        static string SqlStreak(int days) => $@"SELECT u.""Id""
FROM ""Users"" u
INNER JOIN ""UserStats"" s ON s.""UserId"" = u.""Id""
WHERE u.""Role"" = 0
  AND (s.""CurrentStreak"" >= {days} OR s.""LongestStreak"" >= {days})
  AND NOT EXISTS (SELECT 1 FROM ""UserBadges"" ub WHERE ub.""UserId"" = u.""Id"" AND ub.""BadgeId"" = @BadgeId)";

        static string SqlProcesses(int min) => $@"SELECT u.""Id""
FROM ""Users"" u
WHERE u.""Role"" = 0
  AND (SELECT COUNT(*) FROM ""Processes"" p WHERE p.""AuthorId"" = u.""Id"" AND p.""Status"" = 1) >= {min}
  AND NOT EXISTS (SELECT 1 FROM ""UserBadges"" ub WHERE ub.""UserId"" = u.""Id"" AND ub.""BadgeId"" = @BadgeId)";

        static string SqlContents(int min) => $@"SELECT u.""Id""
FROM ""Users"" u
WHERE u.""Role"" = 0
  AND (SELECT COUNT(*) FROM ""Contents"" c WHERE c.""AuthorId"" = u.""Id"" AND c.""Status"" = 1) >= {min}
  AND NOT EXISTS (SELECT 1 FROM ""UserBadges"" ub WHERE ub.""UserId"" = u.""Id"" AND ub.""BadgeId"" = @BadgeId)";

        var badges = new List<Badge>
        {
            new() { Id = Guid.NewGuid(), Name = "Primeiros Passos", Description = "Concluiu sua primeira atividade avaliativa na plataforma.", IconUrl = "", Rarity = BadgeRarity.Common, RequiredPoints = 100, Criteria = SqlActivities(1), IsActive = true, CreatedAt = now.AddDays(-40) },
            new() { Id = Guid.NewGuid(), Name = "Explorador NextStep", Description = "Acumulou 500 NexPoints participando da jornada corporativa.", IconUrl = "", Rarity = BadgeRarity.Common, RequiredPoints = 500, Criteria = sqlPoints, IsActive = true, CreatedAt = now.AddDays(-39) },
            new() { Id = Guid.NewGuid(), Name = "Constância Semanal", Description = "Manteve uma ofensiva ativa de 7 dias consecutivos.", IconUrl = "", Rarity = BadgeRarity.Common, RequiredPoints = 300, Criteria = SqlStreak(7), IsActive = true, CreatedAt = now.AddDays(-38) },
            new() { Id = Guid.NewGuid(), Name = "Praticante de Processos", Description = "Publicou ao menos 1 processo homologado na Central de Processos.", IconUrl = "", Rarity = BadgeRarity.Common, RequiredPoints = 200, Criteria = SqlProcesses(1), IsActive = true, CreatedAt = now.AddDays(-37) },
            new() { Id = Guid.NewGuid(), Name = "Autor Colaborativo", Description = "Teve 2 conteúdos aprovados na Base de Conhecimento.", IconUrl = "", Rarity = BadgeRarity.Rare, RequiredPoints = 600, Criteria = SqlContents(2), IsActive = true, CreatedAt = now.AddDays(-36) },
            new() { Id = Guid.NewGuid(), Name = "Especialista em Quizzes", Description = "Concluiu 5 atividades avaliativas com sucesso.", IconUrl = "", Rarity = BadgeRarity.Rare, RequiredPoints = 800, Criteria = SqlActivities(5), IsActive = true, CreatedAt = now.AddDays(-35) },
            new() { Id = Guid.NewGuid(), Name = "Guardião de Processos", Description = "Documentou 3 processos operacionais homologados pela liderança.", IconUrl = "", Rarity = BadgeRarity.Rare, RequiredPoints = 1000, Criteria = SqlProcesses(3), IsActive = true, CreatedAt = now.AddDays(-34) },
            new() { Id = Guid.NewGuid(), Name = "Veterano 1500 NexP", Description = "Atingiu a marca de 1.500 NexPoints acumulados.", IconUrl = "", Rarity = BadgeRarity.Rare, RequiredPoints = 1500, Criteria = sqlPoints, IsActive = true, CreatedAt = now.AddDays(-33) },
            new() { Id = Guid.NewGuid(), Name = "Ofensiva Imbatível", Description = "Manteve uma sequência de 15 dias consecutivos de engajamento.", IconUrl = "", Rarity = BadgeRarity.Epic, RequiredPoints = 1200, Criteria = SqlStreak(15), IsActive = true, CreatedAt = now.AddDays(-32) },
            new() { Id = Guid.NewGuid(), Name = "Mestre das Atividades", Description = "Concluiu 10 atividades avaliativas na plataforma.", IconUrl = "", Rarity = BadgeRarity.Epic, RequiredPoints = 2000, Criteria = SqlActivities(10), IsActive = true, CreatedAt = now.AddDays(-31) },
            new() { Id = Guid.NewGuid(), Name = "Curador do Conhecimento", Description = "Publicou 4 estudos de caso ou artigos técnicos aprovados.", IconUrl = "", Rarity = BadgeRarity.Epic, RequiredPoints = 2200, Criteria = SqlContents(4), IsActive = true, CreatedAt = now.AddDays(-30) },
            new() { Id = Guid.NewGuid(), Name = "Referência Técnica 3000", Description = "Superou 3.000 NexPoints no ranking corporativo.", IconUrl = "", Rarity = BadgeRarity.Epic, RequiredPoints = 3000, Criteria = sqlPoints, IsActive = true, CreatedAt = now.AddDays(-29) },
            new() { Id = Guid.NewGuid(), Name = "Lenda da Cultura", Description = "Alcançou 4.000 NexPoints e lidera pelo exemplo na empresa.", IconUrl = "", Rarity = BadgeRarity.Legendary, RequiredPoints = 4000, Criteria = sqlPoints, IsActive = true, CreatedAt = now.AddDays(-28) },
            new() { Id = Guid.NewGuid(), Name = "Embaixador NextStep", Description = "Completou 15 atividades avaliativas com alto engajamento.", IconUrl = "", Rarity = BadgeRarity.Legendary, RequiredPoints = 4500, Criteria = SqlActivities(15), IsActive = true, CreatedAt = now.AddDays(-27) },
        };

        await context.Badges.AddRangeAsync(badges);
        await context.SaveChangesAsync();
    }

    private static async Task SeedRanks(NextStepDbContext context)
    {
        var now = DateTime.UtcNow;
        var ranks = new List<Rank>
        {
            new() { Id = Guid.NewGuid(), Name = "Bronze", Description = "Início da jornada", MinPoints = 0, MaxPoints = 499, IconUrl = "", Color = "#CD7F32", Position = 1, CreatedAt = now },
            new() { Id = Guid.NewGuid(), Name = "Prata", Description = "Engajamento constante", MinPoints = 500, MaxPoints = 1499, IconUrl = "", Color = "#C0C0C0", Position = 2, CreatedAt = now },
            new() { Id = Guid.NewGuid(), Name = "Ouro", Description = "Destaque técnico", MinPoints = 1500, MaxPoints = 2999, IconUrl = "", Color = "#FFD700", Position = 3, CreatedAt = now },
            new() { Id = Guid.NewGuid(), Name = "Platina", Description = "Alta performance", MinPoints = 3000, MaxPoints = 3999, IconUrl = "", Color = "#E5E4E2", Position = 4, CreatedAt = now },
            new() { Id = Guid.NewGuid(), Name = "Diamante", Description = "Referência corporativa", MinPoints = 4000, MaxPoints = 999999, IconUrl = "", Color = "#38BDF8", Position = 5, CreatedAt = now },
        };

        await context.Ranks.AddRangeAsync(ranks);
        await context.SaveChangesAsync();
    }

    private static async Task SeedUserStats(NextStepDbContext context)
    {
        var users = await context.Users.OrderByDescending(u => u.NexPoints).ToListAsync();
        var stats = new List<UserStats>();
        var idx = 0;

        foreach (var user in users)
        {
            var isAdmin = user.Role == UserRole.Admin;
            var activitiesCompleted = isAdmin ? 0 : Math.Max(1, user.NexPoints / 280);
            var streak = isAdmin ? 0 : Math.Max(1, 18 - (idx % 16));
            var longestStreak = isAdmin ? 0 : streak + 5;
            idx++;

            stats.Add(new UserStats
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                TotalXp = user.NexPoints,
                CurrentLevel = (user.NexPoints / 100) + 1,
                XpToNextLevel = ((user.NexPoints / 100) + 1) * 100 - user.NexPoints,
                CoursesCompleted = 0,
                ActivitiesCompleted = activitiesCompleted,
                BadgesEarned = isAdmin ? 0 : Math.Min(6, Math.Max(1, user.NexPoints / 750)),
                CurrentStreak = streak,
                LongestStreak = longestStreak,
                LastActivityDate = DateTime.UtcNow.AddHours(-idx * 3),
                UpdatedAt = DateTime.UtcNow
            });
        }

        await context.UserStats.AddRangeAsync(stats);
        await context.SaveChangesAsync();
    }

    private static async Task SeedUserBadges(NextStepDbContext context)
    {
        var commonUsers = await context.Users.Where(u => u.Role == UserRole.Common).OrderByDescending(u => u.NexPoints).ToListAsync();
        var badges = await context.Badges.OrderBy(b => b.RequiredPoints).ToListAsync();
        var userBadges = new List<UserBadge>();
        var now = DateTime.UtcNow;

        foreach (var user in commonUsers)
        {
            var eligible = badges.Where(b => user.NexPoints >= b.RequiredPoints).Take(5).ToList();
            if (eligible.Count == 0 && badges.Count > 0)
                eligible.Add(badges[0]);

            int offset = 1;
            foreach (var badge in eligible)
            {
                userBadges.Add(new UserBadge
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    BadgeId = badge.Id,
                    EarnedAt = now.AddDays(-offset * 3),
                    IsDisplayed = true
                });
                offset++;
            }
        }

        await context.UserBadges.AddRangeAsync(userBadges);
        await context.SaveChangesAsync();
    }

    private static async Task SeedUserRanks(NextStepDbContext context)
    {
        var users = await context.Users.ToListAsync();
        var ranks = await context.Ranks.OrderBy(r => r.MinPoints).ToListAsync();
        var userRanks = new List<UserRank>();

        foreach (var user in users)
        {
            var rank = ranks.FirstOrDefault(r => user.NexPoints >= r.MinPoints && user.NexPoints <= r.MaxPoints) ?? ranks.First();
            userRanks.Add(new UserRank
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                RankId = rank.Id,
                CurrentPoints = user.NexPoints,
                AchievedAt = DateTime.UtcNow.AddDays(-10),
                UpdatedAt = DateTime.UtcNow
            });
        }

        await context.UserRanks.AddRangeAsync(userRanks);
        await context.SaveChangesAsync();
    }

    private static async Task SeedProcesses(NextStepDbContext context)
    {
        var categories = await context.Categories.ToListAsync();
        var users = await context.Users.ToListAsync();
        var admin = users.First(u => u.Role == UserRole.Admin);
        var commons = users.Where(u => u.Role == UserRole.Common).ToList();

        Guid Cat(string name) => (categories.FirstOrDefault(c => c.Name == name) ?? categories.First()).Id;
        Guid Author(int i) => i == 0 ? admin.Id : commons[(i - 1) % commons.Count].Id;
        var now = DateTime.UtcNow;

        var definitions = new (string Title, string Sub, string CatName, int AuthorIdx, ProcessStatus Status, string? RejectReason, int DaysAgo, string Steps)[]
        {
            ("Onboarding de Novos Colaboradores", "Integração técnica, cultural e liberação de acessos na 1ª semana", "Recursos Humanos", 0, ProcessStatus.Approved, null, 2,
                "1. Criar conta corporativa, e-mail e acesso SSO no diretório interno.\n2. Enviar kit de boas-vindas e agenda da primeira semana.\n3. Conduzir apresentação das políticas de Segurança & LGPD.\n4. Validar acesso aos repositórios, ferramentas e concluir a primeira atividade na NextStep."),
            ("Deploy Contínuo em Produção (CI/CD)", "Publicação segura de releases com rollback automatizado", "Tecnologia & DevOps", 0, ProcessStatus.Approved, null, 3,
                "1. Abrir Pull Request com revisão obrigatória de ao menos um revisor técnico.\n2. Confirmar execução verde dos testes unitários e build de produção.\n3. Publicar pacote versionado no ambiente de homologação e validar smoke tests.\n4. Liberar em produção monitorando logs, métricas de latência e healthcheck."),
            ("Resposta a Incidentes de Segurança e LGPD", "Protocolo de contenção imediata, auditoria e notificação", "Segurança & LGPD", 0, ProcessStatus.Approved, null, 4,
                "1. Isolar imediatamente credenciais, tokens ou serviços comprometidos.\n2. Abrir sala de crise e coletar evidências e logs de auditoria.\n3. Aplicar correção definitiva e rotacionar chaves afetadas.\n4. Registrar o incidente na Central de Erros Conhecidos e emitir relatório pós-incidente."),
            ("Fluxo de Atendimento e Escalonamento N1 → N2", "Triagem de chamados críticos e cumprimento de SLA", "Atendimento ao Cliente", 1, ProcessStatus.Approved, null, 6,
                "1. Classificar severidade do ticket (Baixa, Moderada, Alta ou Crítica) em até 10 minutos.\n2. Consultar a Base de Conhecimento e Erros Conhecidos antes de escalar.\n3. Coletar evidências mínimas (prints, ID do cliente, horário e payload de erro).\n4. Escalonar para o N2 com diagnóstico resumido e acompanhar até a confirmação do cliente."),
            ("Homologação de Releases e Testes de Regressão", "Checklist obrigatório de QA antes de subir novas funcionalidades", "Qualidade & Auditoria", 2, ProcessStatus.Approved, null, 8,
                "1. Executar suíte de testes funcionais nos fluxos críticos de login, cadastro e relatórios.\n2. Validar responsividade em desktop e dispositivos móveis.\n3. Verificar ausência de erros no console do navegador e respostas HTTP 500.\n4. Emitir parecer de aprovação ou listar bloqueadores com evidências."),
            ("Reembolso de Despesas Corporativas e Viagens", "Prestação de contas, notas fiscais e aprovação financeira", "Financeiro & Compliance", 3, ProcessStatus.Approved, null, 10,
                "1. Anexar comprovantes fiscais legíveis dentro do prazo máximo de 10 dias úteis.\n2. Classificar centro de custo e natureza da despesa no sistema financeiro.\n3. Submeter para validação do gestor direto da área.\n4. Conferir liquidação no fechamento semanal pela controladoria."),
            ("Revisão Editorial e Padronização de SEO", "Conferência de metadados, acessibilidade e identidade verbal", "Marketing & Produto", 4, ProcessStatus.Approved, null, 12,
                "1. Revisar clareza, ortografia e alinhamento com o guia de tom de voz da marca.\n2. Validar hierarquia de títulos (H1/H2/H3), meta description e tag canonical.\n3. Confirmar atributo alt descritivo em todas as imagens e compressão WebP.\n4. Agendar publicação e monitorar indexação nos primeiros 7 dias."),
            ("Rotina de Backup e Teste de Restauração PostgreSQL", "Garantia de integridade e RPO/RTO dos bancos de dados", "Infraestrutura Cloud", 5, ProcessStatus.Approved, null, 14,
                "1. Verificar conclusão automática do snapshot diário criptografado.\n2. Executar restauração mensal em ambiente isolado de validação.\n3. Conferir integridade das tabelas críticas e contagem de registros.\n4. Registrar evidência da restauração no relatório mensal de infraestrutura."),
            ("Integração de Novos Webhooks e Gateways", "Padrão de autenticação HMAC, filas assíncronas e idempotência", "Integrações & APIs", 6, ProcessStatus.Approved, null, 16,
                "1. Validar assinatura criptográfica (HMAC/Token) no cabeçalho de todas as requisições.\n2. Responder HTTP 200 rapidamente e enfileirar processamento pesado em background.\n3. Implementar chave de idempotência para evitar duplicidade em retentativas.\n4. Documentar payloads de exemplo e códigos de erro na Base de Conhecimento."),
            ("Gestão de Acessos e Revisão Trimestral de Permissões", "Princípio do menor privilégio e revogação em desligamentos", "Segurança & LGPD", 0, ProcessStatus.Approved, null, 18,
                "1. Exportar lista ativa de usuários e perfis de acesso dos sistemas internos.\n2. Conferir com cada liderança a necessidade de manutenção de privilégios administrativos.\n3. Revogar imediatamente contas inativas ou de colaboradores desligados.\n4. Arquivar ata de auditoria para conformidade LGPD."),
            ("Abertura e Encerramento de Sprints Ágeis", "Cerimônias, definição de pronto (DoD) e retrospectiva", "Operações & Processos", 7, ProcessStatus.Approved, null, 20,
                "1. Priorizar backlog com histórias refinadas e critérios de aceite claros.\n2. Definir capacidade real do time considerando férias e feriados.\n3. Conduzir daily de até 15 minutos focada em impedimentos.\n4. Realizar review com stakeholders e registrar ações de melhoria na retrospectiva."),
            ("Tratamento de Falhas de Pagamento e Chargeback", "Conciliação bancária e defesa de contestações", "Financeiro & Compliance", 8, ProcessStatus.Approved, null, 22,
                "1. Identificar transações recusadas ou contestadas no relatório diário do gateway.\n2. Reunir comprovantes de entrega, logs de acesso e aceite de termos.\n3. Enviar documentação de defesa dentro do prazo da adquirente.\n4. Atualizar status contábil e notificar a equipe de atendimento."),
            ("Publicação de Campanhas e Aprovação de Peças", "Fluxo entre criação, jurídico e mídia paga", "Marketing & Produto", 9, ProcessStatus.Approved, null, 24,
                "1. Preencher briefing com público-alvo, objetivo, verba e datas de veiculação.\n2. Submeter peças criativas para revisão de marca e conformidade jurídica.\n3. Conferir UTMs, links de destino e rastreamento de conversão.\n4. Publicar campanha e acompanhar indicadores nas primeiras 24 horas."),
            ("Offboarding e Desligamento Seguro", "Devolução de equipamentos e revogação sincronizada de acessos", "Recursos Humanos", 10, ProcessStatus.Approved, null, 26,
                "1. Notificar TI previamente com data e horário exatos do desligamento.\n2. Revogar sessões ativas, e-mail, VPN e chaves de API no momento combinado.\n3. Formalizar checklist de devolução de notebook, crachá e periféricos.\n4. Transferir propriedade de documentos e processos para o responsável da área."),
            ("Monitoramento de Logs e Alertas de Disponibilidade", "Configuração de alarmes proativos de CPU, memória e erros 5xx", "Infraestrutura Cloud", 11, ProcessStatus.Approved, null, 28,
                "1. Configurar thresholds de alerta para CPU > 80%, disco > 85% e taxa de erro 5xx > 1%.\n2. Integrar canal de plantão para recebimento imediato de notificações críticas.\n3. Revisar falsos positivos semanalmente para evitar fadiga de alertas.\n4. Manter runbooks atualizados vinculados a cada tipo de alarme."),
            ("Auditoria de Qualidade em Documentação Interna", "Revisão periódica de processos obsoletos na plataforma", "Qualidade & Auditoria", 12, ProcessStatus.Approved, null, 30,
                "1. Listar processos e artigos sem atualização há mais de 90 dias.\n2. Acionar autores ou gestores responsáveis para validar vigência.\n3. Atualizar instruções, capturas de tela e etapas do checklist.\n4. Arquivar documentos descontinuados indicando o substituto oficial."),
            ("Protocolo de Atendimento VIP e Contas Enterprise", "Priorização e comunicação executiva para clientes estratégicos", "Atendimento ao Cliente", 13, ProcessStatus.Approved, null, 32,
                "1. Identificar tag Enterprise na abertura do chamado e acionar gerente de conta.\n2. Enviar primeira resposta personalizada em até 15 minutos.\n3. Fornecer atualizações a cada 2 horas em incidentes críticos.\n4. Realizar pesquisa de satisfação dedicada após o encerramento."),
            ("Gestão de Mudanças em Banco de Dados (Migrations)", "Scripts idempotentes e janela segura de atualização de schema", "Tecnologia & DevOps", 14, ProcessStatus.Approved, null, 35,
                "1. Escrever scripts DDL idempotentes (IF NOT EXISTS) evitando locks prolongados.\n2. Testar migração em cópia fiel do banco de produção.\n3. Garantir compatibilidade retroativa com a versão anterior da API durante o deploy.\n4. Validar plano de rollback antes da execução em produção."),

            // 4 Processos PENDENTES (aparecem no Painel de Solicitações do ADM!)
            ("Automação de Relatórios Gerenciais Semanais", "Consolidação automática de KPIs operacionais toda segunda-feira", "Operações & Processos", 1, ProcessStatus.Pending, null, 1,
                "1. Extrair indicadores de chamados, SLAs e entregas da semana anterior.\n2. Consolidar painel comparativo por squad.\n3. Enviar resumo executivo para a diretoria até segunda às 10h."),
            ("Checklist de Acessibilidade WCAG 2.1 em Novas Telas", "Garantia de contraste, navegação por teclado e leitores de tela", "Qualidade & Auditoria", 2, ProcessStatus.Pending, null, 1,
                "1. Validar contraste mínimo 4.5:1 em textos e botões.\n2. Testar navegação completa utilizando apenas a tecla Tab.\n3. Conferir rótulos aria-label em botões somente com ícones."),
            ("Rotação Automatizada de Segredos e Chaves de API", "Boas práticas para renovação trimestral de tokens externos", "Segurança & LGPD", 3, ProcessStatus.Pending, null, 2,
                "1. Gerar nova chave no provedor mantendo a antiga ativa por 24h.\n2. Atualizar variáveis de ambiente no servidor e reiniciar serviço.\n3. Revogar chave anterior após confirmar 100% de sucesso nos logs."),
            ("Manual de Uso de IA Generativa no Ambiente Corporativo", "Diretrizes de privacidade e revisão humana de conteúdos gerados por IA", "Tecnologia & DevOps", 4, ProcessStatus.Pending, null, 2,
                "1. Nunca inserir dados pessoais de clientes ou senhas em prompts públicos.\n2. Sempre revisar tecnicamente códigos, SQLs e textos sugeridos pela IA.\n3. Validar aderência às normas internas antes de publicar."),

            // 2 Processos REPROVADOS com RejectionReason (testam notificações de reprovação!)
            ("Solicitação de Férias Sem Aviso Prévio", "Proposta informal de agendamento de folgas", "Recursos Humanos", 1, ProcessStatus.Rejected, "O fluxo precisa incluir aprovação formal do gestor com no mínimo 30 dias de antecedência conforme política de RH.", 3,
                "1. Avisar a equipe no chat.\n2. Registrar ausência na agenda."),
            ("Acesso Direto ao Banco de Produção por Desenvolvedores", "Procedimento de consulta ad-hoc em produção", "Infraestrutura Cloud", 2, ProcessStatus.Rejected, "Por exigência de Segurança & LGPD, consultas manuais devem ocorrer apenas em réplica de leitura mascarada com ticket aprovado.", 4,
                "1. Conectar via cliente SQL.\n2. Rodar consulta direta nas tabelas."),
        };

        var processes = definitions.Select(d => new Process
        {
            Id = Guid.NewGuid(),
            Title = d.Title,
            Subtitle = d.Sub,
            Description = d.Steps,
            CategoryId = Cat(d.CatName),
            AuthorId = Author(d.AuthorIdx),
            Status = d.Status,
            RejectionReason = d.RejectReason,
            CreatedAt = now.AddDays(-d.DaysAgo),
            UpdatedAt = now.AddDays(-Math.Max(0, d.DaysAgo - 1))
        }).ToList();

        await context.Processes.AddRangeAsync(processes);
        await context.SaveChangesAsync();
    }

    private static async Task SeedContents(NextStepDbContext context)
    {
        var categories = await context.Categories.ToListAsync();
        var users = await context.Users.ToListAsync();
        var admin = users.First(u => u.Role == UserRole.Admin);
        var commons = users.Where(u => u.Role == UserRole.Common).ToList();

        Guid Cat(string name) => (categories.FirstOrDefault(c => c.Name == name) ?? categories.First()).Id;
        Guid Author(int i) => i == 0 ? admin.Id : commons[(i - 1) % commons.Count].Id;
        var now = DateTime.UtcNow;

        var items = new (string Title, string Sub, ContentType Type, string CatName, int AuthorIdx, ContentStatus Status, string? RejectReason, int DaysAgo, string Img, string Html)[]
        {
            ("Migração Zero-Downtime para PostgreSQL Gerenciado", "Estratégia Blue-Green com replicação contínua e corte em 6 minutos", ContentType.CaseStudy, "Infraestrutura Cloud", 1, ContentStatus.Approved, null, 2,
                "https://images.unsplash.com/photo-1558494949-ef010cbdcc31?w=600&h=300&fit=crop",
                "<p>Nossa operação precisava migrar o cluster principal de banco de dados sem interromper o atendimento durante o horário comercial.</p><h4>Solução Aplicada</h4><p>Utilizamos replicação lógica contínua, validação automatizada de integridade de linhas e troca de DNS com TTL reduzido para 60 segundos.</p><h4>Resultados</h4><p>Janela de indisponibilidade reduzida de 4 horas estimadas para apenas 6 minutos, com ganho de 38% no tempo médio de resposta das consultas.</p>"),
            ("Redução de 45% no Tempo Médio de Atendimento (TMA)", "Como a centralização de processos e erros conhecidos acelerou o suporte N1", ContentType.CaseStudy, "Atendimento ao Cliente", 2, ContentStatus.Approved, null, 4,
                "https://images.unsplash.com/photo-1552664730-d307ca884978?w=600&h=300&fit=crop",
                "<p>Os analistas N1 levavam em média 22 minutos por chamado repetitivo devido à documentação fragmentada em planilhas e chats antigos.</p><h4>Ações Executadas</h4><p>Catalogamos os 30 incidentes mais frequentes na Base Colaborativa e treinamos a equipe com quizzes semanais direcionados.</p><h4>Impacto Medido</h4><p>Queda de 45% no TMA e aumento do índice de resolução no primeiro contato (FCR) de 61% para 84%.</p>"),
            ("Guia Prático de Segurança em APIs REST e JWT", "Boas práticas de expiração de tokens, CORS e validação de permissões", ContentType.Article, "Segurança & LGPD", 0, ContentStatus.Approved, null, 5,
                "https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=600&h=300&fit=crop",
                "<p>Tokens JWT mal configurados representam um dos principais vetores de escalação de privilégio em aplicações web modernas.</p><h4>Pontos Obrigatórios</h4><ul><li>Validar sempre assinatura, emissor (Issuer) e audiência (Audience).</li><li>Nunca armazenar segredos de assinatura no código-fonte.</li><li>Aplicar autorização explícita por perfil (RBAC) nos endpoints administrativos.</li></ul>"),
            ("Otimização de Webhooks com Filas Assíncronas", "Eliminando timeouts em integrações de pagamento de alto volume", ContentType.CaseStudy, "Integrações & APIs", 3, ContentStatus.Approved, null, 7,
                "https://images.unsplash.com/photo-1518770660439-4636190af475?w=600&h=300&fit=crop",
                "<p>Em datas promocionais, o processamento síncrono de webhooks causava fila acumulada e retentativas em cascata pelo gateway.</p><h4>Arquitetura Adotada</h4><p>Desacoplamos a recepção (HTTP 200 imediato após validação HMAC) do processamento assíncrono com controle de idempotência por <code>event_id</code>.</p>"),
            ("Guia Global de Tom de Voz e Comunicação Corporativa", "Diretrizes editoriais para artigos, manuais e comunicados internos", ContentType.Article, "Marketing & Produto", 4, ContentStatus.Approved, null, 9,
                "https://images.unsplash.com/photo-1455390582262-044cdead277a?w=600&h=300&fit=crop",
                "<p>Uma comunicação clara e padronizada reduz ambiguidades entre áreas técnicas e de negócio.</p><h4>Pilares do Estilo NextStep</h4><ul><li>Frases diretas na voz ativa.</li><li>Listas numeradas para procedimentos sequenciais.</li><li>Glossário objetivo evitando siglas sem explicação.</li></ul>"),
            ("Como Estruturar Checklists Auditáveis de Qualidade", "Reduzindo regressões em entregas contínuas com critérios objetivos", ContentType.Article, "Qualidade & Auditoria", 5, ContentStatus.Approved, null, 11,
                "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=600&h=300&fit=crop",
                "<p>Checklists bem escritos funcionam como rede de segurança antes de cada publicação.</p><h4>Boas Práticas</h4><p>Mantenha entre 4 e 8 itens verificáveis, sempre com evidência esperada clara e responsável definido.</p>"),
            ("Reestruturação do Onboarding: Ramp-up 30% Mais Rápido", "Uso de trilhas práticas de processos e quizzes gamificados na 1ª semana", ContentType.CaseStudy, "Recursos Humanos", 6, ContentStatus.Approved, null, 13,
                "https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=600&h=300&fit=crop",
                "<p>Novos colaboradores levavam em média 3 semanas para realizar entregas autônomas. Com a centralização de processos na NextStep e atividades avaliativas interativas, o tempo caiu para 12 dias úteis.</p>"),
            ("Padrões de Observabilidade: Logs Estruturados e Métricas", "Como acelerar o diagnóstico de incidentes em produção", ContentType.Article, "Tecnologia & DevOps", 7, ContentStatus.Approved, null, 15,
                "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&h=300&fit=crop",
                "<p>Logs estruturados em JSON com <code>traceId</code> permitem correlacionar rapidamente uma falha reportada pelo usuário com a linha exata no backend.</p>"),
            ("Erro 401 Intermitente após Renovação de Sessão", "Sintoma, causa raiz e correção de relógio dessincronizado (clock skew)", ContentType.CommonError, "Segurança & LGPD", 8, ContentStatus.Approved, null, 17,
                "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&h=300&fit=crop",
                "<p><strong>Sintoma:</strong> Usuários recebiam HTTP 401 logo após fazer login em servidores atrás de balanceador.</p><p><strong>Causa Raiz:</strong> Diferença de 3 minutos no relógio NTP entre instâncias da API.</p><p><strong>Solução:</strong> Sincronizar NTP nas instâncias e configurar <code>ClockSkew</code> controlado na validação JWT.</p>"),
            ("Prevenção de Falhas em Conciliação Bancária Automatizada", "Como validar arquivos CNAB e evitar duplicidade de baixa", ContentType.Article, "Financeiro & Compliance", 9, ContentStatus.Approved, null, 19,
                "https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=600&h=300&fit=crop",
                "<p>A validação prévia de hash do arquivo de retorno e controle transacional por lote elimina baixas duplicadas e reduz retrabalho no fechamento mensal.</p>"),
            ("Erro de Encoding UTF-8 em Exportação de Relatórios CSV", "Como garantir acentuação correta ao abrir planilhas no Excel", ContentType.CommonError, "Operações & Processos", 10, ContentStatus.Approved, null, 21,
                "https://images.unsplash.com/photo-1551288049-bebda4e38f71?w=600&h=300&fit=crop",
                "<p><strong>Sintoma:</strong> Caracteres acentuados apareciam corrompidos ao abrir CSVs exportados no Microsoft Excel.</p><p><strong>Solução:</strong> Incluir BOM UTF-8 (<code>\\uFEFF</code>) no início do arquivo gerado e definir separador ponto-e-vírgula para padrão PT-BR.</p>"),
            ("Campanha Q4: Aumento de 28% em Engajamento Interno", "Como a gamificação com NexPoints elevou a participação em treinamentos", ContentType.CaseStudy, "Marketing & Produto", 11, ContentStatus.Approved, null, 23,
                "https://images.unsplash.com/photo-1531403009284-440f080d1e12?w=600&h=300&fit=crop",
                "<p>A introdução de recompensas tangíveis na Loja NexP e emblemas automáticos elevou a taxa de conclusão de atividades de 52% para 89% em dois meses.</p>"),
            ("Boas Práticas de Versionamento Semântico (SemVer)", "Organizando releases MAJOR, MINOR e PATCH em squads ágeis", ContentType.Article, "Tecnologia & DevOps", 12, ContentStatus.Approved, null, 25,
                "https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&h=300&fit=crop",
                "<p>Adotar SemVer combinado com changelog automatizado facilita a comunicação de breaking changes entre frontend, backend e integrações parceiras.</p>"),
            ("Erro de Timeout em Consultas Relacionais Sem Índice", "Diagnóstico com EXPLAIN ANALYZE no PostgreSQL", ContentType.CommonError, "Infraestrutura Cloud", 13, ContentStatus.Approved, null, 27,
                "https://images.unsplash.com/photo-1544197150-b99a580bb7a8?w=600&h=300&fit=crop",
                "<p><strong>Sintoma:</strong> Relatórios com mais de 100 mil linhas excediam 30s.</p><p><strong>Solução:</strong> Criação de índice composto nas colunas de filtro e ordenação (<code>UserId, CreatedAt DESC</code>), reduzindo o tempo para 42ms.</p>"),
            ("Conformidade LGPD no Atendimento ao Cliente", "Como validar identidade do titular antes de fornecer dados cadastrais", ContentType.Article, "Atendimento ao Cliente", 14, ContentStatus.Approved, null, 29,
                "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=600&h=300&fit=crop",
                "<p>Antes de compartilhar informações sensíveis por chat ou telefone, confirme ao menos dois fatores independentes do titular e registre o protocolo no CRM.</p>"),
            ("Padronização de Testes End-to-End em Fluxos Críticos", "Cobertura automatizada de autenticação, aprovações e pontuação", ContentType.CaseStudy, "Qualidade & Auditoria", 15, ContentStatus.Approved, null, 31,
                "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&h=300&fit=crop",
                "<p>Com 18 cenários E2E automatizados rodando antes de cada release, reduzimos em 70% os incidentes pós-deploy em produção.</p>"),

            // 4 Conteúdos PENDENTES (aparecem no Painel de Solicitações do ADM!)
            ("Guia Rápido de Docker Compose para Ambiente Local", "Padronizando o setup de novos desenvolvedores em 5 minutos", ContentType.Article, "Tecnologia & DevOps", 1, ContentStatus.Pending, null, 1,
                "https://images.unsplash.com/photo-1605745341112-85968b19335b?w=600&h=300&fit=crop",
                "<p>Passo a passo para subir PostgreSQL, API .NET e Frontend Vite com um único comando e variáveis padronizadas.</p>"),
            ("Estudo de Caso: Redução de Custos de Cloud em 22%", "Otimização de instâncias ociosas e políticas de lifecycle no storage", ContentType.CaseStudy, "Infraestrutura Cloud", 2, ContentStatus.Pending, null, 1,
                "https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=600&h=300&fit=crop",
                "<p>Revisão trimestral de recursos subutilizados gerou economia mensal recorrente sem perda de performance.</p>"),
            ("Erro de CORS ao Consumir API em Novo Subdomínio", "Como atualizar origens permitidas com segurança", ContentType.CommonError, "Integrações & APIs", 3, ContentStatus.Pending, null, 2,
                "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&h=300&fit=crop",
                "<p>Checklist de validação de cabeçalhos <code>Access-Control-Allow-Origin</code> e preflight <code>OPTIONS</code>.</p>"),
            ("Boas Práticas de Feedback Contínuo 1:1", "Roteiro prático para reuniões de acompanhamento entre líderes e equipe", ContentType.Article, "Recursos Humanos", 4, ContentStatus.Pending, null, 2,
                "https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=600&h=300&fit=crop",
                "<p>Estrutura simples de 30 minutos focada em reconhecimento, bloqueios e plano de desenvolvimento individual.</p>"),

            // 2 Conteúdos REPROVADOS com RejectionReason (testam notificações de reprovação!)
            ("Rascunho Incompleto de Integração Bancária", "Anotações iniciais sem revisão técnica", ContentType.Article, "Financeiro & Compliance", 1, ContentStatus.Rejected, "O conteúdo está incompleto: inclua os códigos de retorno esperados e o passo a passo de tratamento de exceções antes de reenviar.", 2,
                "https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=600&h=300&fit=crop",
                "<p>Texto preliminar em construção.</p>"),
            ("Comparativo Informal de Ferramentas Externas", "Opinião pessoal sem métricas homologadas", ContentType.CaseStudy, "Marketing & Produto", 2, ContentStatus.Rejected, "Para aprovação como Estudo de Caso, apresente métricas reais mensuradas pela equipe e resultados comparativos.", 3,
                "https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&h=300&fit=crop",
                "<p>Resumo breve sem dados quantitativos.</p>"),
        };

        var contents = items.Select(c => new Content
        {
            Id = Guid.NewGuid(),
            Title = c.Title,
            Subtitle = c.Sub,
            Description = c.Html,
            Type = c.Type,
            CategoryId = Cat(c.CatName),
            AuthorId = Author(c.AuthorIdx),
            ImageUrl = c.Img,
            Status = c.Status,
            RejectionReason = c.RejectReason,
            CreatedAt = now.AddDays(-c.DaysAgo),
            UpdatedAt = now.AddDays(-Math.Max(0, c.DaysAgo - 1))
        }).ToList();

        await context.Contents.AddRangeAsync(contents);
        await context.SaveChangesAsync();
    }

    private static async Task SeedQuizzesAndAttempts(NextStepDbContext context)
    {
        var users = await context.Users.ToListAsync();
        var admin = users.First(u => u.Role == UserRole.Admin);
        var commons = users.Where(u => u.Role == UserRole.Common).OrderByDescending(u => u.NexPoints).ToList();
        var processes = await context.Processes.Where(p => p.Status == ProcessStatus.Approved).ToListAsync();
        var firstProcess = processes.FirstOrDefault();
        var now = DateTime.UtcNow;

        var quizSpecs = new (string Title, string Desc, string Category, string Modality, string Source, int Xp, TechnicalLevel Level, int HoursAgo, (string Q, (string Text, bool Correct)[] Opts)[] Questions)[]
        {
            ("Segurança da Informação & Resposta a Incidentes LGPD", "Avaliação prática sobre contenção imediata de vazamentos e conformidade LGPD.", "Segurança & LGPD", "Múltipla Escolha", "Resposta a Incidentes de Segurança e LGPD", 100, TechnicalLevel.Intermediate, 4,
                new (string, (string, bool)[])[]
                {
                    ("Qual é o primeiro passo obrigatório ao identificar um possível vazamento de credencial?", new[] {
                        ("Isolar imediatamente o serviço afetado e revogar/rotacionar a credencial.", true),
                        ("Aguardar o próximo ciclo de deploy semanal para corrigir com calma.", false),
                        ("Notificar primeiro as redes sociais antes de acionar a equipe interna.", false),
                        ("Apagar os logs do servidor para evitar sobrecarga de disco.", false)
                    }),
                    ("Onde devem ser documentados a causa raiz e os aprendizados pós-incidente?", new[] {
                        ("Na Central de Erros Conhecidos e na Base de Conhecimento Colaborativa.", true),
                        ("Apenas em mensagem privada no chat do analista.", false),
                        ("Em planilha local sem backup compartilhado.", false),
                        ("Não é necessário documentar após o serviço voltar ao ar.", false)
                    }),
                    ("Antes de fornecer dados cadastrais a um cliente no suporte, o que é obrigatório pela LGPD?", new[] {
                        ("Confirmar a identidade do titular por ao menos dois fatores independentes.", true),
                        ("Enviar os dados apenas com base no primeiro nome informado.", false),
                        ("Compartilhar a senha atual do usuário para agilizar o atendimento.", false),
                        ("Ignorar validação caso o cliente diga estar com pressa.", false)
                    })
                }),
            ("Deploy Contínuo, CI/CD e Rollback Seguro", "Verificação de domínio sobre revisão de PRs, pipelines e saúde em produção.", "Tecnologia & DevOps", "Múltipla Escolha", "Deploy Contínuo em Produção (CI/CD)", 90, TechnicalLevel.Advanced, 12,
                new (string, (string, bool)[])[]
                {
                    ("O que deve ser validado obrigatoriamente antes de realizar merge na branch principal?", new[] {
                        ("Revisão aprovada no Pull Request e execução bem-sucedida dos testes e build.", true),
                        ("Apenas que o código compila na máquina local do autor.", false),
                        ("Subir direto em produção e testar apenas se algum cliente reclamar.", false),
                        ("Desabilitar testes automatizados para acelerar a entrega.", false)
                    }),
                    ("Qual prática garante migrações de banco mais seguras durante o deploy?", new[] {
                        ("Scripts DDL idempotentes (IF NOT EXISTS) testados previamente em homologação.", true),
                        ("Executar DROP TABLE diretamente em produção sem backup.", false),
                        ("Alterar colunas críticas manualmente sem versionar o script.", false),
                        ("Rodar migrações sem validar compatibilidade com a versão ativa da API.", false)
                    }),
                    ("Após liberar uma release em produção, qual verificação imediata é indispensável?", new[] {
                        ("Validar healthcheck da API, logs de erro 5xx e métricas de latência.", true),
                        ("Encerrar o expediente sem acompanhar o comportamento inicial.", false),
                        ("Limpar todos os logs de auditoria da última semana.", false),
                        ("Desligar os alertas de monitoramento por 48 horas.", false)
                    })
                }),
            ("Onboarding Corporativo & Cultura NextStep", "Conhecimentos essenciais da primeira semana de integração na empresa.", "Recursos Humanos", "Verdadeiro ou Falso", "Onboarding de Novos Colaboradores", 60, TechnicalLevel.Beginner, 24,
                new (string, (string, bool)[])[]
                {
                    ("Na primeira semana, todo novo colaborador deve configurar acesso SSO e revisar as políticas de Segurança & LGPD.", new[] {
                        ("Verdadeiro", true),
                        ("Falso", false)
                    }),
                    ("Colaboradores podem compartilhar suas senhas corporativas com colegas do mesmo time para agilizar tarefas.", new[] {
                        ("Verdadeiro", false),
                        ("Falso", true)
                    }),
                    ("A Central de Processos e a Base de Conhecimento são as fontes oficiais de consulta dos procedimentos internos.", new[] {
                        ("Verdadeiro", true),
                        ("Falso", false)
                    })
                }),
            ("Webhooks, Filas Assíncronas e Idempotência", "Boas práticas para integrações resilientes de alto volume.", "Integrações & APIs", "Múltipla Escolha", "Integração de Novos Webhooks e Gateways", 110, TechnicalLevel.Advanced, 36,
                new (string, (string, bool)[])[]
                {
                    ("Por que devemos responder HTTP 200 rapidamente ao receber um webhook de pagamento?", new[] {
                        ("Para evitar timeouts e retentativas em cascata, processando a carga pesada em fila assíncrona.", true),
                        ("Para ignorar o evento sem validar a assinatura HMAC.", false),
                        ("Porque gateways de pagamento não suportam filas.", false),
                        ("Para economizar espaço em disco no navegador.", false)
                    }),
                    ("Qual o papel da chave de idempotência (event_id) em integrações assíncronas?", new[] {
                        ("Evitar processamento duplicado quando o mesmo evento é reenviado por retentativa.", true),
                        ("Aumentar o tempo de resposta da API propositalmente.", false),
                        ("Substituir a autenticação HTTPS por HTTP simples.", false),
                        ("Excluir o histórico de transações antigas.", false)
                    }),
                    ("Como validar a autenticidade de uma requisição de webhook recebida?", new[] {
                        ("Conferindo a assinatura criptográfica HMAC/Token enviada no cabeçalho.", true),
                        ("Confiando apenas no nome do domínio no corpo do JSON.", false),
                        ("Aceitando qualquer requisição POST sem verificação.", false),
                        ("Solicitando senha de administrador em texto puro na URL.", false)
                    })
                }),
            ("Atendimento N1 → N2 e Cumprimento de SLA", "Triagem ágil, consulta à base e escalonamento assertivo.", "Atendimento ao Cliente", "Múltipla Escolha", "Fluxo de Atendimento e Escalonamento N1 → N2", 80, TechnicalLevel.Beginner, 48,
                new (string, (string, bool)[])[]
                {
                    ("Qual o prazo padrão para classificar a severidade de um novo chamado no N1?", new[] {
                        ("Até 10 minutos após a abertura do ticket.", true),
                        ("Até 48 horas úteis.", false),
                        ("Apenas no final do mês.", false),
                        ("Somente quando o cliente cobrar retorno.", false)
                    }),
                    ("O que o analista deve incluir ao escalonar um chamado para o N2?", new[] {
                        ("Diagnóstico resumido, evidências, ID do cliente, horário e payload de erro.", true),
                        ("Apenas a frase 'não funcionou, favor verificar'.", false),
                        ("Somente o primeiro nome do cliente sem número do protocolo.", false),
                        ("Nenhuma informação, pois o N2 deve perguntar tudo de novo ao cliente.", false)
                    })
                }),
            ("Padronização de SEO, Metadados e Acessibilidade", "Revisão editorial de conteúdo digital e boas práticas de indexação.", "Marketing & Produto", "Múltipla Escolha", "Revisão Editorial e Padronização de SEO", 80, TechnicalLevel.Intermediate, 60,
                new (string, (string, bool)[])[]
                {
                    ("Como configurar corretamente páginas com conteúdo semelhante para evitar penalidade de duplicidade?", new[] {
                        ("Definir a tag rel=\"canonical\" apontando para a URL principal.", true),
                        ("Remover todas as meta tags e títulos da página.", false),
                        ("Duplicar o mesmo texto em cinco URLs diferentes sem referência.", false),
                        ("Bloquear o site inteiro no arquivo robots.txt.", false)
                    }),
                    ("Por que o atributo alt descritivo em imagens é obrigatório na revisão editorial?", new[] {
                        ("Garante acessibilidade para leitores de tela e melhora a indexação em buscadores.", true),
                        ("Aumenta artificialmente o tamanho do arquivo da imagem.", false),
                        ("Serve apenas para alterar a cor da borda da imagem.", false),
                        ("É opcional e não tem efeito em acessibilidade.", false)
                    })
                }),
            ("Compliance Financeiro e Política de Reembolsos", "Regras de comprovação fiscal, prazos e centros de custo.", "Financeiro & Compliance", "Verdadeiro ou Falso", "Reembolso de Despesas Corporativas e Viagens", 70, TechnicalLevel.Beginner, 72,
                new (string, (string, bool)[])[]
                {
                    ("Comprovantes fiscais de despesas corporativas devem ser anexados em até 10 dias úteis para validação.", new[] {
                        ("Verdadeiro", true),
                        ("Falso", false)
                    }),
                    ("Despesas sem nota fiscal ou sem aprovação da liderança são reembolsadas automaticamente.", new[] {
                        ("Verdadeiro", false),
                        ("Falso", true)
                    })
                }),
            ("Qualidade, QA e Homologação de Releases", "Critérios de aceite e validação pré-produção.", "Qualidade & Auditoria", "Múltipla Escolha", "Homologação de Releases e Testes de Regressão", 90, TechnicalLevel.Intermediate, 96,
                new (string, (string, bool)[])[]
                {
                    ("Quais verificações fazem parte do checklist mínimo antes de aprovar uma release?", new[] {
                        ("Fluxos críticos, responsividade mobile/desktop e ausência de erros no console/API.", true),
                        ("Apenas abrir a tela inicial em um único monitor.", false),
                        ("Pular testes em mobile quando houver mudança de layout.", false),
                        ("Aprovar sem evidências desde que o prazo esteja apertado.", false)
                    }),
                    ("Ao encontrar um bug bloqueador em homologação, qual deve ser a conduta do QA?", new[] {
                        ("Reprovar a release documentando passos de reprodução, evidências e impacto.", true),
                        ("Ignorar o bug e liberar para produção mesmo assim.", false),
                        ("Comentar apenas verbalmente sem registrar no card.", false),
                        ("Alterar o banco de produção diretamente.", false)
                    })
                }),
            ("Análise de Cenário: Gestão de Crise em Produção", "Questão dissertativa sobre coordenação de incidente crítico.", "Infraestrutura Cloud", "Dissertativa", "Monitoramento de Logs e Alertas de Disponibilidade", 120, TechnicalLevel.Advanced, 120,
                new (string, (string, bool)[])[]
                {
                    ("Descreva os passos essenciais que você executaria ao receber um alerta de erro 5xx acima de 5% logo após um deploy em produção.", new[] {
                        ("Acionar o canal de resposta rápida, analisar logs estruturados com traceId, executar rollback imediato se confirmado vínculo com a release, validar healthcheck e documentar o pós-incidente na Central de Erros Conhecidos.", true)
                    })
                }),
            ("Rotina de Backup e Restauração PostgreSQL", "Conhecimentos sobre snapshots, RPO/RTO e validação periódica.", "Infraestrutura Cloud", "Verdadeiro ou Falso", "Rotina de Backup e Teste de Restauração PostgreSQL", 85, TechnicalLevel.Intermediate, 144,
                new (string, (string, bool)[])[]
                {
                    ("Apenas gerar backups automáticos é suficiente, dispensando testes periódicos de restauração.", new[] {
                        ("Verdadeiro", false),
                        ("Falso", true)
                    }),
                    ("O teste mensal de restauração deve ocorrer em ambiente isolado validando integridade das tabelas.", new[] {
                        ("Verdadeiro", true),
                        ("Falso", false)
                    })
                }),
            ("Cerimônias Ágeis e Definição de Pronto (DoD)", "Boas práticas de gestão de sprints e melhoria contínua.", "Operações & Processos", "Múltipla Escolha", "Abertura e Encerramento de Sprints Ágeis", 70, TechnicalLevel.Beginner, 168,
                new (string, (string, bool)[])[]
                {
                    ("Qual é o objetivo principal da reunião diária (Daily) na metodologia ágil?", new[] {
                        ("Alinhar progresso em até 15 minutos e identificar impedimentos rapidamente.", true),
                        ("Realizar apresentações longas de 1 hora para a diretoria.", false),
                        ("Substituir toda documentação técnica do projeto.", false),
                        ("Avaliar desempenho individual de forma punitiva.", false)
                    })
                }),
            ("Offboarding Seguro e Princípio do Menor Privilégio", "Controles de acesso em desligamentos e auditorias trimestrais.", "Segurança & LGPD", "Múltipla Escolha", "Offboarding e Desligamento Seguro", 95, TechnicalLevel.Intermediate, 192,
                new (string, (string, bool)[])[]
                {
                    ("Quando devem ser revogados os acessos corporativos em um desligamento?", new[] {
                        ("De forma sincronizada no momento definido junto ao RH e TI, incluindo sessões ativas e chaves de API.", true),
                        ("Apenas 30 dias após o desligamento.", false),
                        ("Somente quando outro colaborador solicitar a mesma licença.", false),
                        ("Não é necessário revogar caso o colaborador devolva o crachá.", false)
                    })
                }),
        };

        var createdQuizzes = new List<Quiz>();
        foreach (var spec in quizSpecs)
        {
            var createdAt = now.AddHours(-spec.HoursAgo);
            var act = new Activity
            {
                Id = Guid.NewGuid(),
                Title = spec.Title,
                Description = spec.Desc,
                Type = spec.Modality.Contains("Dissertativa") ? ActivityType.OpenQuestion : ActivityType.Quiz,
                XpAmount = spec.Xp,
                Level = spec.Level,
                ProcessId = firstProcess?.Id,
                AuthorId = admin.Id,
                CreatedAt = createdAt,
                UpdatedAt = createdAt
            };
            await context.Activities.AddAsync(act);

            var quiz = new Quiz
            {
                Id = Guid.NewGuid(),
                Title = spec.Title,
                Description = $"{spec.Desc}\n||META||{spec.Category}||{spec.Modality}||{spec.Source}",
                ActivityId = act.Id,
                Activity = act,
                CreatedAt = createdAt
            };

            var qEntities = new List<QuizQuestion>();
            for (int qi = 0; qi < spec.Questions.Length; qi++)
            {
                var qSpec = spec.Questions[qi];
                var qq = new QuizQuestion
                {
                    Id = Guid.NewGuid(),
                    QuizId = quiz.Id,
                    QuestionText = qSpec.Q,
                    CreatedAt = createdAt.AddSeconds(qi),
                    Options = qSpec.Opts.Select((o, oi) => new QuizOption
                    {
                        Id = Guid.NewGuid(),
                        OptionText = o.Text,
                        IsCorrect = o.Correct,
                        CreatedAt = createdAt.AddSeconds(qi * 10 + oi)
                    }).ToList()
                };
                qEntities.Add(qq);
            }

            quiz.QuizQuestions = qEntities;
            await context.Quizzes.AddAsync(quiz);
            createdQuizzes.Add(quiz);
        }

        await context.SaveChangesAsync();

        // Vincula colaboradores às atividades + cria tentativas realistas (aprovadas, reprovadas e pendentes de aprovação ADM!)
        var userActivities = new List<UserActivity>();
        var logs = new List<LearningLog>();

        for (int qIdx = 0; qIdx < createdQuizzes.Count; qIdx++)
        {
            var quiz = createdQuizzes[qIdx];
            var assignedCount = Math.Min(commons.Count, 8 + (qIdx % 6));
            var assignedUsers = commons.Skip(qIdx % 4).Take(assignedCount).ToList();

            for (int uIdx = 0; uIdx < assignedUsers.Count; uIdx++)
            {
                var u = assignedUsers[uIdx];
                var hasAnswered = uIdx < assignedCount - 2; // últimos 2 ficam como Pendentes para o ADM ver no Detalhes & Métricas!
                var questions = quiz.QuizQuestions.ToList();
                var totalQ = Math.Max(1, questions.Count);

                // Cria distribuição realista: maioria aprovada (67%-100%), alguns reprovados (33%-50%) para enriquecer métricas e Insights IA!
                var isFailedCase = hasAnswered && ((qIdx + uIdx) % 4 == 2);
                var correctCount = !hasAnswered ? 0 : isFailedCase ? Math.Max(0, totalQ / 2 - (totalQ == 2 ? 1 : 0)) : (uIdx % 2 == 0 ? totalQ : Math.Max(1, totalQ - 1));
                var scorePct = hasAnswered ? (int)Math.Round((double)correctCount / totalQ * 100) : 0;
                var completedAt = now.AddHours(-(qIdx * 6 + uIdx * 2 + 1));

                userActivities.Add(new UserActivity
                {
                    Id = Guid.NewGuid(),
                    UserId = u.Id,
                    ActivityId = quiz.ActivityId,
                    Completed = hasAnswered,
                    Score = scorePct,
                    CompletedAt = hasAnswered ? completedAt : null
                });

                if (hasAnswered)
                {
                    var qaList = questions.Select((qq, idx) =>
                    {
                        var correctOpt = qq.Options.FirstOrDefault(o => o.IsCorrect)?.OptionText ?? "Procedimento oficial";
                        var wrongOpt = qq.Options.FirstOrDefault(o => !o.IsCorrect)?.OptionText ?? "Alternativa incorreta";
                        var isCorrect = idx < correctCount;
                        return new
                        {
                            questionText = qq.QuestionText,
                            userAnswer = isCorrect ? correctOpt : wrongOpt,
                            correctAnswer = correctOpt,
                            isCorrect
                        };
                    }).ToList();

                    var xpEarned = scorePct >= 60 ? (quiz.Activity?.XpAmount ?? 80) : 0;
                    // Deixa 4 tentativas mais recentes como QUIZ_XP_PENDING para o ADM aprovar no Painel de Solicitações!
                    string action;
                    string? rejectionReason = null;
                    if (qIdx < 2 && uIdx < 2 && scorePct >= 60)
                    {
                        action = "QUIZ_XP_PENDING";
                    }
                    else if (qIdx == 2 && uIdx == 1)
                    {
                        action = "QUIZ_XP_REJECTED";
                        rejectionReason = "Tentativa sinalizada para revisão prática com a liderança antes da liberação dos pontos.";
                    }
                    else
                    {
                        action = scorePct >= 60 ? "QUIZ_XP_APPROVED" : "QUIZ_ATTEMPT";
                    }

                    logs.Add(new LearningLog
                    {
                        Id = Guid.NewGuid(),
                        UserId = u.Id,
                        Action = action,
                        Details = JsonSerializer.Serialize(new
                        {
                            quizId = quiz.Id.ToString(),
                            quizTitle = quiz.Title,
                            scorePercentage = scorePct,
                            correctCount,
                            totalQuestions = totalQ,
                            xpEarned,
                            rejectionReason,
                            qaList
                        }),
                        CreatedAt = completedAt
                    });
                }
            }
        }

        // Adiciona revisões de processos (3 pendentes para o ADM aprovar, 2 aprovadas e 1 reprovada)
        if (processes.Count >= 3 && commons.Count >= 4)
        {
            for (int i = 0; i < 3; i++)
            {
                logs.Add(new LearningLog
                {
                    Id = Guid.NewGuid(),
                    UserId = commons[i].Id,
                    Action = "PROCESS_REVIEW_PENDING",
                    Details = JsonSerializer.Serialize(new
                    {
                        processId = processes[i].Id.ToString(),
                        processTitle = processes[i].Title,
                        xpEarned = 25
                    }),
                    CreatedAt = now.AddHours(-(i + 2))
                });
            }

            logs.Add(new LearningLog
            {
                Id = Guid.NewGuid(),
                UserId = commons[0].Id,
                Action = "PROCESS_REVIEW_APPROVED",
                Details = JsonSerializer.Serialize(new
                {
                    processId = processes[3 % processes.Count].Id.ToString(),
                    processTitle = processes[3 % processes.Count].Title,
                    xpEarned = 25
                }),
                CreatedAt = now.AddDays(-1)
            });

            logs.Add(new LearningLog
            {
                Id = Guid.NewGuid(),
                UserId = commons[1].Id,
                Action = "PROCESS_REVIEW_REJECTED",
                Details = JsonSerializer.Serialize(new
                {
                    processId = processes[4 % processes.Count].Id.ToString(),
                    processTitle = processes[4 % processes.Count].Title,
                    xpEarned = 25,
                    rejectionReason = "Etapa de validação final de evidências não foi registrada no chamado."
                }),
                CreatedAt = now.AddHours(-18)
            });
        }

        await context.UserActivities.AddRangeAsync(userActivities);
        await context.LearningLogs.AddRangeAsync(logs);
        await context.SaveChangesAsync();
    }

    private static async Task SeedForumAndKnownErrors(NextStepDbContext context)
    {
        var now = DateTime.UtcNow;
        var q1Id = Guid.NewGuid();
        var q2Id = Guid.NewGuid();
        var q3Id = Guid.NewGuid();
        var q4Id = Guid.NewGuid();
        var q5Id = Guid.NewGuid();
        var q6Id = Guid.NewGuid();
        var q7Id = Guid.NewGuid();
        var q8Id = Guid.NewGuid();

        var questions = new List<ForumQuestion>
        {
            new()
            {
                Id = q1Id, Title = "Como lidar com a latência de webhooks no módulo de pagamentos?",
                Description = "Estamos enfrentando gargalos quando o gateway envia picos de notificações simultâneas para o serviço legado. Qual padrão tem funcionado melhor?",
                Author = "Rafael Oliveira", Tag = "Integrações & APIs", Votes = 18, Views = 64, HasBestAnswer = true, IsKnownError = true, CreatedAt = now.AddHours(-4),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q1Id, Author = "Lucas Gabriel Rocha", Content = "Implementamos fila assíncrona com resposta HTTP 200 imediata após validar HMAC e chave de idempotência pelo event_id. Zerou os timeouts!", Votes = 12, IsSolution = true, CreatedAt = now.AddHours(-3) },
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q1Id, Author = "Fernanda Costa", Content = "Recomendo também configurar Dead Letter Queue (DLQ) para inspecionar eventos que falharem após 3 tentativas.", Votes = 6, IsSolution = false, CreatedAt = now.AddHours(-2) }
                }
            },
            new()
            {
                Id = q2Id, Title = "Dúvida sobre reembolso de IOF e taxas em viagens internacionais",
                Description = "O processo de reembolso informa o teto diário em dólar, mas gostaria de confirmar se o IOF do cartão corporativo entra nesse limite.",
                Author = "Ana Beatriz Silva", Tag = "Financeiro & Compliance", Votes = 11, Views = 38, HasBestAnswer = true, IsKnownError = false, CreatedAt = now.AddHours(-9),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q2Id, Author = "Juliana Martins", Content = "IOF e spread bancário são lançados à parte pela controladoria. O teto diário considera apenas o valor líquido da nota fiscal.", Votes = 8, IsSolution = true, CreatedAt = now.AddHours(-7) }
                }
            },
            new()
            {
                Id = q3Id, Title = "Melhor estratégia para invalidar cache de assets após deploy do frontend",
                Description = "Alguns usuários continuam vendo a versão anterior por alguns minutos após o deploy. Como garantir atualização imediata?",
                Author = "Pedro Henrique Lima", Tag = "Tecnologia & DevOps", Votes = 23, Views = 81, HasBestAnswer = true, IsKnownError = false, CreatedAt = now.AddDays(-1),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q3Id, Author = "Carlos Eduardo Mendes", Content = "Mantenha Cache-Control: no-cache no index.html e cache longo apenas nos arquivos com hash do Vite (dist/assets/*).", Votes = 15, IsSolution = true, CreatedAt = now.AddHours(-20) }
                }
            },
            new()
            {
                Id = q4Id, Title = "Qual o fluxo correto quando um cliente solicita exclusão de dados (LGPD)?",
                Description = "Recebemos um ticket de titular solicitando exclusão total de cadastro. Devemos abrir chamado para Segurança ou tratar direto no N1?",
                Author = "Camila Nogueira", Tag = "Segurança & LGPD", Votes = 14, Views = 49, HasBestAnswer = true, IsKnownError = false, CreatedAt = now.AddDays(-2),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q4Id, Author = "Mariana Duarte", Content = "Confirme a identidade do titular em 2 fatores e escale imediatamente para o comitê de LGPD com prazo legal de 15 dias.", Votes = 9, IsSolution = true, CreatedAt = now.AddDays(-2).AddHours(3) }
                }
            },
            new()
            {
                Id = q5Id, Title = "Sugestão de melhoria no checklist de homologação mobile",
                Description = "Podemos incluir um item fixo para testar modais em telas de 360px de largura antes de aprovar releases?",
                Author = "Larissa Ferreira", Tag = "Qualidade & Auditoria", Votes = 16, Views = 41, HasBestAnswer = false, IsKnownError = false, CreatedAt = now.AddDays(-3),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q5Id, Author = "Bruno Almeida", Content = "Excelente ideia! Isso evitaria quebras de tabela e botões cortados em aparelhos menores.", Votes = 7, IsSolution = false, CreatedAt = now.AddDays(-3).AddHours(4) }
                }
            },
            new()
            {
                Id = q6Id, Title = "Como configurar alertas de disco acima de 85% no PostgreSQL?",
                Description = "Alguém tem o modelo de alerta utilizado pela equipe de Infra para monitorar crescimento de WAL e logs?",
                Author = "Diego Cavalcante", Tag = "Infraestrutura Cloud", Votes = 9, Views = 27, HasBestAnswer = false, IsKnownError = false, CreatedAt = now.AddDays(-4),
                Comments = new List<ForumComment>()
            },
            new()
            {
                Id = q7Id, Title = "Padrão de nomenclatura para campanhas e parâmetros UTM",
                Description = "Devemos usar hífen ou underscore em utm_campaign para manter consistência nos painéis de BI?",
                Author = "Patrícia Barbosa", Tag = "Marketing & Produto", Votes = 7, Views = 22, HasBestAnswer = true, IsKnownError = false, CreatedAt = now.AddDays(-5),
                Comments = new List<ForumComment>
                {
                    new() { Id = Guid.NewGuid(), ForumQuestionId = q7Id, Author = "Maria Clara Santos", Content = "Sempre tudo em minúsculas sem acentos e separado por hífen (ex.: lancamento-q4-2026).", Votes = 5, IsSolution = true, CreatedAt = now.AddDays(-5).AddHours(2) }
                }
            },
            new()
            {
                Id = q8Id, Title = "Dicas para conduzir reuniões 1:1 produtivas em times remotos",
                Description = "Como vocês estruturam a pauta das 1:1 quinzenais para equilibrar acompanhamento técnico e carreira?",
                Author = "Amanda Ribeiro", Tag = "Recursos Humanos", Votes = 12, Views = 36, HasBestAnswer = false, IsKnownError = false, CreatedAt = now.AddDays(-6),
                Comments = new List<ForumComment>()
            },
        };

        await context.ForumQuestions.AddRangeAsync(questions);

        if (!await context.KnownErrors.AnyAsync())
        {
            var errors = new List<KnownError>
            {
                new() { Id = Guid.NewGuid(), Title = "Latência de Webhooks em Pagamentos", Description = "Gargalo de comunicação entre gateway e processamento síncrono em horários de pico.", Type = "error", Category = "Integrações & APIs", Severity = "Crítico", Solution = "Desacoplar recepção com fila assíncrona e validar idempotência via event_id.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Validar assinatura HMAC no cabeçalho.", "Responder HTTP 200 imediatamente e publicar evento na fila.", "Consumir fila com workers dedicados e controle de idempotência." }), Source = "Fórum", RelatedForumId = q1Id, CreatedAt = now.AddHours(-3) },
                new() { Id = Guid.NewGuid(), Title = "Falha de Sincronização de Cache CMS", Description = "Ocorre quando o volume de arquivos temporários ultrapassa 5GB no servidor.", Type = "error", Category = "Infraestrutura Cloud", Severity = "Crítico", Solution = "Executar purga do cache de mídia e reiniciar o worker de sincronização.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Acessar o painel administrativo do servidor.", "Executar expurgo do diretório temporário de cache.", "Validar liberação mínima de 20% do disco e reiniciar workers." }), Source = "Sistema", CreatedAt = now.AddDays(-2) },
                new() { Id = Guid.NewGuid(), Title = "Erro 401 por Dessincronização de Relógio (Clock Skew)", Description = "Tokens JWT recém-emitidos são rejeitados intermitentemente atrás do load balancer.", Type = "error", Category = "Segurança & LGPD", Severity = "Crítico", Solution = "Sincronizar serviço NTP em todas as instâncias da API.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Verificar diferença de horário entre nós com timedatectl.", "Forçar sincronização NTP em todas as instâncias.", "Validar estabilidade da autenticação nos logs." }), Source = "Sistema", CreatedAt = now.AddDays(-4) },
                new() { Id = Guid.NewGuid(), Title = "Erro de Formatação PDF com Imagens CMYK", Description = "Imagens enviadas em perfil CMYK quebram a exportação de relatórios PDF.", Type = "warning", Category = "Marketing & Produto", Severity = "Aviso", Solution = "Converter imagens para perfil sRGB antes do upload.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Abrir imagem no editor gráfico.", "Converter perfil de cor de CMYK para sRGB.", "Exportar em PNG ou WebP e reenviar na plataforma." }), Source = "Sistema", CreatedAt = now.AddDays(-5) },
                new() { Id = Guid.NewGuid(), Title = "Acentuação Corrompida em CSV no Excel", Description = "Arquivos CSV exportados sem BOM UTF-8 exibem caracteres quebrados no Windows.", Type = "warning", Category = "Operações & Processos", Severity = "Aviso", Solution = "Incluir prefixo BOM UTF-8 (\\uFEFF) na geração do arquivo.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Adicionar BOM UTF-8 no início do stream CSV.", "Utilizar ponto-e-vírgula como separador padrão PT-BR.", "Validar abertura direta no Microsoft Excel." }), Source = "Sistema", CreatedAt = now.AddDays(-7) },
                new() { Id = Guid.NewGuid(), Title = "Timeout em Relatórios Sem Índice Composto", Description = "Consultas filtradas por usuário e data excedem 30 segundos em tabelas grandes.", Type = "error", Category = "Tecnologia & DevOps", Severity = "Crítico", Solution = "Criar índice composto (UserId, CreatedAt DESC) no PostgreSQL.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Rodar EXPLAIN ANALYZE na consulta lenta.", "Criar índice composto de forma concorrente (CREATE INDEX CONCURRENTLY).", "Confirmar queda do tempo médio abaixo de 100ms." }), Source = "Sistema", CreatedAt = now.AddDays(-9) },
                new() { Id = Guid.NewGuid(), Title = "Erro 503 em Pico de Demanda da API de IA", Description = "Indisponibilidade temporária do modelo principal durante horários de pico.", Type = "warning", Category = "Tecnologia & DevOps", Severity = "Aviso", Solution = "Retry automático com fallback para modelos Flash-Lite menos congestionados.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Aplicar retry curto (1,2s) em respostas 503/429.", "Acionar fallback automático para gemini-3.5-flash-lite.", "Monitorar logs do GeminiAiService." }), Source = "Sistema", CreatedAt = now.AddDays(-11) },
                new() { Id = Guid.NewGuid(), Title = "Bloqueio de CORS em Novo Subdomínio", Description = "Requisições do frontend falham no preflight OPTIONS após troca de domínio.", Type = "error", Category = "Integrações & APIs", Severity = "Crítico", Solution = "Liberar a nova origem na política de CORS da API e reiniciar serviço.", StepsToFixJson = JsonSerializer.Serialize(new[] { "Verificar erro de CORS no console do navegador.", "Adicionar domínio na política CORS do servidor.", "Testar requisição preflight OPTIONS." }), Source = "Sistema", CreatedAt = now.AddDays(-13) },
            };

            await context.KnownErrors.AddRangeAsync(errors);
        }

        await context.SaveChangesAsync();
    }
}
