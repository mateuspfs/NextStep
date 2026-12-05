using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Claims;
using System.Text.Json;
using System.Text.RegularExpressions;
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
public class QuizzesController : ControllerBase
{
    private readonly NextStepDbContext _context;
    private readonly IUserStatsService _userStatsService;
    private readonly IGeminiAiService _geminiAiService;

    public QuizzesController(
        NextStepDbContext context,
        IUserStatsService userStatsService,
        IGeminiAiService geminiAiService)
    {
        _context = context;
        _userStatsService = userStatsService;
        _geminiAiService = geminiAiService;
    }

    [HttpGet]
    [AllowAnonymous]
    public async Task<IActionResult> GetAll()
    {
        if (!await _context.Quizzes.AnyAsync())
        {
            await EnsureDefaultQuizzesSeededAsync();
        }

        var currentUserId = GetCurrentUserId();

        var quizzes = await _context.Quizzes
            .Include(q => q.Activity)
                .ThenInclude(a => a.Process)
                    .ThenInclude(p => p!.Category)
            .Include(q => q.Activity)
                .ThenInclude(a => a.Content)
                    .ThenInclude(c => c!.Category)
            .Include(q => q.Activity)
                .ThenInclude(a => a.Author)
            .Include(q => q.Activity)
                .ThenInclude(a => a.UserActivities)
            .Include(q => q.QuizQuestions)
                .ThenInclude(qq => qq.Options)
            .OrderBy(q => q.Title)
            .ToListAsync();

        var result = quizzes.Select(q => MapQuizDto(q, currentUserId)).ToList();
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    public async Task<IActionResult> GetById(Guid id)
    {
        var currentUserId = GetCurrentUserId();
        var quiz = await _context.Quizzes
            .Include(q => q.Activity)
                .ThenInclude(a => a.Process)
                    .ThenInclude(p => p!.Category)
            .Include(q => q.Activity)
                .ThenInclude(a => a.Content)
                    .ThenInclude(c => c!.Category)
            .Include(q => q.Activity)
                .ThenInclude(a => a.Author)
            .Include(q => q.Activity)
                .ThenInclude(a => a.UserActivities)
            .Include(q => q.QuizQuestions)
                .ThenInclude(qq => qq.Options)
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null) return NotFound();
        return Ok(MapQuizDto(quiz, currentUserId));
    }

    [HttpGet("{id:guid}/metrics")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetQuizMetrics(Guid id)
    {
        var quiz = await _context.Quizzes
            .Include(q => q.Activity)
                .ThenInclude(a => a.UserActivities)
                    .ThenInclude(ua => ua.User)
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null) return NotFound(new { message = "Atividade não encontrada." });

        var quizIdStr = id.ToString();
        var allLogs = await _context.LearningLogs.AsNoTracking()
            .Include(l => l.User)
            .Where(l => l.Action == "QUIZ_ATTEMPT" ||
                        l.Action == "QUIZ_XP_PENDING" ||
                        l.Action == "QUIZ_XP_APPROVED" ||
                        l.Action == "QUIZ_XP_REJECTED")
            .OrderByDescending(l => l.CreatedAt)
            .Take(200)
            .ToListAsync();

        var matchingAttempts = new List<object>();
        var scores = new List<int>();
        var respondentIds = new HashSet<Guid>();
        int passedCount = 0;
        int failedCount = 0;

        foreach (var log in allLogs)
        {
            if (string.IsNullOrWhiteSpace(log.Details)) continue;
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                var logQuizId = doc.TryGetProperty("quizId", out var qidEl) ? qidEl.GetString() : null;
                var logQuizTitle = doc.TryGetProperty("quizTitle", out var qtEl) ? qtEl.GetString() : null;
                var matches = string.Equals(logQuizId, quizIdStr, StringComparison.OrdinalIgnoreCase) ||
                              string.Equals(logQuizTitle, quiz.Title, StringComparison.OrdinalIgnoreCase);
                if (!matches) continue;

                var scorePct = doc.TryGetProperty("scorePercentage", out var spEl) ? spEl.GetInt32() : 0;
                var correct = doc.TryGetProperty("correctCount", out var ccEl) ? ccEl.GetInt32() : 0;
                var total = doc.TryGetProperty("totalQuestions", out var tqEl) ? tqEl.GetInt32() : 0;
                var passed = scorePct >= 60;

                respondentIds.Add(log.UserId);
                scores.Add(scorePct);
                if (passed) passedCount++;
                else failedCount++;

                matchingAttempts.Add(new
                {
                    id = log.Id,
                    userId = log.UserId,
                    userName = log.User?.FullName ?? "Colaborador",
                    userEmail = log.User?.Email ?? "",
                    scorePercentage = scorePct,
                    correctCount = correct,
                    totalQuestions = total,
                    passed,
                    xpStatus = log.Action == "QUIZ_XP_APPROVED" ? "Aprovado" : log.Action == "QUIZ_XP_REJECTED" ? "Reprovado" : "Pendente",
                    createdAt = DateTime.SpecifyKind(log.CreatedAt, DateTimeKind.Utc).ToString("O")
                });
            }
            catch { }
        }

        var assignedUsers = (quiz.Activity?.UserActivities ?? new List<UserActivity>())
            .Select(ua => new
            {
                userId = ua.UserId,
                userName = ua.User?.FullName ?? "Colaborador",
                userEmail = ua.User?.Email ?? "",
                completed = ua.Completed,
                score = ua.Score,
                passed = ua.Completed && ua.Score >= 60,
                completedAt = ua.CompletedAt.HasValue
                    ? DateTime.SpecifyKind(ua.CompletedAt.Value, DateTimeKind.Utc).ToString("O")
                    : null
            })
            .ToList();

        // Se não houver logs detalhados mas houver UserActivities concluídas, usa UserActivities nos contadores
        if (matchingAttempts.Count == 0 && assignedUsers.Any(a => a.completed))
        {
            var completed = assignedUsers.Where(a => a.completed).ToList();
            passedCount = completed.Count(a => a.passed);
            failedCount = completed.Count(a => !a.passed);
            scores.AddRange(completed.Select(a => a.score));
            foreach (var c in completed) respondentIds.Add(c.userId);
        }

        var avgScore = scores.Count > 0 ? (int)Math.Round(scores.Average()) : 0;

        return Ok(new
        {
            quizId = quiz.Id,
            title = quiz.Title,
            createdAt = DateTime.SpecifyKind(quiz.CreatedAt, DateTimeKind.Utc).ToString("O"),
            assignedUsersCount = assignedUsers.Count,
            respondentsCount = respondentIds.Count,
            attemptsCount = matchingAttempts.Count > 0 ? matchingAttempts.Count : respondentIds.Count,
            passedCount,
            failedCount,
            averageScore = avgScore,
            assignedUsers,
            attempts = matchingAttempts
        });
    }

    [HttpPost("generate-team-insight")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GenerateTeamInsight([FromBody] GenerateTeamInsightRequest? request = null)
    {
        var allCommonUsers = await _context.Users.AsNoTracking()
            .Where(u => u.Role == UserRole.Common)
            .ToListAsync();

        var requestedIds = (request?.UserIds ?? new List<Guid>()).Distinct().ToHashSet();
        var targetUsers = requestedIds.Count > 0
            ? allCommonUsers.Where(u => requestedIds.Contains(u.Id)).ToList()
            : allCommonUsers;

        var targetUserIds = targetUsers.Select(u => u.Id).ToHashSet();
        var groupLabel = !string.IsNullOrWhiteSpace(request?.GroupName)
            ? request!.GroupName.Trim()
            : requestedIds.Count > 0
                ? $"Grupo Selecionado ({targetUsers.Count} colaboradores)"
                : $"Equipe Inteira ({targetUsers.Count} colaboradores)";

        var allLogs = await _context.LearningLogs.AsNoTracking()
            .Where(l => l.Action == "QUIZ_ATTEMPT" ||
                        l.Action == "QUIZ_XP_PENDING" ||
                        l.Action == "QUIZ_XP_APPROVED" ||
                        l.Action == "QUIZ_XP_REJECTED")
            .OrderByDescending(l => l.CreatedAt)
            .Take(300)
            .ToListAsync();

        var groupLogs = allLogs.Where(l => targetUserIds.Contains(l.UserId)).ToList();

        int totalAttempts = 0;
        int passedAttempts = 0;
        int failedAttempts = 0;
        var scores = new List<int>();
        var activeUsers = new HashSet<Guid>();
        var wrongFreq = new Dictionary<string, (int Count, string CorrectAnswer)>(StringComparer.OrdinalIgnoreCase);
        var sampleQaList = new List<InsightQuestionAnswerDto>();

        foreach (var log in groupLogs)
        {
            if (string.IsNullOrWhiteSpace(log.Details)) continue;
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                var scorePct = doc.TryGetProperty("scorePercentage", out var spEl) ? spEl.GetInt32() : 0;
                totalAttempts++;
                scores.Add(scorePct);
                activeUsers.Add(log.UserId);
                if (scorePct >= 60) passedAttempts++;
                else failedAttempts++;

                if (doc.TryGetProperty("qaList", out var qaEl) && qaEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in qaEl.EnumerateArray())
                    {
                        var qText = item.TryGetProperty("questionText", out var qProp) ? qProp.GetString() ?? "" : "";
                        var uAns = item.TryGetProperty("userAnswer", out var uProp) ? uProp.GetString() ?? "" : "";
                        var cAns = item.TryGetProperty("correctAnswer", out var cProp) ? cProp.GetString() ?? "" : "";
                        var isCorr = item.TryGetProperty("isCorrect", out var icProp) && icProp.GetBoolean();

                        if (string.IsNullOrWhiteSpace(qText)) continue;

                        if (!isCorr)
                        {
                            if (wrongFreq.TryGetValue(qText, out var prev))
                                wrongFreq[qText] = (prev.Count + 1, string.IsNullOrWhiteSpace(prev.CorrectAnswer) ? cAns : prev.CorrectAnswer);
                            else
                                wrongFreq[qText] = (1, cAns);
                        }

                        if (sampleQaList.Count < 16)
                        {
                            sampleQaList.Add(new InsightQuestionAnswerDto
                            {
                                Question = qText,
                                UserAnswer = uAns,
                                CorrectAnswer = cAns,
                                IsCorrect = isCorr
                            });
                        }
                    }
                }
            }
            catch { }
        }

        var avgScore = scores.Count > 0 ? (int)Math.Round(scores.Average()) : 0;
        var topWrong = wrongFreq
            .OrderByDescending(kv => kv.Value.Count)
            .Take(5)
            .Select(kv => new
            {
                question = kv.Key,
                correctAnswer = string.IsNullOrWhiteSpace(kv.Value.CorrectAnswer)
                    ? "Seguir o procedimento padrão homologado na plataforma NextStep."
                    : kv.Value.CorrectAnswer,
                errorCount = kv.Value.Count
            })
            .ToList();

        var aiPromptQa = topWrong.Select(w => new InsightQuestionAnswerDto
        {
            Question = w.question,
            UserAnswer = $"Errou {w.errorCount}x na equipe",
            CorrectAnswer = w.correctAnswer,
            IsCorrect = false
        }).ToList();

        if (aiPromptQa.Count == 0)
        {
            aiPromptQa = sampleQaList.Take(6).ToList();
        }

        var scoreSummary = totalAttempts > 0
            ? $"{avgScore}% de média geral em {totalAttempts} tentativas ({passedAttempts} aprovadas / {failedAttempts} reprovadas) entre {activeUsers.Count} de {targetUsers.Count} colaboradores"
            : $"Nenhuma tentativa registrada ainda entre os {targetUsers.Count} colaboradores selecionados";

        string? aiText = null;
        if (aiPromptQa.Count > 0 || totalAttempts > 0)
        {
            aiText = await _geminiAiService.GenerateLearningInsightAsync(
                groupLabel,
                $"Diagnóstico Consolidado de Aprendizagem — {groupLabel}",
                scoreSummary,
                aiPromptQa);
        }

        var usedGemini = !string.IsNullOrWhiteSpace(aiText);
        if (!usedGemini)
        {
            if (totalAttempts == 0)
            {
                aiText = $"Diagnóstico para {groupLabel}: Ainda não há respostas registradas nas atividades para este grupo ({targetUsers.Count} colaborador(es)). Recomenda-se vincular atividades prioritárias na Gestão de Atividades para iniciar o acompanhamento de desempenho.";
            }
            else if (topWrong.Count > 0)
            {
                aiText = $"Diagnóstico consolidado para {groupLabel}: Em {totalAttempts} tentativa(s) ({activeUsers.Count} colaborador(es) ativos), a média de aproveitamento foi de {avgScore}% ({passedAttempts} aprovada(s) e {failedAttempts} reprovada(s)). A questão com maior índice de erro foi \"{topWrong[0].question}\" ({topWrong[0].errorCount} erro(s)). Recomenda-se gerar uma atividade de reforço dirigida focada nos tópicos listados abaixo.";
            }
            else
            {
                aiText = $"Diagnóstico consolidado para {groupLabel}: Excelente desempenho geral com média de {avgScore}% em {totalAttempts} tentativa(s) ({passedAttempts} aprovada(s)). Recomenda-se evoluir para atividades de nível mais avançado.";
            }
        }

        return Ok(new
        {
            insight = aiText,
            usedGemini,
            groupName = groupLabel,
            targetUserIds = targetUsers.Select(u => u.Id).ToList(),
            totalUsersCount = targetUsers.Count,
            activeUsersCount = activeUsers.Count,
            totalAttempts,
            passedAttempts,
            failedAttempts,
            averageScore = avgScore,
            wrongQuestionsSummary = topWrong.Select(w => w.question).ToList(),
            wrongQaItems = topWrong.Select(w => new { w.question, w.correctAnswer }).ToList()
        });
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Create([FromBody] CreateQuizRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Title))
        {
            return BadRequest(new { message = "O título do quiz é obrigatório." });
        }

        var author = await GetOrFallbackUserAsync();
        if (author == null)
        {
            return BadRequest(new { message = "Nenhum usuário autor encontrado." });
        }

        var activity = new Activity
        {
            Id = Guid.NewGuid(),
            Title = request.Title.Trim(),
            Description = string.IsNullOrWhiteSpace(request.Description)
                ? $"Quiz técnico sobre {request.Title.Trim()}"
                : request.Description.Trim(),
            Type = request.ActivityType == 1 ? ActivityType.OpenQuestion : ActivityType.Quiz,
            XpAmount = request.XpAmount > 0 ? request.XpAmount : 60,
            Level = (TechnicalLevel)Math.Clamp(request.Level, 0, 2),
            ProcessId = request.ProcessId,
            ContentId = request.ContentId,
            AuthorId = author.Id,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _context.Activities.AddAsync(activity);

        var distinctTypes = (request.Questions ?? new List<CreateQuizQuestionRequest>())
            .Where(q => !string.IsNullOrWhiteSpace(q.QuestionType))
            .Select(q => NormalizeQuestionTypeCode(q.QuestionType!))
            .Where(t => !string.IsNullOrEmpty(t))
            .Distinct()
            .ToList();

        var resolvedModality = distinctTypes.Count > 1
            ? "Misto (Múltiplos Tipos)"
            : distinctTypes.Count == 1
                ? QuestionTypeCodeToModality(distinctTypes[0])
                : (string.IsNullOrWhiteSpace(request.Modality) ? "Múltipla Escolha (Quiz)" : request.Modality.Trim());

        var defaultQuestionType = NormalizeQuestionTypeCode(resolvedModality);
        if (string.IsNullOrEmpty(defaultQuestionType)) defaultQuestionType = "mc";

        var quiz = new Quiz
        {
            Id = Guid.NewGuid(),
            Title = request.Title.Trim(),
            Modality = resolvedModality,
            Description = BuildQuizMetadataDescription(
                request.Description,
                request.Category,
                resolvedModality,
                request.SourceTitle
            ),
            ActivityId = activity.Id,
            Activity = activity,
            CreatedAt = DateTime.UtcNow
        };

        var questions = new List<QuizQuestion>();
        if (request.Questions != null && request.Questions.Count > 0)
        {
            foreach (var qReq in request.Questions)
            {
                if (string.IsNullOrWhiteSpace(qReq.QuestionText)) continue;
                var qTypeCode = NormalizeQuestionTypeCode(qReq.QuestionType);
                if (string.IsNullOrEmpty(qTypeCode)) qTypeCode = defaultQuestionType;

                var qq = new QuizQuestion
                {
                    Id = Guid.NewGuid(),
                    QuizId = quiz.Id,
                    QuestionText = qReq.QuestionText.Trim(),
                    QuestionType = qTypeCode,
                    CreatedAt = DateTime.UtcNow
                };

                var opts = new List<QuizOption>();
                if (qReq.Options != null && qReq.Options.Count > 0)
                {
                    var optIndex = 0;
                    foreach (var optReq in qReq.Options)
                    {
                        if (string.IsNullOrWhiteSpace(optReq.OptionText)) continue;
                        opts.Add(new QuizOption
                        {
                            Id = Guid.NewGuid(),
                            QuizQuestionId = qq.Id,
                            OptionText = optReq.OptionText.Trim(),
                            IsCorrect = optReq.IsCorrect,
                            OrderIndex = optIndex++,
                            CreatedAt = DateTime.UtcNow
                        });
                    }
                }

                if (opts.Count > 0 && !opts.Any(o => o.IsCorrect))
                {
                    opts[0].IsCorrect = true;
                }

                qq.Options = opts;
                questions.Add(qq);
            }
        }

        quiz.QuizQuestions = questions;
        await _context.Quizzes.AddAsync(quiz);
        await _context.SaveChangesAsync();

        return Ok(MapQuizDto(quiz, author.Id));
    }

    [HttpPost("generate-ai")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GenerateWithAi([FromBody] GenerateAiQuizRequest request)
    {
        var topic = string.IsNullOrWhiteSpace(request.TopicTitle)
            ? "Boas Práticas Operacionais e Segurança NextStep"
            : request.TopicTitle.Trim();

        var category = string.IsNullOrWhiteSpace(request.Category) ? "Geral" : request.Category.Trim();
        var modality = string.IsNullOrWhiteSpace(request.Modality) ? "Múltipla Escolha (Quiz)" : request.Modality.Trim();
        var level = Math.Clamp(request.Level, 0, 2);
        var xp = request.XpAmount > 0 ? request.XpAmount : (level == 0 ? 50 : level == 1 ? 80 : 120);

        // Busca o conteúdo real do documento na Base de Conhecimento / Processos para contextualizar o Gemini
        string sourceContent = string.Empty;
        var topicLower = topic.ToLower();
        var matchedProcess = await _context.Processes
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Title.ToLower() == topicLower)
            ?? await _context.Processes
                .AsNoTracking()
                .FirstOrDefaultAsync(p => p.Title.ToLower().Contains(topicLower));

        if (matchedProcess != null)
        {
            sourceContent = $"{matchedProcess.Title}\n{matchedProcess.Subtitle}\n{Regex.Replace(matchedProcess.Description ?? string.Empty, "<[^>]+>", " ")}";
        }
        else
        {
            var matchedContent = await _context.Contents
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.Title.ToLower() == topicLower)
                ?? await _context.Contents
                    .AsNoTracking()
                    .FirstOrDefaultAsync(c => c.Title.ToLower().Contains(topicLower));

            if (matchedContent != null)
            {
                sourceContent = $"{matchedContent.Title}\n{matchedContent.Subtitle}\n{Regex.Replace(matchedContent.Description ?? string.Empty, "<[^>]+>", " ")}";
            }
        }

        // Se for atividade de reforço dirigido, enriquece o contexto do prompt do Gemini com a atividade original,
        // o diagnóstico pedagógico e todas as questões erradas pelo colaborador/equipe.
        var isReinforcement = (request.WrongQuestions != null && request.WrongQuestions.Count > 0) ||
                              !string.IsNullOrWhiteSpace(request.ReinforcementContext);

        if (isReinforcement)
        {
            var sb = new System.Text.StringBuilder();
            sb.AppendLine("=== ATIVIDADE DE REFORÇO DIRIGIDO (FOCO NOS ERROS DO COLABORADOR) ===");
            sb.AppendLine($"Atividade original avaliada: {topic}");
            if (!string.IsNullOrWhiteSpace(request.ReinforcementContext))
            {
                sb.AppendLine($"Diagnóstico pedagógico identificado: {request.ReinforcementContext.Trim()}");
            }
            if (request.WrongQuestions != null && request.WrongQuestions.Count > 0)
            {
                sb.AppendLine("Questões que o colaborador/equipe errou (e respectivos conceitos corretos):");
                int idx = 1;
                foreach (var wq in request.WrongQuestions.Take(8))
                {
                    if (string.IsNullOrWhiteSpace(wq.Question)) continue;
                    sb.AppendLine($"{idx}. Pergunta errada: {wq.Question.Trim()}");
                    if (!string.IsNullOrWhiteSpace(wq.CorrectAnswer))
                    {
                        sb.AppendLine($"   Conceito/Gabarito correto esperado: {wq.CorrectAnswer.Trim()}");
                    }
                    idx++;
                }
            }
            sb.AppendLine("INSTRUÇÃO OBRIGATÓRIA: Crie NOVAS questões de reforço, didáticas e reformuladas (não copie literalmente os enunciados antigos), trabalhando exatamente os conceitos e lacunas dos erros acima, respeitando rigorosamente a modalidade solicitada.");
            if (!string.IsNullOrWhiteSpace(sourceContent))
            {
                sb.AppendLine("\nConteúdo complementar da Base de Conhecimento:");
                sb.AppendLine(sourceContent);
            }
            sourceContent = sb.ToString();
        }

        List<CreateQuizQuestionRequest> generatedQuestions;
        var questionCount = isReinforcement && request.WrongQuestions != null && request.WrongQuestions.Count > 0
            ? Math.Clamp(request.WrongQuestions.Count, 3, 5)
            : 4;
        var geminiQuestions = await _geminiAiService.GenerateQuizQuestionsAsync(
            topic,
            sourceContent,
            category,
            modality,
            level,
            questionCount: questionCount);

        var aiQuestionType = NormalizeQuestionTypeCode(modality);
        var isMixedModality = modality.Contains("Misto", StringComparison.OrdinalIgnoreCase);
        if (string.IsNullOrEmpty(aiQuestionType) && !isMixedModality) aiQuestionType = "mc";

        var usedGemini = geminiQuestions != null && geminiQuestions.Count > 0;
        if (usedGemini)
        {
            generatedQuestions = geminiQuestions!.Select(gq =>
            {
                var qType = NormalizeQuestionTypeCode(gq.QuestionType);
                if (string.IsNullOrEmpty(qType))
                {
                    qType = string.IsNullOrEmpty(aiQuestionType) ? "mc" : aiQuestionType;
                }
                return new CreateQuizQuestionRequest
                {
                    QuestionText = gq.QuestionText,
                    QuestionType = qType,
                    Options = gq.Options.Select(o => new CreateQuizOptionRequest
                    {
                        OptionText = o.OptionText,
                        IsCorrect = o.IsCorrect
                    }).ToList()
                };
            }).ToList();
        }
        else
        {
            generatedQuestions = BuildAiQuestionsForTopic(topic, category, modality, level);
            foreach (var qItem in generatedQuestions)
            {
                if (string.IsNullOrWhiteSpace(qItem.QuestionType))
                {
                    qItem.QuestionType = string.IsNullOrEmpty(aiQuestionType) ? "mc" : aiQuestionType;
                }
            }
        }

        if (request.SaveToDatabase)
        {
            var finalTitle = !string.IsNullOrWhiteSpace(request.CustomTitle)
                ? request.CustomTitle.Trim()
                : $"Quiz IA: {topic}";
            var finalDescription = !string.IsNullOrWhiteSpace(request.CustomDescription)
                ? request.CustomDescription.Trim()
                : $"Avaliação gerada por IA a partir da base \"{topic}\" ({modality}).";

            var createReq = new CreateQuizRequest
            {
                Title = finalTitle,
                Description = finalDescription,
                Category = category,
                Modality = modality,
                SourceTitle = topic,
                XpAmount = xp,
                Level = level,
                ActivityType = modality.Contains("Aberta", StringComparison.OrdinalIgnoreCase) ||
                               modality.Contains("Dissertativa", StringComparison.OrdinalIgnoreCase)
                    ? 1
                    : 0,
                Questions = generatedQuestions
            };
            var createdResult = await Create(createReq);
            if (createdResult is OkObjectResult okRes && okRes.Value != null)
            {
                return Ok(new
                {
                    quiz = okRes.Value,
                    usedGemini,
                    sourceMatched = !string.IsNullOrWhiteSpace(sourceContent)
                });
            }
            return createdResult;
        }

        return Ok(new
        {
            title = $"Quiz IA: {topic}",
            description = $"Avaliação interativa gerada por IA sobre \"{topic}\".",
            category,
            modality,
            xpAmount = xp,
            level,
            usedGemini,
            sourceMatched = !string.IsNullOrWhiteSpace(sourceContent),
            questions = generatedQuestions
        });
    }

    [HttpPost("generate-insight")]
    [Authorize]
    public async Task<IActionResult> GenerateLearningInsight([FromBody] GenerateLearningInsightRequest request)
    {
        var userName = string.IsNullOrWhiteSpace(request.UserName) ? "Colaborador" : request.UserName.Trim();
        var activityTitle = string.IsNullOrWhiteSpace(request.ActivityTitle) ? "Atividade" : request.ActivityTitle.Trim();
        var score = string.IsNullOrWhiteSpace(request.Score) ? "N/A" : request.Score.Trim();
        var qaList = new List<InsightQuestionAnswerDto>();
        Guid? resolvedQuizId = request.QuizId;

        // 1. Busca direta no banco (LearningLogs) para evitar trafegar qaList grande do frontend
        LearningLog? matchedLog = null;
        if (request.AttemptLogId.HasValue && request.AttemptLogId.Value != Guid.Empty)
        {
            matchedLog = await _context.LearningLogs
                .AsNoTracking()
                .Include(l => l.User)
                .FirstOrDefaultAsync(l => l.Id == request.AttemptLogId.Value);
        }

        if (matchedLog == null && request.UserId.HasValue && request.UserId.Value != Guid.Empty)
        {
            var userLogs = await _context.LearningLogs
                .AsNoTracking()
                .Include(l => l.User)
                .Where(l => l.UserId == request.UserId.Value &&
                            (l.Action == "QUIZ_XP_PENDING" || l.Action == "QUIZ_XP_APPROVED" || l.Action == "QUIZ_XP_REJECTED"))
                .OrderByDescending(l => l.CreatedAt)
                .Take(30)
                .ToListAsync();

            foreach (var log in userLogs)
            {
                if (string.IsNullOrWhiteSpace(log.Details)) continue;
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                    var logQuizIdStr = doc.TryGetProperty("quizId", out var qidEl) ? qidEl.GetString() : null;
                    var logQuizTitle = doc.TryGetProperty("quizTitle", out var qtEl) ? qtEl.GetString() : null;

                    var matchesQuizId = resolvedQuizId.HasValue &&
                                        Guid.TryParse(logQuizIdStr, out var parsedQid) &&
                                        parsedQid == resolvedQuizId.Value;
                    var matchesTitle = !string.IsNullOrWhiteSpace(logQuizTitle) &&
                                       string.Equals(logQuizTitle.Trim(), activityTitle, StringComparison.OrdinalIgnoreCase);

                    if (matchesQuizId || matchesTitle)
                    {
                        matchedLog = log;
                        break;
                    }
                }
                catch { }
            }
        }

        if (matchedLog != null)
        {
            if (matchedLog.User != null && !string.IsNullOrWhiteSpace(matchedLog.User.FullName))
            {
                userName = matchedLog.User.FullName;
            }

            if (!string.IsNullOrWhiteSpace(matchedLog.Details))
            {
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(matchedLog.Details);
                    if (doc.TryGetProperty("quizTitle", out var qtEl) && !string.IsNullOrWhiteSpace(qtEl.GetString()))
                    {
                        activityTitle = qtEl.GetString()!.Trim();
                    }
                    if (!resolvedQuizId.HasValue && doc.TryGetProperty("quizId", out var qidEl) && Guid.TryParse(qidEl.GetString(), out var parsedQid))
                    {
                        resolvedQuizId = parsedQid;
                    }
                    if (doc.TryGetProperty("scorePercentage", out var spEl))
                    {
                        var pct = spEl.GetInt32();
                        var cc = doc.TryGetProperty("correctCount", out var ccEl) ? ccEl.GetInt32() : 0;
                        var tq = doc.TryGetProperty("totalQuestions", out var tqEl) ? tqEl.GetInt32() : 0;
                        score = tq > 0 ? $"{pct}% ({cc}/{tq})" : $"{pct}%";
                    }
                    if (doc.TryGetProperty("qaList", out var qaEl) && qaEl.ValueKind == JsonValueKind.Array)
                    {
                        foreach (var item in qaEl.EnumerateArray())
                        {
                            var qText = item.TryGetProperty("questionText", out var qtProp)
                                ? qtProp.GetString()
                                : (item.TryGetProperty("question", out var qProp) ? qProp.GetString() : null);

                            if (string.IsNullOrWhiteSpace(qText)) continue;

                            qaList.Add(new InsightQuestionAnswerDto
                            {
                                Question = qText.Trim(),
                                UserAnswer = item.TryGetProperty("userAnswer", out var uaProp) ? (uaProp.GetString() ?? "Não respondida") : "Não respondida",
                                CorrectAnswer = item.TryGetProperty("correctAnswer", out var caProp) ? (caProp.GetString() ?? string.Empty) : string.Empty,
                                IsCorrect = item.TryGetProperty("isCorrect", out var icProp) && icProp.GetBoolean()
                            });
                        }
                    }
                }
                catch { }
            }
        }

        // 2. Se não encontrou no log (ex.: tentativa antiga antes de salvar qaList em text), usa fallback do request ou das questões do Quiz no banco
        if (qaList.Count == 0 && request.QaList != null && request.QaList.Count > 0)
        {
            qaList = request.QaList;
        }

        if (qaList.Count == 0)
        {
            Quiz? quizEntity = null;
            if (resolvedQuizId.HasValue)
            {
                quizEntity = await _context.Quizzes
                    .AsNoTracking()
                    .Include(q => q.QuizQuestions)
                        .ThenInclude(qq => qq.Options)
                    .FirstOrDefaultAsync(q => q.Id == resolvedQuizId.Value);
            }
            if (quizEntity == null && !string.IsNullOrWhiteSpace(activityTitle))
            {
                var lowerTitle = activityTitle.ToLower();
                quizEntity = await _context.Quizzes
                    .AsNoTracking()
                    .Include(q => q.QuizQuestions)
                        .ThenInclude(qq => qq.Options)
                    .FirstOrDefaultAsync(q => q.Title.ToLower() == lowerTitle);
            }

            if (quizEntity?.QuizQuestions != null)
            {
                foreach (var qq in quizEntity.QuizQuestions.OrderBy(q => q.CreatedAt))
                {
                    var (cleanQ, _) = DecodeQuestionText(qq.QuestionText, quizEntity.Modality, qq.Options.Count);
                    var correctOpt = qq.Options.FirstOrDefault(o => o.IsCorrect)?.OptionText ?? string.Empty;
                    qaList.Add(new InsightQuestionAnswerDto
                    {
                        Question = cleanQ,
                        UserAnswer = "Resposta registrada em tentativa anterior",
                        CorrectAnswer = correctOpt,
                        IsCorrect = false
                    });
                }
            }
        }

        var geminiInsight = await _geminiAiService.GenerateLearningInsightAsync(
            userName,
            activityTitle,
            score,
            qaList);

        var wrongOnes = qaList.Where(q => !q.IsCorrect).ToList();
        var wrongQaItems = wrongOnes.Select(w => new
        {
            question = w.Question,
            correctAnswer = w.CorrectAnswer
        }).ToList();
        var wrongQuestionsSummary = wrongOnes.Select(w => w.Question).ToList();

        if (!string.IsNullOrWhiteSpace(geminiInsight))
        {
            return Ok(new
            {
                insight = geminiInsight,
                usedGemini = true,
                qaList,
                wrongQaItems,
                wrongQuestionsSummary
            });
        }

        var fallbackInsight = wrongOnes.Count > 0
            ? $"Diagnóstico para {userName} na atividade \"{activityTitle}\" ({score}): O colaborador demonstrou boa base nos fluxos avaliados, mas apresentou lacuna conceitual em \"{wrongOnes[0].Question}\". Recomenda-se incluir esta questão em uma atividade de fixação dirigida e revisar o documento correspondente na Base de Conhecimento."
            : $"Diagnóstico para {userName} na atividade \"{activityTitle}\" ({score}): Aproveitamento integral! Colaborador apto para atuar como referência técnica neste tema.";

        return Ok(new
        {
            insight = fallbackInsight,
            usedGemini = false,
            qaList,
            wrongQaItems,
            wrongQuestionsSummary
        });
    }

    [HttpPost("generate-user-profile-insight/{userId:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GenerateUserProfileInsight(Guid userId)
    {
        var user = await _context.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == userId);
        if (user == null)
            return NotFound(new { message = "Colaborador não encontrado." });

        var stats = await _context.UserStats.AsNoTracking().FirstOrDefaultAsync(s => s.UserId == userId);

        // Posição real no Ranking entre colaboradores comuns
        var rankedUsers = await _context.Users
            .AsNoTracking()
            .Where(u => u.Role == UserRole.Common)
            .OrderByDescending(u => u.NexPoints)
            .ThenBy(u => u.FullName)
            .Select(u => u.Id)
            .ToListAsync();

        var rankPosition = rankedUsers.IndexOf(userId) + 1;
        var totalRankedUsers = rankedUsers.Count;

        // 5 últimas atividades respondidas (LearningLogs QUIZ_XP_*)
        var recentQuizLogs = await _context.LearningLogs
            .AsNoTracking()
            .Where(l => l.UserId == userId &&
                        (l.Action == "QUIZ_XP_PENDING" || l.Action == "QUIZ_XP_APPROVED" || l.Action == "QUIZ_XP_REJECTED"))
            .OrderByDescending(l => l.CreatedAt)
            .Take(5)
            .ToListAsync();

        var recentActivitiesSummary = new List<string>();
        var allWrongQa = new List<(string Question, string CorrectAnswer, string ActivityTitle)>();
        var recentScores = new List<int>();

        foreach (var log in recentQuizLogs)
        {
            if (string.IsNullOrWhiteSpace(log.Details)) continue;
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                var qTitle = doc.TryGetProperty("quizTitle", out var qtEl) ? (qtEl.GetString() ?? "Atividade") : "Atividade";
                var pct = doc.TryGetProperty("scorePercentage", out var spEl) ? spEl.GetInt32() : 0;
                var cc = doc.TryGetProperty("correctCount", out var ccEl) ? ccEl.GetInt32() : 0;
                var tq = doc.TryGetProperty("totalQuestions", out var tqEl) ? tqEl.GetInt32() : 0;
                recentScores.Add(pct);
                recentActivitiesSummary.Add($"- {qTitle} ({log.CreatedAt:dd/MM/yyyy}): {pct}% ({cc}/{tq} acertos)");

                if (doc.TryGetProperty("qaList", out var qaEl) && qaEl.ValueKind == JsonValueKind.Array)
                {
                    foreach (var item in qaEl.EnumerateArray())
                    {
                        var isCorrect = item.TryGetProperty("isCorrect", out var icProp) && icProp.GetBoolean();
                        if (isCorrect) continue;
                        var qText = item.TryGetProperty("questionText", out var qtp)
                            ? qtp.GetString()
                            : (item.TryGetProperty("question", out var qp) ? qp.GetString() : null);
                        var correctAns = item.TryGetProperty("correctAnswer", out var cap) ? (cap.GetString() ?? "") : "";
                        if (!string.IsNullOrWhiteSpace(qText))
                        {
                            allWrongQa.Add((qText.Trim(), correctAns.Trim(), qTitle));
                        }
                    }
                }
            }
            catch { }
        }

        var avgRecentScore = recentScores.Count > 0 ? (int)Math.Round(recentScores.Average()) : 0;

        // Frequência / Atividade nos últimos 30 dias
        var cutoff30d = DateTime.UtcNow.AddDays(-30);
        var logsLast30 = await _context.LearningLogs
            .AsNoTracking()
            .Where(l => l.UserId == userId && l.CreatedAt >= cutoff30d)
            .Select(l => l.CreatedAt)
            .ToListAsync();
        var activeDaysLast30 = logsLast30.Select(d => d.Date).Distinct().Count();

        // Colaboração no Fórum
        var forumQuestionsCount = await _context.ForumQuestions.AsNoTracking().CountAsync(q => q.AuthorId == userId);
        var forumComments = await _context.ForumComments
            .AsNoTracking()
            .Where(c => c.AuthorId == userId)
            .Select(c => new { c.IsSolution, c.Votes })
            .ToListAsync();
        var forumCommentsCount = forumComments.Count;
        var forumSolutionsCount = forumComments.Count(c => c.IsSolution);
        var forumVotesReceived = forumComments.Sum(c => c.Votes);

        // Contribuições na Base de Conhecimento, Processos e Emblemas
        var approvedProcessesCount = await _context.Processes.AsNoTracking().CountAsync(p => p.AuthorId == userId && p.Status == ProcessStatus.Approved);
        var approvedContentsCount = await _context.Contents.AsNoTracking().CountAsync(c => c.AuthorId == userId && c.Status == ContentStatus.Approved);
        var approvedReviewsCount = await _context.LearningLogs.AsNoTracking().CountAsync(l => l.UserId == userId && l.Action == "PROCESS_REVIEW_APPROVED");
        var badgesCount = await _context.UserBadges.AsNoTracking().CountAsync(ub => ub.UserId == userId);

        var currentStreak = stats?.CurrentStreak ?? 0;
        var longestStreak = stats?.LongestStreak ?? 0;
        var activitiesCompleted = stats?.ActivitiesCompleted ?? recentQuizLogs.Count;
        var lastActivityDate = stats?.LastActivityDate ?? logsLast30.OrderByDescending(d => d).FirstOrDefault();

        // Monta contexto estruturado completo para o Gemini
        var sb = new System.Text.StringBuilder();
        sb.AppendLine($"E-mail: {user.Email} | Conta criada em: {user.CreatedAt:dd/MM/yyyy}");
        sb.AppendLine($"Gamificação e Ranking: {user.NexPoints} NexPoints | Posição no Ranking: {(rankPosition > 0 ? $"#{rankPosition} de {totalRankedUsers}" : "Não ranqueado")} | Emblemas conquistados: {badgesCount}");
        sb.AppendLine($"Frequência e Constância: Ofensiva atual de {currentStreak} dia(s) (recorde: {longestStreak} dias) | Dias ativos nos últimos 30 dias: {activeDaysLast30} | Última atividade registrada: {(lastActivityDate != default ? lastActivityDate.ToString("dd/MM/yyyy") : "Sem registro recente")} | Total de atividades concluídas: {activitiesCompleted}");
        sb.AppendLine($"Colaboração no Fórum: {forumQuestionsCount} tópico(s) aberto(s), {forumCommentsCount} resposta(s) publicada(s), {forumSolutionsCount} resposta(s) marcada(s) como solução, {forumVotesReceived} curtida(s) recebida(s).");
        sb.AppendLine($"Contribuições de Conhecimento: {approvedProcessesCount} processo(s) homologado(s), {approvedContentsCount} conteúdo(s) aprovado(s) na Base de Conhecimento, {approvedReviewsCount} revisão(ões) de processo aprovada(s).");
        sb.AppendLine();
        sb.AppendLine($"Últimas {recentActivitiesSummary.Count} Atividades Respondidas (média recente: {avgRecentScore}%):");
        if (recentActivitiesSummary.Count > 0)
        {
            foreach (var line in recentActivitiesSummary) sb.AppendLine(line);
        }
        else
        {
            sb.AppendLine("- Nenhuma atividade respondida registrada até o momento.");
        }

        if (allWrongQa.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("Principais questões erradas nas últimas 5 atividades:");
            foreach (var w in allWrongQa.Take(8))
            {
                sb.AppendLine($"- [{w.ActivityTitle}] Pergunta: {w.Question}");
                if (!string.IsNullOrWhiteSpace(w.CorrectAnswer))
                {
                    sb.AppendLine($"  Gabarito esperado: {w.CorrectAnswer}");
                }
            }
        }

        var geminiReport = await _geminiAiService.GenerateUserProfileInsightAsync(user.FullName, sb.ToString());
        var usedGemini = !string.IsNullOrWhiteSpace(geminiReport);

        var finalInsight = usedGemini
            ? geminiReport!
            : $"Resumo Executivo:\n{user.FullName} ocupa atualmente {(rankPosition > 0 ? $"a {rankPosition}ª posição entre {totalRankedUsers} colaboradores" : "posição fora do ranking")}, acumulando {user.NexPoints} NexPoints e {badgesCount} emblema(s) conquistado(s).\n\n" +
              $"Desempenho nas Últimas 5 Atividades:\nForam analisadas {recentActivitiesSummary.Count} atividade(s) recente(s) com média de {avgRecentScore}% de aproveitamento" +
              (allWrongQa.Count > 0 ? $", apresentando {allWrongQa.Count} questão(ões) incorreta(s) que merecem reforço dirigido (destaque para \"{allWrongQa[0].Question}\")." : ", demonstrando domínio consistente nos temas avaliados.") + "\n\n" +
              $"Engajamento, Frequência e Ranking:\nOfensiva atual de {currentStreak} dia(s) (recorde de {longestStreak} dias), com {activeDaysLast30} dia(s) ativo(s) nos últimos 30 dias.\n\n" +
              $"Colaboração no Fórum e Contribuições:\nRegistrou {forumQuestionsCount} dúvida(s) e {forumCommentsCount} resposta(s) no Fórum ({forumSolutionsCount} solução(ões) validada(s)), além de {approvedProcessesCount} processo(s) e {approvedContentsCount} conteúdo(s) aprovados na Base de Conhecimento.\n\n" +
              $"Pontos de Atenção e Plano de Desenvolvimento:\n" +
              (allWrongQa.Count > 0
                  ? "Recomenda-se gerar uma atividade de reforço focada nos erros das últimas 5 avaliações e incentivar maior constância semanal."
                  : "Manter o ritmo atual, incentivando atuação como mentor/multiplicador no Fórum e na documentação de novos processos.");

        var distinctWrong = allWrongQa
            .GroupBy(w => w.Question, StringComparer.OrdinalIgnoreCase)
            .Select(g => g.First())
            .Take(6)
            .ToList();

        return Ok(new
        {
            insight = finalInsight,
            usedGemini,
            userName = user.FullName,
            summary = new
            {
                rankPosition,
                totalRankedUsers,
                nexPoints = user.NexPoints,
                currentStreak,
                longestStreak,
                activeDaysLast30,
                forumQuestionsCount,
                forumCommentsCount,
                forumSolutionsCount,
                approvedProcessesCount,
                approvedContentsCount,
                approvedReviewsCount,
                badgesCount,
                recentActivitiesCount = recentActivitiesSummary.Count,
                averageRecentScore = avgRecentScore
            },
            wrongQaItems = distinctWrong.Select(w => new { question = w.Question, correctAnswer = w.CorrectAnswer }).ToList(),
            wrongQuestionsSummary = distinctWrong.Select(w => w.Question).ToList()
        });
    }

    [HttpPost("{id:guid}/submit")]
    [AllowAnonymous]
    public async Task<IActionResult> SubmitQuiz(Guid id, [FromBody] SubmitQuizAttemptRequest request)
    {
        var quiz = await _context.Quizzes
            .Include(q => q.Activity)
            .Include(q => q.QuizQuestions)
                .ThenInclude(qq => qq.Options)
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null) return NotFound(new { message = "Quiz não encontrado." });

        var user = await GetOrFallbackUserAsync(request.UserId);
        if (user == null) return Unauthorized();

        var totalQuestions = quiz.QuizQuestions.Count;
        int correctCount = 0;
        var questionFeedback = new List<object>();

        // Detecta a modalidade do quiz a partir da coluna Modality (com fallback para ||META|| em registros legados)
        var quizModality = !string.IsNullOrWhiteSpace(quiz.Modality)
            ? quiz.Modality
            : (quiz.Activity?.Type == ActivityType.OpenQuestion ? "Perguntas Abertas" : "Múltipla Escolha");
        if (!string.IsNullOrWhiteSpace(quiz.Description) && quiz.Description.Contains("\n||META||"))
        {
            var metaRaw = quiz.Description.Split("\n||META||", 2)[1];
            var metaParts = metaRaw.Split("||");
            if (metaParts.Length >= 2 && !string.IsNullOrWhiteSpace(metaParts[1]) &&
                (string.IsNullOrWhiteSpace(quiz.Modality) || quiz.Modality == "Múltipla Escolha (Quiz)"))
            {
                quizModality = metaParts[1];
            }
        }

        foreach (var question in quiz.QuizQuestions)
        {
            var (cleanQuestionText, decodedType) = DecodeQuestionText(question.QuestionText, quizModality, question.Options.Count);
            var qType = !string.IsNullOrWhiteSpace(question.QuestionType) && question.QuestionType != "mc"
                ? question.QuestionType
                : decodedType;
            var isOpenQuestion = qType == "open";
            var isDragQuestion = qType == "drag";
            var isFillBlankQuestion = qType == "fill";

            var submitted = request.Answers?.FirstOrDefault(a => a.QuestionId == question.Id);
            var correctOption = question.Options.FirstOrDefault(o => o.IsCorrect);
            bool isCorrect = false;
            string userAnswerText = "Não respondida";

            if (submitted != null)
            {
                if (submitted.SelectedOptionId.HasValue && !isDragQuestion && !isOpenQuestion)
                {
                    var chosenOpt = question.Options.FirstOrDefault(o => o.Id == submitted.SelectedOptionId.Value);
                    if (chosenOpt != null)
                    {
                        userAnswerText = chosenOpt.OptionText;
                        isCorrect = chosenOpt.IsCorrect;
                    }
                }
                else if (!string.IsNullOrWhiteSpace(submitted.AnswerText))
                {
                    userAnswerText = submitted.AnswerText.Trim();

                    if (isDragQuestion && correctOption != null)
                    {
                        var expectedSteps = SplitDragSteps(correctOption.OptionText);
                        var submittedSteps = SplitDragSteps(userAnswerText);
                        isCorrect = expectedSteps.Count > 0 &&
                                    expectedSteps.Count == submittedSteps.Count &&
                                    expectedSteps.SequenceEqual(submittedSteps);
                    }
                    else if (isFillBlankQuestion && correctOption != null)
                    {
                        var normUser = NormalizeTextForEval(userAnswerText);
                        var normCorrect = NormalizeTextForEval(correctOption.OptionText);
                        isCorrect = !string.IsNullOrEmpty(normUser) &&
                                    (normUser == normCorrect ||
                                     (normUser.Length >= 4 && normCorrect.Contains(normUser)));
                    }
                    else if (isOpenQuestion)
                    {
                        isCorrect = EvaluateOpenAnswer(userAnswerText, correctOption?.OptionText);
                    }
                    else if (correctOption != null)
                    {
                        var normUser = NormalizeTextForEval(userAnswerText);
                        var normCorrect = NormalizeTextForEval(correctOption.OptionText);
                        isCorrect = normUser == normCorrect;
                    }
                }
            }

            if (isCorrect) correctCount++;

            questionFeedback.Add(new
            {
                questionId = question.Id,
                questionText = cleanQuestionText,
                userAnswer = userAnswerText,
                correctAnswer = correctOption?.OptionText ?? "Resposta discursiva avaliada",
                isCorrect
            });
        }

        int scorePercentage = totalQuestions > 0
            ? (int)Math.Round((double)correctCount / totalQuestions * 100)
            : 100;

        bool passed = scorePercentage >= 60;
        int baseXp = quiz.Activity?.XpAmount ?? 60;
        int xpEarned = passed
            ? Math.Max(15, (int)Math.Round(baseXp * (scorePercentage / 100.0)))
            : 10; // Consolation XP for participation

        if (quiz.Activity != null)
        {
            var existingUa = await _context.UserActivities
                .FirstOrDefaultAsync(ua => ua.UserId == user.Id && ua.ActivityId == quiz.ActivityId);

            if (existingUa == null)
            {
                existingUa = new UserActivity
                {
                    Id = Guid.NewGuid(),
                    UserId = user.Id,
                    ActivityId = quiz.ActivityId,
                    Score = scorePercentage,
                    Completed = true,
                    AssignedAt = DateTime.UtcNow,
                    CompletedAt = DateTime.UtcNow
                };
                await _context.UserActivities.AddAsync(existingUa);
            }
            else
            {
                existingUa.Score = Math.Max(existingUa.Score, scorePercentage);
                existingUa.Completed = true;
                existingUa.CompletedAt = DateTime.UtcNow;
            }
        }

        var fullLogPayload = JsonSerializer.Serialize(new
        {
            quizId = quiz.Id,
            quizTitle = quiz.Title,
            scorePercentage,
            correctCount,
            totalQuestions,
            xpEarned,
            qaList = questionFeedback
        });

        // NexPoints só serão creditados após aprovação do Administrador (Details é coluna PostgreSQL text)
        await _context.LearningLogs.AddAsync(new LearningLog
        {
            Id = Guid.NewGuid(),
            UserId = user.Id,
            Action = "QUIZ_XP_PENDING",
            Details = fullLogPayload,
            CreatedAt = DateTime.UtcNow
        });

        await _context.SaveChangesAsync();

        await _userStatsService.IncrementActivitiesCompletedAsync(user.Id);

        return Ok(new
        {
            quizId = quiz.Id,
            quizTitle = quiz.Title,
            scorePercentage,
            correctCount,
            totalQuestions,
            passed,
            xpEarned,
            xpPendingApproval = true,
            questionResults = questionFeedback
        });
    }

    [HttpGet("pending-xp")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> GetPendingXpApprovals([FromQuery] bool includeAll = false)
    {
        var query = _context.LearningLogs
            .Include(l => l.User)
            .AsQueryable();

        if (includeAll)
        {
            query = query.Where(l =>
                l.Action == "QUIZ_XP_PENDING" ||
                l.Action == "QUIZ_XP_APPROVED" ||
                l.Action == "QUIZ_XP_REJECTED");
        }
        else
        {
            query = query.Where(l => l.Action == "QUIZ_XP_PENDING");
        }

        var pendingLogs = await query
            .OrderByDescending(l => l.CreatedAt)
            .ToListAsync();

        var items = new List<object>();
        foreach (var log in pendingLogs)
        {
            string quizTitle = "Atividade Concluída";
            int scorePercentage = 0;
            int correctCount = 0;
            int totalQuestions = 0;
            int xpEarned = 0;
            string? rejectionReason = null;

            if (!string.IsNullOrWhiteSpace(log.Details))
            {
                try
                {
                    var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                    if (doc.TryGetProperty("quizTitle", out var qt)) quizTitle = qt.GetString() ?? quizTitle;
                    if (doc.TryGetProperty("scorePercentage", out var sp)) scorePercentage = sp.GetInt32();
                    if (doc.TryGetProperty("correctCount", out var cc)) correctCount = cc.GetInt32();
                    if (doc.TryGetProperty("totalQuestions", out var tq)) totalQuestions = tq.GetInt32();
                    if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
                    if (doc.TryGetProperty("rejectionReason", out var rr)) rejectionReason = rr.GetString();
                }
                catch
                {
                    // ignore malformed json
                }
            }

            var status = log.Action == "QUIZ_XP_APPROVED"
                ? "Approved"
                : log.Action == "QUIZ_XP_REJECTED"
                    ? "Rejected"
                    : "Pending";

            items.Add(new
            {
                id = log.Id,
                userId = log.UserId,
                userName = log.User?.FullName ?? "Colaborador",
                userEmail = log.User?.Email ?? string.Empty,
                quizTitle,
                scorePercentage,
                correctCount,
                totalQuestions,
                xpEarned,
                status,
                rejectionReason,
                createdAt = log.CreatedAt
            });
        }

        return Ok(items);
    }

    [HttpPost("attempts/{logId:guid}/approve-xp")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> ApproveAttemptXp(Guid logId)
    {
        var log = await _context.LearningLogs.FirstOrDefaultAsync(l => l.Id == logId);
        if (log == null) return NotFound(new { message = "Solicitação de pontuação não encontrada." });
        if (log.Action != "QUIZ_XP_PENDING")
        {
            return BadRequest(new { message = "Esta solicitação de pontuação já foi processada." });
        }

        int xpEarned = 0;
        if (!string.IsNullOrWhiteSpace(log.Details))
        {
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
            }
            catch
            {
                // ignore
            }
        }

        log.Action = "QUIZ_XP_APPROVED";
        await _context.SaveChangesAsync();

        if (xpEarned > 0)
        {
            await _userStatsService.AddXpAsync(log.UserId, xpEarned);
        }

        return Ok(new { message = "NexPoints aprovados e creditados com sucesso!", xpCredited = xpEarned });
    }

    [HttpPost("attempts/{logId:guid}/reject-xp")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> RejectAttemptXp(Guid logId, [FromBody] RejectXpRequest? request = null)
    {
        var log = await _context.LearningLogs.FirstOrDefaultAsync(l => l.Id == logId);
        if (log == null) return NotFound(new { message = "Solicitação de pontuação não encontrada." });
        if (log.Action != "QUIZ_XP_PENDING")
        {
            return BadRequest(new { message = "Esta solicitação de pontuação já foi processada." });
        }

        string quizTitle = "Atividade Concluída";
        int scorePercentage = 0, correctCount = 0, totalQuestions = 0, xpEarned = 0;
        if (!string.IsNullOrWhiteSpace(log.Details))
        {
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                if (doc.TryGetProperty("quizTitle", out var qt)) quizTitle = qt.GetString() ?? quizTitle;
                if (doc.TryGetProperty("scorePercentage", out var sp)) scorePercentage = sp.GetInt32();
                if (doc.TryGetProperty("correctCount", out var cc)) correctCount = cc.GetInt32();
                if (doc.TryGetProperty("totalQuestions", out var tq)) totalQuestions = tq.GetInt32();
                if (doc.TryGetProperty("xpEarned", out var xp)) xpEarned = xp.GetInt32();
            }
            catch { }
        }

        log.Action = "QUIZ_XP_REJECTED";
        log.CreatedAt = DateTime.UtcNow;
        log.Details = JsonSerializer.Serialize(new
        {
            quizTitle,
            scorePercentage,
            correctCount,
            totalQuestions,
            xpEarned,
            rejectionReason = string.IsNullOrWhiteSpace(request?.Reason) ? "Reprovado pela Administração." : request.Reason.Trim()
        });
        await _context.SaveChangesAsync();

        return Ok(new { message = "Solicitação de NexPoints reprovada." });
    }

    [HttpPost("{id:guid}/assign")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> AssignUsers(Guid id, [FromBody] AssignQuizUsersRequest request)
    {
        var quiz = await _context.Quizzes.Include(q => q.Activity).FirstOrDefaultAsync(q => q.Id == id);
        if (quiz == null) return NotFound();

        var targetUserIds = request.UserIds ?? new List<Guid>();
        int assignedCount = 0;

        foreach (var uid in targetUserIds)
        {
            var exists = await _context.UserActivities
                .AnyAsync(ua => ua.UserId == uid && ua.ActivityId == quiz.ActivityId);
            if (!exists)
            {
                await _context.UserActivities.AddAsync(new UserActivity
                {
                    Id = Guid.NewGuid(),
                    UserId = uid,
                    ActivityId = quiz.ActivityId,
                    Score = 0,
                    Completed = false,
                    AssignedAt = DateTime.UtcNow
                });
                assignedCount++;
            }
        }

        await _context.SaveChangesAsync();
        return Ok(new { assignedCount, totalSelected = targetUserIds.Count });
    }

    [HttpGet("user-attempts/{userId:guid}")]
    [Authorize]
    public async Task<IActionResult> GetUserAttempts(Guid userId)
    {
        var logs = await _context.LearningLogs
            .Where(l => l.UserId == userId &&
                        (l.Action == "QUIZ_ATTEMPT" ||
                         l.Action == "QUIZ_XP_PENDING" ||
                         l.Action == "QUIZ_XP_APPROVED" ||
                         l.Action == "QUIZ_XP_REJECTED"))
            .OrderByDescending(l => l.CreatedAt)
            .Take(25)
            .ToListAsync();

        var attempts = new List<object>();
        foreach (var log in logs)
        {
            if (string.IsNullOrWhiteSpace(log.Details)) continue;
            try
            {
                var doc = JsonSerializer.Deserialize<JsonElement>(log.Details);
                attempts.Add(new
                {
                    id = log.Id,
                    action = log.Action,
                    createdAt = log.CreatedAt,
                    details = doc
                });
            }
            catch
            {
                // ignore malformed json
            }
        }

        return Ok(attempts);
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var quiz = await _context.Quizzes
            .Include(q => q.QuizQuestions)
                .ThenInclude(qq => qq.Options)
            .FirstOrDefaultAsync(q => q.Id == id);

        if (quiz == null) return NotFound();

        _context.Quizzes.Remove(quiz);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    private Guid? GetCurrentUserId()
    {
        var idStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(idStr, out var g) ? g : null;
    }

    private async Task<User?> GetOrFallbackUserAsync(Guid? explicitUserId = null)
    {
        if (explicitUserId.HasValue && explicitUserId.Value != Guid.Empty)
        {
            var u = await _context.Users.FindAsync(explicitUserId.Value);
            if (u != null) return u;
        }

        var claimId = GetCurrentUserId();
        if (claimId.HasValue)
        {
            var u = await _context.Users.FindAsync(claimId.Value);
            if (u != null) return u;
        }

        return await _context.Users.FirstOrDefaultAsync();
    }

    private static string BuildQuizMetadataDescription(
        string? description,
        string? category,
        string? modality,
        string? sourceTitle)
    {
        var desc = string.IsNullOrWhiteSpace(description) ? "Avaliação técnica interativa" : description.Trim();
        var cat = string.IsNullOrWhiteSpace(category) ? "Geral" : category.Trim();
        var mod = string.IsNullOrWhiteSpace(modality) ? "Múltipla Escolha" : modality.Trim();
        var src = string.IsNullOrWhiteSpace(sourceTitle) ? "Base NextStep" : sourceTitle.Trim();
        return $"{desc}\n||META||{cat}||{mod}||{src}";
    }

    private static object MapQuizDto(Quiz q, Guid? currentUserId)
    {
        var rawDesc = q.Description ?? q.Activity?.Description ?? "";
        var cleanDesc = rawDesc;
        var category = q.Activity?.Process?.Category?.Name
                       ?? q.Activity?.Content?.Category?.Name
                       ?? "Geral";
        var modality = !string.IsNullOrWhiteSpace(q.Modality)
            ? q.Modality
            : (q.Activity?.Type == ActivityType.OpenQuestion ? "Perguntas Abertas" : "Múltipla Escolha (Quiz)");
        var sourceTitle = q.Activity?.Process?.Title ?? q.Activity?.Content?.Title ?? "Base de Conhecimento";

        if (rawDesc.Contains("\n||META||"))
        {
            var parts = rawDesc.Split("\n||META||", 2);
            cleanDesc = parts[0];
            var metaParts = parts[1].Split("||");
            if (metaParts.Length >= 1 && !string.IsNullOrWhiteSpace(metaParts[0])) category = metaParts[0];
            if (metaParts.Length >= 2 && !string.IsNullOrWhiteSpace(metaParts[1]) &&
                (string.IsNullOrWhiteSpace(q.Modality) || q.Modality == "Múltipla Escolha (Quiz)"))
            {
                modality = metaParts[1];
            }
            if (metaParts.Length >= 3 && !string.IsNullOrWhiteSpace(metaParts[2])) sourceTitle = metaParts[2];
        }

        UserActivity? userAct = null;
        if (currentUserId.HasValue && q.Activity?.UserActivities != null)
        {
            userAct = q.Activity.UserActivities.FirstOrDefault(ua => ua.UserId == currentUserId.Value);
        }

        var levelInt = (int)(q.Activity?.Level ?? TechnicalLevel.Beginner);

        var userActivities = q.Activity?.UserActivities ?? new List<UserActivity>();
        var completedActivities = userActivities.Where(ua => ua.Completed).ToList();
        var passedCount = completedActivities.Count(ua => ua.Score >= 60);
        var failedCount = completedActivities.Count(ua => ua.Score < 60);
        var averageScore = completedActivities.Count > 0
            ? (int)Math.Round(completedActivities.Average(ua => ua.Score))
            : 0;

        return new
        {
            id = q.Id,
            activityId = q.ActivityId,
            title = q.Title,
            description = cleanDesc,
            category,
            modality,
            sourceTitle,
            xpAmount = q.Activity?.XpAmount ?? 60,
            level = levelInt,
            levelLabel = levelInt == 0 ? "Iniciante" : levelInt == 1 ? "Intermediário" : "Avançado",
            authorName = q.Activity?.Author?.FullName ?? "Liderança Técnica",
            questionsCount = q.QuizQuestions?.Count ?? 0,
            assignedUsersCount = userActivities.Count,
            assignedUserIds = userActivities.Select(ua => ua.UserId).Distinct().ToList(),
            respondentsCount = completedActivities.Count,
            passedCount,
            failedCount,
            averageScore,
            userCompleted = userAct?.Completed ?? false,
            userScore = userAct?.Score ?? 0,
            createdAt = DateTime.SpecifyKind(q.CreatedAt, DateTimeKind.Utc).ToString("O"),
            questions = (q.QuizQuestions ?? new List<QuizQuestion>())
                .OrderBy(qq => qq.CreatedAt)
                .Select(qq =>
                {
                    var (cleanText, decodedType) = DecodeQuestionText(qq.QuestionText, modality, qq.Options?.Count ?? 0);
                    var resolvedType = !string.IsNullOrWhiteSpace(qq.QuestionType) && qq.QuestionType != "mc"
                        ? qq.QuestionType
                        : decodedType;
                    return new
                    {
                        id = qq.Id,
                        questionText = cleanText,
                        questionType = resolvedType,
                        options = (qq.Options ?? new List<QuizOption>())
                            .OrderBy(o => o.OrderIndex)
                            .ThenBy(o => o.CreatedAt)
                            .Select(o => new
                            {
                                id = o.Id,
                                optionText = o.OptionText,
                                isCorrect = o.IsCorrect,
                                orderIndex = o.OrderIndex
                            })
                            .ToList()
                    };
                })
                .ToList()
        };
    }

    private static string NormalizeQuestionTypeCode(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return string.Empty;
        var lower = raw.Trim().ToLowerInvariant();
        if (lower == "open" || lower.Contains("aberta") || lower.Contains("dissertativa")) return "open";
        if (lower == "drag" || lower.Contains("arrastar")) return "drag";
        if (lower == "fill" || lower.Contains("lacuna")) return "fill";
        if (lower == "tf" || lower.Contains("verdadeiro")) return "tf";
        if (lower == "mc" || lower.Contains("múltipla") || lower.Contains("multipla")) return "mc";
        return string.Empty;
    }

    private static string QuestionTypeCodeToModality(string code) => code switch
    {
        "open" => "Perguntas Abertas",
        "drag" => "Arrastar e Soltar",
        "fill" => "Preencher Lacunas",
        "tf" => "Verdadeiro ou Falso",
        _ => "Múltipla Escolha (Quiz)"
    };

    private static (string CleanText, string QuestionType) DecodeQuestionText(
        string? rawText,
        string fallbackModality,
        int optionsCount)
    {
        var text = rawText ?? string.Empty;
        var match = Regex.Match(text, @"^\|\|QTYPE:(mc|tf|open|fill|drag)\|\|");
        if (match.Success)
        {
            return (text[match.Length..].Trim(), match.Groups[1].Value);
        }

        var inferred = NormalizeQuestionTypeCode(fallbackModality);
        if (string.IsNullOrEmpty(inferred))
        {
            inferred = optionsCount == 0 ? "open" : "mc";
        }
        return (text, inferred);
    }

    private static string NormalizeTextForEval(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return string.Empty;
        var normalized = input.Trim().ToLowerInvariant().Normalize(System.Text.NormalizationForm.FormD);
        var sb = new System.Text.StringBuilder(normalized.Length);
        foreach (var ch in normalized)
        {
            var cat = System.Globalization.CharUnicodeInfo.GetUnicodeCategory(ch);
            if (cat != System.Globalization.UnicodeCategory.NonSpacingMark)
            {
                sb.Append(char.IsLetterOrDigit(ch) || char.IsWhiteSpace(ch) ? ch : ' ');
            }
        }
        return Regex.Replace(sb.ToString(), @"\s+", " ").Trim();
    }

    private static List<string> SplitDragSteps(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return new List<string>();
        var parts = Regex.Split(raw, @"\s*(?:→|->|\|)\s*");
        return parts
            .Select(p => Regex.Replace(p.Trim(), @"^\d+[º°\.\)\-]\s*", ""))
            .Select(NormalizeTextForEval)
            .Where(s => !string.IsNullOrWhiteSpace(s))
            .ToList();
    }

    private static bool EvaluateOpenAnswer(string userAnswer, string? referenceAnswer)
    {
        var normUser = NormalizeTextForEval(userAnswer);
        var userWords = normUser.Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(w => w.Length >= 3)
            .Distinct()
            .ToList();

        if (normUser.Length < 15 || userWords.Count < 3)
            return false;

        if (string.IsNullOrWhiteSpace(referenceAnswer))
            return true;

        var stopwords = new HashSet<string>
        {
            "para", "com", "sem", "que", "dos", "das", "nos", "nas", "por", "uma", "uns", "umas",
            "como", "mais", "menos", "sobre", "entre", "apos", "antes", "deve", "devem", "ser",
            "sao", "esta", "estao", "isso", "este", "esta", "esse", "essa", "pelo", "pela", "todo", "toda"
        };

        var refKeywords = NormalizeTextForEval(referenceAnswer)
            .Split(' ', StringSplitOptions.RemoveEmptyEntries)
            .Where(w => w.Length >= 4 && !stopwords.Contains(w))
            .Distinct()
            .ToList();

        if (refKeywords.Count == 0)
            return userWords.Count >= 4;

        var matches = refKeywords.Count(rk =>
            userWords.Any(uw => uw == rk || (rk.Length >= 5 && uw.StartsWith(rk[..5])) || (uw.Length >= 5 && rk.StartsWith(uw[..5]))));

        return matches >= Math.Min(2, refKeywords.Count);
    }

    private static List<CreateQuizQuestionRequest> BuildAiQuestionsForTopic(
        string topic,
        string category,
        string modality,
        int level)
    {
        if (modality.Contains("Misto", StringComparison.OrdinalIgnoreCase))
        {
            return new List<CreateQuizQuestionRequest>
            {
                new()
                {
                    QuestionText = $"Com base em \"{topic}\" ({category}), qual é o objetivo central deste procedimento corporativo?",
                    QuestionType = "mc",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Garantir padronização operacional, rastreabilidade e qualidade nas entregas da equipe.", IsCorrect = true },
                        new() { OptionText = "Eliminar revisões técnicas e registros de auditoria.", IsCorrect = false },
                        new() { OptionText = "Centralizar decisões sem documentação na Base de Conhecimento.", IsCorrect = false },
                        new() { OptionText = "Aplicar alterações em produção sem testes prévios.", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Sobre \"{topic}\": Toda exceção ou falha identificada durante a execução deve ser registrada e validada conforme a Central de Erros Conhecidos.",
                    QuestionType = "tf",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Verdadeiro", IsCorrect = true },
                        new() { OptionText = "Falso", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Complete a lacuna sobre \"{topic}\": Na padronização de {category}, toda entrega crítica deve possuir registro de __________ e validação técnica.",
                    QuestionType = "fill",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "auditoria", IsCorrect = true },
                        new() { OptionText = "improviso", IsCorrect = false },
                        new() { OptionText = "descarte", IsCorrect = false },
                        new() { OptionText = "anonimato", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Arraste e ordene as etapas na sequência correta de execução para \"{topic}\":",
                    QuestionType = "drag",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Triagem de requisitos → Execução padronizada → Revisão técnica → Homologação e registro", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"Explique com suas palavras qual conduta o colaborador deve adotar ao detectar um desvio crítico durante \"{topic}\".",
                    QuestionType = "open",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Conter o impacto imediatamente, consultar a Central de Erros Conhecidos, registrar evidências e acionar a revisão técnica ou liderança.", IsCorrect = true }
                    }
                }
            };
        }

        if (modality.Contains("Aberta", StringComparison.OrdinalIgnoreCase) ||
            modality.Contains("Dissertativa", StringComparison.OrdinalIgnoreCase))
        {
            return new List<CreateQuizQuestionRequest>
            {
                new()
                {
                    QuestionText = $"Explique com suas palavras qual é o objetivo central do procedimento \"{topic}\" ({category}) e quais riscos operacionais ele ajuda a mitigar.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = $"O procedimento \"{topic}\" padroniza a execução em {category}, garantindo rastreabilidade, qualidade técnica, conformidade e redução de retrabalho ou falhas operacionais.", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"Descreva como o colaborador deve agir ao identificar uma exceção ou desvio durante a execução de \"{topic}\".",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Deve conter o impacto imediatamente, consultar a Central de Erros Conhecidos, registrar evidências do ocorrido e acionar a revisão técnica ou liderança para validação.", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"Quais evidências ou critérios de validação confirmam que a entrega vinculada a \"{topic}\" está pronta para homologação final?",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Checklist completo verificado, conformidade com os padrões de segurança e qualidade, documentação atualizada na Base de Conhecimento e registro formal de aprovação.", IsCorrect = true }
                    }
                }
            };
        }

        if (modality.Contains("Lacuna", StringComparison.OrdinalIgnoreCase))
        {
            return new List<CreateQuizQuestionRequest>
            {
                new()
                {
                    QuestionText = $"Complete a lacuna sobre \"{topic}\": Na padronização corporativa de {category}, toda etapa crítica deve possuir registro de __________ e validação técnica.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "auditoria", IsCorrect = true },
                        new() { OptionText = "improviso", IsCorrect = false },
                        new() { OptionText = "descarte", IsCorrect = false },
                        new() { OptionText = "anonimato", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Complete a lacuna: Caso ocorra uma exceção durante a execução de \"{topic}\", o colaborador deve consultar imediatamente a __________.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Central de Erros Conhecidos", IsCorrect = true },
                        new() { OptionText = "planilha pessoal offline", IsCorrect = false },
                        new() { OptionText = "fila de descarte", IsCorrect = false },
                        new() { OptionText = "lixeira temporária", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Complete a lacuna: A homologação final do fluxo \"{topic}\" garante rastreabilidade e __________ para toda a equipe.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "segurança operacional", IsCorrect = true },
                        new() { OptionText = "redundância desnecessária", IsCorrect = false },
                        new() { OptionText = "bloqueio de leitura", IsCorrect = false },
                        new() { OptionText = "perda de contexto", IsCorrect = false }
                    }
                }
            };
        }

        if (modality.Contains("Arrastar", StringComparison.OrdinalIgnoreCase))
        {
            return new List<CreateQuizQuestionRequest>
            {
                new()
                {
                    QuestionText = $"Arraste e ordene as etapas na sequência correta de execução recomendada para \"{topic}\":",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Triagem de requisitos → Execução padronizada → Revisão técnica → Homologação e registro", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"Ordene corretamente o fluxo de tratamento de exceções ou incidentes dentro de \"{topic}\" ({category}):",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Identificação da anomalia → Contenção imediata → Aplicação da solução → Documentação na Base de Conhecimento", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"Coloque em ordem cronológica as fases de melhoria contínua aplicadas ao processo \"{topic}\":",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Coleta de métricas → Diagnóstico de gargalos → Atualização do guia → Capacitação da equipe", IsCorrect = true }
                    }
                }
            };
        }

        if (modality.Contains("Verdadeiro", StringComparison.OrdinalIgnoreCase))
        {
            return new List<CreateQuizQuestionRequest>
            {
                new()
                {
                    QuestionText = $"Sobre \"{topic}\": É obrigatório seguir todas as etapas de verificação e registrar anomalias na Base Colaborativa para preservar o conhecimento do time.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Verdadeiro", IsCorrect = true },
                        new() { OptionText = "Falso", IsCorrect = false }
                    }
                },
                new()
                {
                    QuestionText = $"Em \"{topic}\", alterações em produção ou mudanças críticas de fluxo podem ser aplicadas diretamente sem revisão ou validação prévia.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Verdadeiro", IsCorrect = false },
                        new() { OptionText = "Falso", IsCorrect = true }
                    }
                },
                new()
                {
                    QuestionText = $"A documentação atualizada de \"{topic}\" ({category}) reduz o tempo de onboarding e evita retrabalho entre equipes.",
                    Options = new List<CreateQuizOptionRequest>
                    {
                        new() { OptionText = "Verdadeiro", IsCorrect = true },
                        new() { OptionText = "Falso", IsCorrect = false }
                    }
                }
            };
        }

        // Default: Multi-question Multiple Choice Quiz (3 questions)
        return new List<CreateQuizQuestionRequest>
        {
            new()
            {
                QuestionText = $"Com base no documento \"{topic}\" ({category}), qual é o objetivo primordial da padronização deste procedimento na NextStep?",
                Options = new List<CreateQuizOptionRequest>
                {
                    new() { OptionText = "Garantir consistência operacional, reduzir retrabalho e preservar o conhecimento técnico da equipe.", IsCorrect = true },
                    new() { OptionText = "Aumentar a burocracia interna sem impacto na qualidade final das entregas.", IsCorrect = false },
                    new() { OptionText = "Centralizar a informação em apenas um colaborador sem compartilhamento.", IsCorrect = false },
                    new() { OptionText = "Eliminar a necessidade de validação técnica e testes de qualidade.", IsCorrect = false }
                }
            },
            new()
            {
                QuestionText = $"Durante a aplicação prática de \"{topic}\", qual é a conduta recomendada ao identificar um comportamento inesperado ou gargalo recorrente?",
                Options = new List<CreateQuizOptionRequest>
                {
                    new() { OptionText = "Consultar a Central de Erros Conhecidos, aplicar a contenção homologada e documentar o aprendizado.", IsCorrect = true },
                    new() { OptionText = "Ignorar o alerta caso o sistema continue respondendo parcialmente.", IsCorrect = false },
                    new() { OptionText = "Desativar os mecanismos de monitoramento e logs de auditoria.", IsCorrect = false },
                    new() { OptionText = "Aguardar o encerramento do trimestre para comunicar a equipe.", IsCorrect = false }
                }
            },
            new()
            {
                QuestionText = $"Qual indicador confirma que a execução de \"{topic}\" atingiu o padrão de qualidade esperado (Nível {(level == 0 ? "Iniciante" : level == 1 ? "Intermediário" : "Avançado")})?",
                Options = new List<CreateQuizOptionRequest>
                {
                    new() { OptionText = "Todas as etapas do checklist validadas em conformidade com os critérios técnicos e de segurança.", IsCorrect = true },
                    new() { OptionText = "Execução parcial sem conferência dos requisitos de entrada.", IsCorrect = false },
                    new() { OptionText = "Aprovação informal sem registro na plataforma.", IsCorrect = false },
                    new() { OptionText = "Ausência de métricas ou evidências de conclusão.", IsCorrect = false }
                }
            }
        };
    }

    private async Task EnsureDefaultQuizzesSeededAsync()
    {
        var admin = await _context.Users.FirstOrDefaultAsync(u => u.Role == UserRole.Admin)
                    ?? await _context.Users.FirstOrDefaultAsync();
        if (admin == null) return;

        var processes = await _context.Processes.Include(p => p.Category).ToListAsync();
        var firstProc = processes.FirstOrDefault();

        var defaultQuizzes = new List<(string Title, string Desc, string Category, string Modality, string Source, int Xp, TechnicalLevel Level, List<CreateQuizQuestionRequest> Questions)>
        {
            (
                "Quiz de Segurança da Informação, Incidentes e LGPD",
                "Avalie seu domínio sobre resposta a incidentes, proteção de dados pessoais (LGPD) e credenciais corporativas.",
                "Segurança",
                "Múltipla Escolha (Quiz)",
                "Resposta a Incidentes de Segurança e LGPD",
                100,
                TechnicalLevel.Intermediate,
                new List<CreateQuizQuestionRequest>
                {
                    new()
                    {
                        QuestionText = "Ao identificar um incidente de vazamento ou comprometimento de credencial em produção, qual é o primeiro passo obrigatório?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "Isolar imediatamente o serviço ou revogar a credencial afetada e acionar o canal de resposta rápida.", IsCorrect = true },
                            new() { OptionText = "Aguardar 24 horas para verificar se o acesso indevido se repete.", IsCorrect = false },
                            new() { OptionText = "Apagar os logs de auditoria do servidor para liberar espaço.", IsCorrect = false },
                            new() { OptionText = "Compartilhar a senha antiga no chat geral para conferência.", IsCorrect = false }
                        }
                    },
                    new()
                    {
                        QuestionText = "De acordo com a LGPD e as diretrizes NextStep, como devem ser tratadas senhas temporárias geradas pela Administração?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "Devem exigir troca obrigatória no primeiro login por uma senha forte exclusiva do colaborador.", IsCorrect = true },
                            new() { OptionText = "Podem ser mantidas permanentemente sem necessidade de alteração.", IsCorrect = false },
                            new() { OptionText = "Não precisam conter caracteres especiais nem letras maiúsculas.", IsCorrect = false },
                            new() { OptionText = "Podem ser compartilhadas entre membros do mesmo setor.", IsCorrect = false }
                        }
                    },
                    new()
                    {
                        QuestionText = "Após a contenção e correção de um incidente crítico, onde a equipe deve registrar a causa raiz e a solução definitiva?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "Na Base de Conhecimento Colaborativa (Erro Comum / Estudo de Caso) para prevenir recorrências.", IsCorrect = true },
                            new() { OptionText = "Apenas em anotações locais na máquina do desenvolvedor.", IsCorrect = false },
                            new() { OptionText = "Não é necessário documentar incidentes já resolvidos.", IsCorrect = false },
                            new() { OptionText = "Somente em relatórios anuais externos.", IsCorrect = false }
                        }
                    }
                }
            ),
            (
                "Quiz de Arquitetura: Webhooks, Filas Assíncronas e CI/CD AWS",
                "Teste seus conhecimentos sobre resiliência de APIs, desacoplamento com filas e deploy contínuo em nuvem.",
                "Técnico",
                "Múltipla Escolha (Quiz)",
                "Deploy Contínuo em Produção (CI/CD AWS)",
                120,
                TechnicalLevel.Advanced,
                new List<CreateQuizQuestionRequest>
                {
                    new()
                    {
                        QuestionText = "Qual padrão arquitetural resolve falhas de timeout quando um webhook externo depende de processamento em um sistema legado lento?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "Responder HTTP 200 imediatamente após validar a assinatura e enfileirar o evento (RabbitMQ/SQS) para processamento assíncrono.", IsCorrect = true },
                            new() { OptionText = "Aumentar o timeout da requisição síncrona para 10 minutos.", IsCorrect = false },
                            new() { OptionText = "Desabilitar a validação de segurança do webhook.", IsCorrect = false },
                            new() { OptionText = "Bloquear novas requisições até o banco legado responder.", IsCorrect = false }
                        }
                    },
                    new()
                    {
                        QuestionText = "Para evitar duplicidade no processamento de mensagens em filas com política de retry, qual técnica é indispensável?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "Garantir idempotência utilizando uma chave única do evento (event_id).", IsCorrect = true },
                            new() { OptionText = "Desligar todas as retentativas automáticas.", IsCorrect = false },
                            new() { OptionText = "Reiniciar o banco de dados a cada webhook recebido.", IsCorrect = false },
                            new() { OptionText = "Executar apenas em horário comercial.", IsCorrect = false }
                        }
                    },
                    new()
                    {
                        QuestionText = "No fluxo de Deploy Contínuo na AWS da NextStep, o que deve ser validado imediatamente após o push da imagem Docker e atualização do container?",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "O endpoint de healthcheck (/api/health) e a conectividade com o banco RDS MySQL.", IsCorrect = true },
                            new() { OptionText = "A exclusão manual das tabelas de produção.", IsCorrect = false },
                            new() { OptionText = "A desativação do certificado SSL.", IsCorrect = false },
                            new() { OptionText = "O bloqueio do bucket S3 de imagens.", IsCorrect = false }
                        }
                    }
                }
            ),
            (
                "Quiz de Padronização Editorial, Metadados e SEO",
                "Verifique seu conhecimento sobre revisão editorial, acessibilidade em imagens e indexação.",
                "Editorial",
                "Preencher Lacunas",
                "Fluxo de Revisão Editorial",
                80,
                TechnicalLevel.Beginner,
                new List<CreateQuizQuestionRequest>
                {
                    new()
                    {
                        QuestionText = "Complete a lacuna: Para garantir acessibilidade e indexação correta, todas as imagens publicadas devem possuir o atributo __________ descritivo.",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "alt (texto alternativo)", IsCorrect = true },
                            new() { OptionText = "hidden", IsCorrect = false },
                            new() { OptionText = " autoplay", IsCorrect = false },
                            new() { OptionText = "script", IsCorrect = false }
                        }
                    },
                    new()
                    {
                        QuestionText = "Complete a lacuna: Antes de exportar ativos visuais para a web, o perfil de cores deve ser convertido de CMYK para __________.",
                        Options = new List<CreateQuizOptionRequest>
                        {
                            new() { OptionText = "sRGB (formatos otimizados WebP/PNG)", IsCorrect = true },
                            new() { OptionText = "BMP sem compressão", IsCorrect = false },
                            new() { OptionText = "RAW de impressão", IsCorrect = false },
                            new() { OptionText = "TIFF monocromático", IsCorrect = false }
                        }
                    }
                }
            )
        };

        foreach (var item in defaultQuizzes)
        {
            var act = new Activity
            {
                Id = Guid.NewGuid(),
                Title = item.Title,
                Description = item.Desc,
                Type = ActivityType.Quiz,
                XpAmount = item.Xp,
                Level = item.Level,
                ProcessId = firstProc?.Id,
                AuthorId = admin.Id,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };
            await _context.Activities.AddAsync(act);

            var quiz = new Quiz
            {
                Id = Guid.NewGuid(),
                Title = item.Title,
                Description = BuildQuizMetadataDescription(item.Desc, item.Category, item.Modality, item.Source),
                ActivityId = act.Id,
                CreatedAt = DateTime.UtcNow
            };

            var qEntities = new List<QuizQuestion>();
            foreach (var q in item.Questions)
            {
                var qq = new QuizQuestion
                {
                    Id = Guid.NewGuid(),
                    QuizId = quiz.Id,
                    QuestionText = q.QuestionText,
                    CreatedAt = DateTime.UtcNow,
                    Options = q.Options.Select(o => new QuizOption
                    {
                        Id = Guid.NewGuid(),
                        OptionText = o.OptionText,
                        IsCorrect = o.IsCorrect,
                        CreatedAt = DateTime.UtcNow
                    }).ToList()
                };
                qEntities.Add(qq);
            }

            quiz.QuizQuestions = qEntities;
            await _context.Quizzes.AddAsync(quiz);
        }

        await _context.SaveChangesAsync();
    }
}

public class CreateQuizRequest
{
    public string Title { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? Category { get; set; }
    public string? Modality { get; set; }
    public string? SourceTitle { get; set; }
    public int XpAmount { get; set; } = 60;
    public int Level { get; set; } = 0;
    public int ActivityType { get; set; } = 0;
    public Guid? ProcessId { get; set; }
    public Guid? ContentId { get; set; }
    public List<CreateQuizQuestionRequest> Questions { get; set; } = new();
}

public class CreateQuizQuestionRequest
{
    public string QuestionText { get; set; } = string.Empty;
    public string? QuestionType { get; set; }
    public List<CreateQuizOptionRequest> Options { get; set; } = new();
}

public class CreateQuizOptionRequest
{
    public string OptionText { get; set; } = string.Empty;
    public bool IsCorrect { get; set; }
}

public class GenerateAiQuizRequest
{
    public string TopicTitle { get; set; } = string.Empty;
    public string? Category { get; set; }
    public string? Modality { get; set; }
    public int Level { get; set; } = 1;
    public int XpAmount { get; set; } = 80;
    public bool SaveToDatabase { get; set; } = true;
    public string? CustomTitle { get; set; }
    public string? CustomDescription { get; set; }
    public string? ReinforcementContext { get; set; }
    public List<ReinforcementWrongQuestionItem>? WrongQuestions { get; set; }
}

public class ReinforcementWrongQuestionItem
{
    public string Question { get; set; } = string.Empty;
    public string? CorrectAnswer { get; set; }
}

public class SubmitQuizAttemptRequest
{
    public Guid? UserId { get; set; }
    public List<SubmittedQuizAnswerItem> Answers { get; set; } = new();
}

public class SubmittedQuizAnswerItem
{
    public Guid QuestionId { get; set; }
    public Guid? SelectedOptionId { get; set; }
    public string? AnswerText { get; set; }
}

public class AssignQuizUsersRequest
{
    public List<Guid> UserIds { get; set; } = new();
}

public class GenerateLearningInsightRequest
{
    public Guid? AttemptLogId { get; set; }
    public Guid? UserId { get; set; }
    public Guid? QuizId { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string ActivityTitle { get; set; } = string.Empty;
    public string Score { get; set; } = string.Empty;
    public List<InsightQuestionAnswerDto>? QaList { get; set; }
}

public class GenerateTeamInsightRequest
{
    public List<Guid>? UserIds { get; set; }
    public string? GroupName { get; set; }
}

public class RejectXpRequest
{
    public string? Reason { get; set; }
}
