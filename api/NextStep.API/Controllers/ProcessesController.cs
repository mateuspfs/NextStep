using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NextStep.Application.Interfaces.Services;
using NextStep.Domain.Entities;
using NextStep.Infrastructure.Data;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class ProcessesController : ControllerBase
{
    private readonly NextStepDbContext _context;
    private readonly IUserStatsService _userStatsService;

    public ProcessesController(NextStepDbContext context, IUserStatsService userStatsService)
    {
        _context = context;
        _userStatsService = userStatsService;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetAll([FromQuery] bool includeAll = false)
    {
        if (!await _context.Processes.AnyAsync())
        {
            await EnsureDefaultProcessesSeededAsync();
        }

        var query = _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .AsQueryable();

        if (!includeAll)
        {
            query = query.Where(p => p.Status == ProcessStatus.Approved);
        }

        var processes = await query
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();

        var result = processes.Select(MapProcess).ToList();
        return Ok(result);
    }

    [HttpGet("pending")]
    [AllowAnonymous]
    public async Task<IActionResult> GetPending()
    {
        var pending = await _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .Where(p => p.Status == ProcessStatus.Pending)
            .OrderBy(p => p.CreatedAt)
            .ToListAsync();

        return Ok(pending.Select(MapProcess).ToList());
    }

    [HttpPost("{id:guid}/approve")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Approve(Guid id)
    {
        var process = await _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .FirstOrDefaultAsync(p => p.Id == id);
        if (process == null) return NotFound();

        var wasPending = process.Status == ProcessStatus.Pending;
        process.Status = ProcessStatus.Approved;
        process.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        if (wasPending && process.AuthorId != Guid.Empty)
        {
            await _userStatsService.AddXpAsync(process.AuthorId, 50);
        }

        return Ok(MapProcess(process));
    }

    [HttpPost("{id:guid}/reject")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Reject(Guid id, [FromBody] ProcessRejectRequest? request = null)
    {
        var process = await _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .FirstOrDefaultAsync(p => p.Id == id);
        if (process == null) return NotFound();

        process.Status = ProcessStatus.Rejected;
        process.RejectionReason = string.IsNullOrWhiteSpace(request?.Reason) ? null : request.Reason.Trim();
        process.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();
        return Ok(MapProcess(process));
    }

    [HttpGet("my-submissions")]
    [Authorize]
    public async Task<IActionResult> GetMySubmissions()
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId)) return Unauthorized();

        var list = await _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .Where(p => p.AuthorId == userId)
            .OrderByDescending(p => p.UpdatedAt)
            .ToListAsync();

        return Ok(list.Select(MapProcess).ToList());
    }

    // Dashboard Config (Processo em destaque + 5 Principais Processos sincronizados do Admin para todos)
    [HttpGet("dashboard-config")]
    [AllowAnonymous]
    public async Task<IActionResult> GetDashboardConfig()
    {
        var config = await _context.DashboardConfigs
            .AsNoTracking()
            .FirstOrDefaultAsync(c => c.Id == 1);

        var mainProcessIds = new List<string>();
        if (!string.IsNullOrWhiteSpace(config?.MainProcessIdsJson))
        {
            try
            {
                mainProcessIds = JsonSerializer.Deserialize<List<string>>(config.MainProcessIdsJson) ?? new List<string>();
            }
            catch
            {
                mainProcessIds = new List<string>();
            }
        }

        return Ok(new
        {
            featuredProcessId = config?.FeaturedProcessId,
            mainProcessIds
        });
    }

    [HttpPut("dashboard-config")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> SaveDashboardConfig([FromBody] SaveDashboardConfigRequest request)
    {
        var featured = string.IsNullOrWhiteSpace(request.FeaturedProcessId) ? null : request.FeaturedProcessId.Trim();
        var mainIds = (request.MainProcessIds ?? new List<string>()).Where(s => !string.IsNullOrWhiteSpace(s)).Take(5).ToList();
        var mainJson = JsonSerializer.Serialize(mainIds);

        var config = await _context.DashboardConfigs.FirstOrDefaultAsync(c => c.Id == 1);
        if (config == null)
        {
            config = new DashboardConfig
            {
                Id = 1,
                FeaturedProcessId = featured,
                MainProcessIdsJson = mainJson,
                UpdatedAt = DateTime.UtcNow
            };
            _context.DashboardConfigs.Add(config);
        }
        else
        {
            config.FeaturedProcessId = featured;
            config.MainProcessIdsJson = mainJson;
            config.UpdatedAt = DateTime.UtcNow;
        }

        await _context.SaveChangesAsync();

        return Ok(new { featuredProcessId = featured, mainProcessIds = mainIds });
    }

    // Revisão de Processo (1x por usuário por processo, NexPoints somente após aprovação do Admin)
    [HttpPost("{id:guid}/complete-review")]
    [Authorize]
    public async Task<IActionResult> CompleteProcessReview(Guid id)
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId)) return Unauthorized();

        var process = await _context.Processes.FirstOrDefaultAsync(p => p.Id == id);
        if (process == null) return NotFound(new { message = "Processo não encontrado." });

        var existingLogs = await _context.LearningLogs
            .Where(l => l.UserId == userId &&
                        (l.Action == "PROCESS_REVIEW_PENDING" || l.Action == "PROCESS_REVIEW_APPROVED"))
            .ToListAsync();

        var processIdStr = id.ToString();
        var alreadyDone = existingLogs.Any(l => !string.IsNullOrWhiteSpace(l.Details) && l.Details.Contains(processIdStr, StringComparison.OrdinalIgnoreCase));
        if (alreadyDone)
        {
            return BadRequest(new { message = "Você já concluiu ou enviou a revisão deste processo. Cada processo pontua apenas uma vez." });
        }

        var payload = JsonSerializer.Serialize(new
        {
            processId = processIdStr,
            processTitle = process.Title,
            xpEarned = 25
        });

        var reviewLog = new LearningLog
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Action = "PROCESS_REVIEW_PENDING",
            Details = payload,
            CreatedAt = DateTime.UtcNow
        };
        await _context.LearningLogs.AddAsync(reviewLog);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            id = reviewLog.Id,
            status = "Pending",
            xpAmount = 25,
            message = "Revisão concluída! +25 NexPoints enviados para aprovação do Administrador.",
            processId = processIdStr,
            xpPending = 25
        });
    }

    [HttpGet("my-reviews")]
    [Authorize]
    public async Task<IActionResult> GetMyReviews()
    {
        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        if (!Guid.TryParse(userIdStr, out var userId)) return Unauthorized();

        var logs = await _context.LearningLogs
            .Where(l => l.UserId == userId &&
                        (l.Action == "PROCESS_REVIEW_PENDING" || l.Action == "PROCESS_REVIEW_APPROVED" || l.Action == "PROCESS_REVIEW_REJECTED"))
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync();

        var result = new List<object>();
        foreach (var log in logs)
        {
            string processId = string.Empty;
            string processTitle = "Processo";
            string? rejectionReason = null;
            int xpEarned = 25;

            if (!string.IsNullOrWhiteSpace(log.Details))
            {
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                    if (doc.TryGetProperty("processId", out var pid)) processId = pid.GetString() ?? "";
                    if (doc.TryGetProperty("processTitle", out var pt)) processTitle = pt.GetString() ?? processTitle;
                    if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
                    if (doc.TryGetProperty("rejectionReason", out var rr)) rejectionReason = rr.GetString();
                }
                catch { }
            }

            result.Add(new
            {
                id = log.Id,
                processId,
                processTitle,
                xpAmount = xpEarned,
                xpEarned,
                status = log.Action == "PROCESS_REVIEW_APPROVED" ? "Approved" : log.Action == "PROCESS_REVIEW_REJECTED" ? "Rejected" : "Pending",
                rejectionReason,
                createdAt = log.CreatedAt
            });
        }

        return Ok(result);
    }

    [HttpGet("pending-reviews")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetPendingReviews([FromQuery] bool includeAll = false)
    {
        var query = _context.LearningLogs
            .Include(l => l.User)
            .AsQueryable();

        if (includeAll)
        {
            query = query.Where(l =>
                l.Action == "PROCESS_REVIEW_PENDING" ||
                l.Action == "PROCESS_REVIEW_APPROVED" ||
                l.Action == "PROCESS_REVIEW_REJECTED");
        }
        else
        {
            query = query.Where(l => l.Action == "PROCESS_REVIEW_PENDING");
        }

        var logs = await query
            .OrderBy(l => l.CreatedAt)
            .ToListAsync();

        var result = new List<object>();
        foreach (var log in logs)
        {
            string processId = string.Empty;
            string processTitle = "Revisão de Processo";
            string? rejectionReason = null;
            int xpEarned = 25;

            if (!string.IsNullOrWhiteSpace(log.Details))
            {
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                    if (doc.TryGetProperty("processId", out var pid)) processId = pid.GetString() ?? "";
                    if (doc.TryGetProperty("processTitle", out var pt)) processTitle = pt.GetString() ?? processTitle;
                    if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
                    if (doc.TryGetProperty("rejectionReason", out var rr)) rejectionReason = rr.GetString();
                }
                catch { }
            }

            var status = log.Action == "PROCESS_REVIEW_APPROVED"
                ? "Approved"
                : log.Action == "PROCESS_REVIEW_REJECTED"
                    ? "Rejected"
                    : "Pending";

            result.Add(new
            {
                id = log.Id,
                userId = log.UserId,
                userName = log.User?.FullName ?? "Colaborador",
                userEmail = log.User?.Email ?? "",
                userPhoto = log.User?.PhotoUrl,
                userPoints = log.User?.NexPoints ?? 0,
                processId,
                processTitle,
                xpAmount = xpEarned,
                xpEarned,
                status,
                rejectionReason,
                createdAt = log.CreatedAt
            });
        }

        return Ok(result);
    }

    [HttpPost("reviews/{logId:guid}/approve")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ApproveProcessReview(Guid logId)
    {
        var log = await _context.LearningLogs.FirstOrDefaultAsync(l => l.Id == logId);
        if (log == null) return NotFound(new { message = "Solicitação de revisão não encontrada." });
        if (log.Action != "PROCESS_REVIEW_PENDING")
            return BadRequest(new { message = "Esta revisão já foi processada." });

        int xpEarned = 25;
        if (!string.IsNullOrWhiteSpace(log.Details))
        {
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
            }
            catch { }
        }

        log.Action = "PROCESS_REVIEW_APPROVED";
        log.CreatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        if (xpEarned > 0)
        {
            await _userStatsService.AddXpAsync(log.UserId, xpEarned);
        }

        return Ok(new { message = "Revisão de processo aprovada e NexPoints creditados!", xpCredited = xpEarned });
    }

    [HttpPost("reviews/{logId:guid}/reject")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RejectProcessReview(Guid logId, [FromBody] ProcessRejectRequest? request = null)
    {
        var log = await _context.LearningLogs.FirstOrDefaultAsync(l => l.Id == logId);
        if (log == null) return NotFound(new { message = "Solicitação de revisão não encontrada." });
        if (log.Action != "PROCESS_REVIEW_PENDING")
            return BadRequest(new { message = "Esta revisão já foi processada." });

        string processId = "";
        string processTitle = "Revisão de Processo";
        int xpEarned = 25;
        if (!string.IsNullOrWhiteSpace(log.Details))
        {
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                if (doc.TryGetProperty("processId", out var pid)) processId = pid.GetString() ?? "";
                if (doc.TryGetProperty("processTitle", out var pt)) processTitle = pt.GetString() ?? processTitle;
                if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
            }
            catch { }
        }

        log.Action = "PROCESS_REVIEW_REJECTED";
        log.CreatedAt = DateTime.UtcNow;
        log.Details = JsonSerializer.Serialize(new
        {
            processId,
            processTitle,
            xpEarned,
            rejectionReason = string.IsNullOrWhiteSpace(request?.Reason) ? "Reprovado pela Administração." : request.Reason.Trim()
        });
        await _context.SaveChangesAsync();

        return Ok(new { message = "Revisão de processo reprovada." });
    }

    [HttpPost]
    [AllowAnonymous]
    public async Task<IActionResult> Create([FromBody] CreateProcessRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title) || string.IsNullOrWhiteSpace(request.Description))
        {
            return BadRequest(new { message = "Título e descrição são obrigatórios." });
        }

        var categoryName = string.IsNullOrWhiteSpace(request.Category) ? "Editorial" : request.Category.Trim();
        var category = await _context.Categories.FirstOrDefaultAsync(c => c.Name == categoryName);
        if (category == null)
        {
            category = new Category
            {
                Id = Guid.NewGuid(),
                Name = categoryName,
                Description = $"Processos de {categoryName}",
                CreatedAt = DateTime.UtcNow
            };
            await _context.Categories.AddAsync(category);
            await _context.SaveChangesAsync();
        }

        var userIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        User? author = null;
        if (Guid.TryParse(userIdStr, out var parsedUserId))
        {
            author = await _context.Users.FindAsync(parsedUserId);
        }

        if (author == null)
        {
            author = await _context.Users.FirstOrDefaultAsync();
            if (author == null)
            {
                return BadRequest(new { message = "Nenhum usuário base encontrado." });
            }
        }

        var steps = request.Steps != null && request.Steps.Any(s => !string.IsNullOrWhiteSpace(s))
            ? request.Steps.Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s.Trim()).ToList()
            : new List<string>
            {
                "Etapa inicial de solicitação e triagem",
                "Processamento e execução operacional padronizada",
                "Revisão técnica e homologação de qualidade"
            };

        var storedDescription = request.Description.Trim() + "\n||STEPS||" + string.Join("||", steps);

        var isAdmin = author.Role == UserRole.Admin || User.IsInRole("Admin");

        var process = new Process
        {
            Id = Guid.NewGuid(),
            Title = request.Title.Trim(),
            Subtitle = string.IsNullOrWhiteSpace(request.Subtitle) ? "Processo operacional documentado" : request.Subtitle.Trim(),
            Description = storedDescription,
            CategoryId = category.Id,
            Category = category,
            AuthorId = author.Id,
            Author = author,
            Status = isAdmin ? ProcessStatus.Approved : ProcessStatus.Pending,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _context.Processes.AddAsync(process);
        await _context.SaveChangesAsync();

        return Ok(MapProcess(process));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Update(Guid id, [FromBody] CreateProcessRequest request)
    {
        var process = await _context.Processes
            .Include(p => p.Category)
            .Include(p => p.Author)
            .FirstOrDefaultAsync(p => p.Id == id);

        if (process == null) return NotFound();

        if (!string.IsNullOrWhiteSpace(request.Title))
        {
            process.Title = request.Title.Trim();
        }
        if (!string.IsNullOrWhiteSpace(request.Subtitle))
        {
            process.Subtitle = request.Subtitle.Trim();
        }
        if (!string.IsNullOrWhiteSpace(request.Category))
        {
            var catName = request.Category.Trim();
            var category = await _context.Categories.FirstOrDefaultAsync(c => c.Name == catName);
            if (category == null)
            {
                category = new Category
                {
                    Id = Guid.NewGuid(),
                    Name = catName,
                    Description = $"Processos de {catName}",
                    CreatedAt = DateTime.UtcNow
                };
                await _context.Categories.AddAsync(category);
                await _context.SaveChangesAsync();
            }
            process.CategoryId = category.Id;
            process.Category = category;
        }

        var steps = request.Steps != null && request.Steps.Any(s => !string.IsNullOrWhiteSpace(s))
            ? request.Steps.Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s.Trim()).ToList()
            : new List<string>
            {
                "Etapa inicial de solicitação e triagem",
                "Processamento e execução operacional padronizada",
                "Revisão técnica e homologação de qualidade"
            };

        process.Description = (request.Description ?? string.Empty).Trim() + "\n||STEPS||" + string.Join("||", steps);
        process.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(MapProcess(process));
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var process = await _context.Processes.FindAsync(id);
        if (process == null) return NotFound();

        _context.Processes.Remove(process);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    private async Task EnsureDefaultProcessesSeededAsync()
    {
        var categories = await _context.Categories.ToListAsync();
        var users = await _context.Users.ToListAsync();
        if (!categories.Any() || !users.Any()) return;

        var editorial = categories.FirstOrDefault(c => c.Name == "Editorial") ?? categories.First();
        var tecnico = categories.FirstOrDefault(c => c.Name == "Técnico") ?? categories.First();
        var seguranca = categories.FirstOrDefault(c => c.Name == "Segurança") ?? categories.First();

        var financeiro = categories.FirstOrDefault(c => c.Name == "Financeiro");
        if (financeiro == null)
        {
            financeiro = new Category
            {
                Id = Guid.NewGuid(),
                Name = "Financeiro",
                Description = "Processos financeiros, controladoria e repasses",
                CreatedAt = DateTime.UtcNow
            };
            await _context.Categories.AddAsync(financeiro);
            await _context.SaveChangesAsync();
        }

        var ana = users.FirstOrDefault(u => u.FullName.Contains("Ana")) ?? users.First();
        var carlos = users.FirstOrDefault(u => u.FullName.Contains("Carlos")) ?? users.First();
        var maria = users.FirstOrDefault(u => u.FullName.Contains("Maria")) ?? users.First();
        var pedro = users.FirstOrDefault(u => u.FullName.Contains("Pedro")) ?? users.First();
        var luis = users.FirstOrDefault(u => u.Role == UserRole.Admin) ?? users.First();

        var processes = new List<Process>
        {
            new Process
            {
                Id = Guid.NewGuid(),
                Title = "Fluxo de Revisão Editorial",
                Subtitle = "Processo de revisão e aprovação de conteúdo editorial",
                Description = "Fluxo completo para revisão técnica, ortográfica e aprovação de conteúdos editoriais antes da publicação na plataforma.\n||STEPS||Submissão do rascunho pelo autor||Análise de conformidade e tom de voz editorial||Validação técnica e revisão ortográfica||Aprovação final e agendamento de publicação",
                CategoryId = editorial.Id,
                AuthorId = ana.Id,
                Status = ProcessStatus.Approved,
                CreatedAt = DateTime.UtcNow.AddDays(-10),
                UpdatedAt = DateTime.UtcNow.AddDays(-10)
            },
            new Process
            {
                Id = Guid.NewGuid(),
                Title = "Pipeline de Recursos Visuais",
                Subtitle = "Pipeline de processamento e otimização de imagens",
                Description = "Processamento automatizado de imagens para compressão sem perda, geração de formatos modernos (WebP/AVIF) e padronização.\n||STEPS||Upload dos ativos originais em alta resolução||Validação de proporção e perfil de cor sRGB||Compressão automatizada e geração de miniaturas||Disponibilização na CDN",
                CategoryId = tecnico.Id,
                AuthorId = carlos.Id,
                Status = ProcessStatus.Approved,
                CreatedAt = DateTime.UtcNow.AddDays(-8),
                UpdatedAt = DateTime.UtcNow.AddDays(-8)
            },
            new Process
            {
                Id = Guid.NewGuid(),
                Title = "Pagamento de Colaboradores",
                Subtitle = "Processo de homologação e repasse a prestadores",
                Description = "Fluxo seguro de conferência de entregas, validação fiscal e execução de repasses para contribuidores externos e especialistas.\n||STEPS||Recebimento e conferência da nota fiscal||Validação da entrega pela gerência de área||Agendamento bancário no sistema financeiro||Envio do comprovante de liquidação",
                CategoryId = financeiro.Id,
                AuthorId = maria.Id,
                Status = ProcessStatus.Approved,
                CreatedAt = DateTime.UtcNow.AddDays(-6),
                UpdatedAt = DateTime.UtcNow.AddDays(-6)
            },
            new Process
            {
                Id = Guid.NewGuid(),
                Title = "Validação de Metadados e SEO",
                Subtitle = "Verificação de indexação e acessibilidade",
                Description = "Processo de conferência de palavras-chave, meta tags Open Graph, tags canônicas e textos alternativos para acessibilidade.\n||STEPS||Auditoria de tags title, description e heading hierarchy||Verificação de imagens com atributo alt descritivo||Teste de visualização em redes sociais (Open Graph)||Validação de links canônicos e sitemap",
                CategoryId = tecnico.Id,
                AuthorId = pedro.Id,
                Status = ProcessStatus.Approved,
                CreatedAt = DateTime.UtcNow.AddDays(-4),
                UpdatedAt = DateTime.UtcNow.AddDays(-4)
            },
            new Process
            {
                Id = Guid.NewGuid(),
                Title = "Resposta a Incidentes de Segurança e LGPD",
                Subtitle = "Protocolo imediato de contenção, diagnóstico e notificação",
                Description = "Procedimento operacional padrão para tratamento de incidentes de segurança da informação e proteção de dados pessoais.\n||STEPS||Isolamento imediato do serviço ou credencial afetada||Abertura de sala de crise e coleta de logs de auditoria||Aplicação de patch corretivo e rotação de chaves||Documentação na Central de Erros Conhecidos e relatório de pós-incidente",
                CategoryId = seguranca.Id,
                AuthorId = luis.Id,
                Status = ProcessStatus.Approved,
                CreatedAt = DateTime.UtcNow.AddDays(-2),
                UpdatedAt = DateTime.UtcNow.AddDays(-2)
            }
        };

        await _context.Processes.AddRangeAsync(processes);
        await _context.SaveChangesAsync();
    }

    private static object MapProcess(Process p)
    {
        var rawDesc = p.Description ?? string.Empty;
        var cleanDesc = rawDesc;
        var steps = new List<string>();

        if (rawDesc.Contains("\n||STEPS||"))
        {
            var parts = rawDesc.Split("\n||STEPS||", 2);
            cleanDesc = parts[0];
            if (parts.Length > 1 && !string.IsNullOrWhiteSpace(parts[1]))
            {
                steps = parts[1]
                    .Split("||", StringSplitOptions.RemoveEmptyEntries)
                    .Select(s => s.Trim())
                    .ToList();
            }
        }

        if (steps.Count == 0)
        {
            steps = new List<string>
            {
                "Submissão e conferência dos requisitos de entrada",
                "Execução conforme diretrizes da área responsável",
                "Validação técnica e revisão de conformidade",
                "Homologação final e registro de conclusão"
            };
        }

        return new
        {
            id = p.Id.ToString(),
            title = p.Title,
            subtitle = p.Subtitle,
            description = cleanDesc,
            category = p.Category?.Name ?? "Geral",
            author = p.Author?.FullName ?? "Equipe Interna",
            authorId = p.AuthorId.ToString(),
            authorEmail = p.Author?.Email ?? "",
            authorPoints = p.Author?.NexPoints ?? 0,
            authorPhoto = p.Author?.PhotoUrl == "MUST_CHANGE_PWD" ? null : p.Author?.PhotoUrl,
            status = p.Status == ProcessStatus.Approved ? "Ativo" : p.Status == ProcessStatus.Pending ? "Em Revisão" : "Arquivado",
            rawStatus = p.Status.ToString(),
            rejectionReason = p.RejectionReason,
            steps,
            createdAt = p.CreatedAt
        };
    }
}

public class ProcessRejectRequest
{
    public string? Reason { get; set; }
}

public class SaveDashboardConfigRequest
{
    public string? FeaturedProcessId { get; set; }
    public List<string>? MainProcessIds { get; set; }
}

public class CreateProcessRequest
{
    public string Title { get; set; } = string.Empty;
    public string Subtitle { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string Category { get; set; } = "Editorial";
    public string? Author { get; set; }
    public List<string>? Steps { get; set; }
}
