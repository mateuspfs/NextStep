using System;
using System.Collections.Generic;
using System.Data;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NextStep.Domain.Entities;
using NextStep.Infrastructure.Data;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class NotificationsController : ControllerBase
{
    private readonly NextStepDbContext _context;

    public NotificationsController(NextStepDbContext context)
    {
        _context = context;
    }

    private async Task EnsureNotificationReadsTableAsync()
    {
        await _context.Database.ExecuteSqlRawAsync(@"
            CREATE TABLE IF NOT EXISTS ""NotificationReads"" (
                ""Id"" uuid PRIMARY KEY,
                ""UserId"" uuid NOT NULL,
                ""NotificationId"" text NOT NULL,
                ""IsRead"" boolean NOT NULL DEFAULT true,
                ""ReadAt"" timestamp without time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE (""UserId"", ""NotificationId"")
            );");
    }

    private async Task<HashSet<string>> GetReadNotificationIdsAsync(Guid userId)
    {
        var readIds = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            await EnsureNotificationReadsTableAsync();
            var conn = _context.Database.GetDbConnection();
            if (conn.State != ConnectionState.Open)
                await conn.OpenAsync();

            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"SELECT ""NotificationId"" FROM ""NotificationReads"" WHERE ""UserId"" = @uid AND ""IsRead"" = true";
            var p = cmd.CreateParameter();
            p.ParameterName = "@uid";
            p.Value = userId;
            cmd.Parameters.Add(p);

            using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync())
            {
                if (!reader.IsDBNull(0))
                    readIds.Add(reader.GetString(0));
            }
        }
        catch
        {
            // ignore if table not ready
        }
        return readIds;
    }

    private static DateTime AsUtc(DateTime dt)
    {
        return dt.Kind == DateTimeKind.Utc ? dt : DateTime.SpecifyKind(dt, DateTimeKind.Utc);
    }

    [HttpGet]
    public async Task<IActionResult> GetMyNotifications()
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId))
            return Unauthorized();

        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            return Unauthorized();

        // Admin não utiliza o sino de notificações
        if (user.Role == UserRole.Admin)
            return Ok(Array.Empty<object>());

        var readIds = await GetReadNotificationIdsAsync(userId);
        var items = new List<NotificationResponseItem>();

        // 1. Pendência de troca de senha temporária
        if (user.MustChangePassword)
        {
            items.Add(new NotificationResponseItem
            {
                Id = "notif-pwd-reset",
                Title = "Pendência: Redefinir Senha Temporária",
                Description = "Você está usando uma senha temporária gerada pelo Admin. Clique aqui para definir sua senha pessoal.",
                Path = "/profile?tab=settings",
                Variant = "warning",
                IsRead = readIds.Contains("notif-pwd-reset"),
                CreatedAt = DateTime.UtcNow
            });
        }

        // 2. Conteúdos da Base de Conhecimento submetidos pelo usuário (aprovados e reprovados)
        var myContents = await _context.Contents.AsNoTracking()
            .Where(c => c.AuthorId == userId && (c.Status == ContentStatus.Approved || c.Status == ContentStatus.Rejected))
            .OrderByDescending(c => c.UpdatedAt)
            .Take(8)
            .ToListAsync();

        foreach (var c in myContents)
        {
            var approved = c.Status == ContentStatus.Approved;
            var id = $"notif-my-cont-{c.Id}-{(int)c.Status}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = approved ? "Conteúdo Aprovado (+50 NexP)" : "Conteúdo Reprovado pelo ADM",
                Description = !approved && !string.IsNullOrWhiteSpace(c.RejectionReason)
                    ? $"\"{c.Title}\" — Motivo: {c.RejectionReason}"
                    : $"\"{c.Title}\" foi {(approved ? "publicado na Base de Conhecimento" : "reprovado pela Administração")}.",
                Path = "/profile?tab=submissions",
                Variant = approved ? "approved" : "rejected",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(c.UpdatedAt != default ? c.UpdatedAt : c.CreatedAt)
            });
        }

        // 3. Processos submetidos pelo usuário (aprovados e reprovados)
        var myProcesses = await _context.Processes.AsNoTracking()
            .Where(p => p.AuthorId == userId && (p.Status == ProcessStatus.Approved || p.Status == ProcessStatus.Rejected))
            .OrderByDescending(p => p.UpdatedAt)
            .Take(8)
            .ToListAsync();

        foreach (var p in myProcesses)
        {
            var approved = p.Status == ProcessStatus.Approved;
            var id = $"notif-my-proc-{p.Id}-{p.Status}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = approved ? "Processo Aprovado (+50 NexP)" : "Processo Reprovado pelo ADM",
                Description = !approved && !string.IsNullOrWhiteSpace(p.RejectionReason)
                    ? $"\"{p.Title}\" — Motivo: {p.RejectionReason}"
                    : $"\"{p.Title}\" foi {(approved ? "homologado na Central de Processos" : "reprovado pela Administração")}.",
                Path = "/processes",
                Variant = approved ? "approved" : "rejected",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(p.UpdatedAt != default ? p.UpdatedAt : p.CreatedAt)
            });
        }

        // 4. Revisões de Processos e Pontuações de Atividades (aprovadas e reprovadas)
        var userLogs = await _context.LearningLogs.AsNoTracking()
            .Where(l => l.UserId == userId &&
                        (l.Action == "PROCESS_REVIEW_APPROVED" ||
                         l.Action == "PROCESS_REVIEW_REJECTED" ||
                         l.Action == "QUIZ_XP_APPROVED" ||
                         l.Action == "QUIZ_XP_REJECTED"))
            .OrderByDescending(l => l.CreatedAt)
            .Take(12)
            .ToListAsync();

        foreach (var log in userLogs)
        {
            var id = $"notif-log-{log.Id}-{log.Action}";
            string titleStr = string.Empty;
            string? reason = null;
            int xp = 0;

            if (!string.IsNullOrWhiteSpace(log.Details))
            {
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                    if (doc.TryGetProperty("processTitle", out var pt)) titleStr = pt.GetString() ?? "";
                    else if (doc.TryGetProperty("quizTitle", out var qt)) titleStr = qt.GetString() ?? "";
                    if (doc.TryGetProperty("xpEarned", out var xpEl)) xp = xpEl.GetInt32();
                    if (doc.TryGetProperty("rejectionReason", out var rr)) reason = rr.GetString();
                }
                catch { }
            }

            if (log.Action is "PROCESS_REVIEW_APPROVED" or "PROCESS_REVIEW_REJECTED")
            {
                var approved = log.Action == "PROCESS_REVIEW_APPROVED";
                var procName = string.IsNullOrWhiteSpace(titleStr) ? "Processo" : titleStr;
                var xpVal = xp > 0 ? xp : 25;
                items.Add(new NotificationResponseItem
                {
                    Id = id,
                    Title = approved ? $"Revisão Aprovada (+{xpVal} NexP)" : "Revisão de Processo Reprovada",
                    Description = !approved && !string.IsNullOrWhiteSpace(reason)
                        ? $"\"{procName}\" — Motivo: {reason}"
                        : $"Revisão de \"{procName}\" {(approved ? "aprovada pelo ADM" : "reprovada pela Administração")}.",
                    Path = "/processes",
                    Variant = approved ? "approved" : "rejected",
                    IsRead = readIds.Contains(id),
                    CreatedAt = AsUtc(log.CreatedAt)
                });
            }
            else
            {
                var approved = log.Action == "QUIZ_XP_APPROVED";
                var quizName = string.IsNullOrWhiteSpace(titleStr) ? "Atividade" : titleStr;
                items.Add(new NotificationResponseItem
                {
                    Id = id,
                    Title = approved ? $"NexPoints Aprovados (+{xp} NexP)" : "Pontuação de Atividade Reprovada",
                    Description = !approved && !string.IsNullOrWhiteSpace(reason)
                        ? $"\"{quizName}\" — Motivo: {reason}"
                        : approved
                            ? $"Seus +{xp} NexP da atividade \"{quizName}\" foram creditados."
                            : $"A pontuação da atividade \"{quizName}\" foi reprovada pelo ADM.",
                    Path = "/training",
                    Variant = approved ? "approved" : "rejected",
                    IsRead = readIds.Contains(id),
                    CreatedAt = AsUtc(log.CreatedAt)
                });
            }
        }

        // 5. Emblemas recentes conquistados
        var recentBadges = await _context.UserBadges.AsNoTracking()
            .Include(ub => ub.Badge)
            .Where(ub => ub.UserId == userId)
            .OrderByDescending(ub => ub.EarnedAt)
            .Take(3)
            .ToListAsync();

        foreach (var ub in recentBadges)
        {
            var id = $"notif-badge-{ub.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = $"Novo Emblema: {ub.Badge?.Name ?? "Conquista"}",
                Description = ub.Badge?.Description ?? "Você desbloqueou um novo emblema na plataforma!",
                Path = "/profile?tab=badges",
                Variant = "approved",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(ub.EarnedAt)
            });
        }

        // 6. Novidades recentes nos módulos principais
        var latestProcess = await _context.Processes.AsNoTracking()
            .Include(p => p.Category)
            .Where(p => p.Status == ProcessStatus.Approved)
            .OrderByDescending(p => p.CreatedAt)
            .FirstOrDefaultAsync();
        if (latestProcess != null)
        {
            var id = $"notif-proc-{latestProcess.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = "Processo Homologado",
                Description = $"{latestProcess.Title} ({latestProcess.Category?.Name ?? "Processos"}) está ativo na Central de Processos.",
                Path = "/processes",
                Variant = "info",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(latestProcess.CreatedAt)
            });
        }

        var latestContent = await _context.Contents.AsNoTracking()
            .Include(c => c.Category)
            .Where(c => c.Status == ContentStatus.Approved)
            .OrderByDescending(c => c.CreatedAt)
            .FirstOrDefaultAsync();
        if (latestContent != null)
        {
            var id = $"notif-kb-{latestContent.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = "Novo Conteúdo na Base de Conhecimento",
                Description = $"{latestContent.Title} ({latestContent.Category?.Name ?? "Geral"})",
                Path = "/knowledge",
                Variant = "info",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(latestContent.CreatedAt)
            });
        }

        var latestError = await _context.KnownErrors.AsNoTracking()
            .OrderByDescending(e => e.CreatedAt)
            .FirstOrDefaultAsync();
        if (latestError != null)
        {
            var id = $"notif-err-{latestError.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = "Erro Conhecido Registrado",
                Description = $"{latestError.Title} ({latestError.Category})",
                Path = "/knowledge",
                Variant = "warning",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(latestError.CreatedAt)
            });
        }

        var latestForum = await _context.ForumQuestions.AsNoTracking()
            .OrderByDescending(f => f.CreatedAt)
            .FirstOrDefaultAsync();
        if (latestForum != null)
        {
            var id = $"notif-forum-{latestForum.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = "Nova Discussão no Fórum",
                Description = $"{latestForum.Title} ({latestForum.Tag})",
                Path = "/forum",
                Variant = "info",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(latestForum.CreatedAt)
            });
        }

        var latestQuiz = await _context.Quizzes.AsNoTracking()
            .OrderByDescending(q => q.CreatedAt)
            .FirstOrDefaultAsync();
        if (latestQuiz != null)
        {
            var id = $"notif-quiz-{latestQuiz.Id}";
            items.Add(new NotificationResponseItem
            {
                Id = id,
                Title = "Atividade Disponível",
                Description = $"{latestQuiz.Title} está disponível em Atividades.",
                Path = "/training",
                Variant = "info",
                IsRead = readIds.Contains(id),
                CreatedAt = AsUtc(latestQuiz.CreatedAt)
            });
        }

        // Retorna apenas as não lidas (isRead == false), ordenadas da mais recente para a mais antiga
        var unread = items
            .Where(n => !n.IsRead)
            .OrderByDescending(n => n.CreatedAt)
            .Select(n => new
            {
                id = n.Id,
                title = n.Title,
                description = n.Description,
                path = n.Path,
                variant = n.Variant,
                isRead = n.IsRead,
                createdAt = DateTime.SpecifyKind(n.CreatedAt, DateTimeKind.Utc).ToString("O")
            })
            .ToList();

        return Ok(unread);
    }

    [HttpPost("read")]
    public async Task<IActionResult> MarkAsRead([FromBody] MarkNotificationReadRequest request)
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId))
            return Unauthorized();

        if (string.IsNullOrWhiteSpace(request.NotificationId))
            return BadRequest(new { message = "NotificationId é obrigatório." });

        await EnsureNotificationReadsTableAsync();
        await UpsertReadAsync(userId, request.NotificationId.Trim());
        return Ok(new { id = request.NotificationId.Trim(), isRead = true });
    }

    [HttpPost("read-all")]
    public async Task<IActionResult> MarkAllAsRead([FromBody] MarkAllNotificationsReadRequest request)
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId))
            return Unauthorized();

        await EnsureNotificationReadsTableAsync();
        var ids = (request.NotificationIds ?? new List<string>())
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .Select(s => s.Trim())
            .Distinct()
            .ToList();

        foreach (var notifId in ids)
        {
            await UpsertReadAsync(userId, notifId);
        }

        return Ok(new { markedCount = ids.Count, isRead = true });
    }

    private async Task UpsertReadAsync(Guid userId, string notificationId)
    {
        var conn = _context.Database.GetDbConnection();
        if (conn.State != ConnectionState.Open)
            await conn.OpenAsync();

        using var cmd = conn.CreateCommand();
        cmd.CommandText = @"
            INSERT INTO ""NotificationReads"" (""Id"", ""UserId"", ""NotificationId"", ""IsRead"", ""ReadAt"")
            VALUES (@id, @uid, @nid, true, CURRENT_TIMESTAMP)
            ON CONFLICT (""UserId"", ""NotificationId"")
            DO UPDATE SET ""IsRead"" = true, ""ReadAt"" = CURRENT_TIMESTAMP";

        var pId = cmd.CreateParameter(); pId.ParameterName = "@id"; pId.Value = Guid.NewGuid(); cmd.Parameters.Add(pId);
        var pUid = cmd.CreateParameter(); pUid.ParameterName = "@uid"; pUid.Value = userId; cmd.Parameters.Add(pUid);
        var pNid = cmd.CreateParameter(); pNid.ParameterName = "@nid"; pNid.Value = notificationId; cmd.Parameters.Add(pNid);

        await cmd.ExecuteNonQueryAsync();
    }

    private class NotificationResponseItem
    {
        public string Id { get; set; } = string.Empty;
        public string Title { get; set; } = string.Empty;
        public string Description { get; set; } = string.Empty;
        public string Path { get; set; } = "/";
        public string Variant { get; set; } = "info";
        public bool IsRead { get; set; }
        public DateTime CreatedAt { get; set; }
    }
}

public class MarkNotificationReadRequest
{
    public string NotificationId { get; set; } = string.Empty;
}

public class MarkAllNotificationsReadRequest
{
    public List<string>? NotificationIds { get; set; }
}
