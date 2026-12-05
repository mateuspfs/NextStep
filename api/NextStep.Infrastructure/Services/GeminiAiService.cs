using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.Tasks;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using NextStep.Application.Interfaces.Services;

namespace NextStep.Infrastructure.Services;

public class GeminiAiService : IGeminiAiService
{
    private const string InteractionsEndpoint = "https://generativelanguage.googleapis.com/v1beta/interactions";
    private const string ApiRevisionHeader = "2026-05-20";
    private const string DefaultModel = "gemini-3.8-flash";

    private readonly HttpClient _httpClient;
    private readonly ILogger<GeminiAiService> _logger;
    private readonly string _apiKey;
    private readonly string _model;

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    public GeminiAiService(
        HttpClient httpClient,
        IConfiguration configuration,
        ILogger<GeminiAiService> logger)
    {
        _httpClient = httpClient;
        _httpClient.Timeout = TimeSpan.FromSeconds(45);
        _logger = logger;

        _apiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY")
                  ?? configuration["Gemini:ApiKey"]
                  ?? string.Empty;

        var configuredModel = Environment.GetEnvironmentVariable("GEMINI_MODEL")
                              ?? configuration["Gemini:Model"];

        _model = string.IsNullOrWhiteSpace(configuredModel) ? DefaultModel : configuredModel.Trim();
    }

    public bool IsConfigured => !string.IsNullOrWhiteSpace(_apiKey);

    public async Task<List<GeneratedQuizQuestionDto>?> GenerateQuizQuestionsAsync(
        string topicTitle,
        string sourceContent,
        string category,
        string modality,
        int level,
        int questionCount = 4)
    {
        if (!IsConfigured)
        {
            _logger.LogInformation("GEMINI_API_KEY não configurada. Usando gerador local de fallback.");
            return null;
        }

        var levelLabel = level == 0 ? "Iniciante" : level == 1 ? "Intermediário" : "Avançado";
        var isMixed = modality.Contains("Misto", StringComparison.OrdinalIgnoreCase);
        var isTrueFalse = !isMixed && modality.Contains("Verdadeiro", StringComparison.OrdinalIgnoreCase);
        var isOpen = !isMixed && (modality.Contains("Aberta", StringComparison.OrdinalIgnoreCase) ||
                                  modality.Contains("Dissertativa", StringComparison.OrdinalIgnoreCase));
        var isFillBlank = !isMixed && modality.Contains("Lacuna", StringComparison.OrdinalIgnoreCase);
        var isDragAndDrop = !isMixed && modality.Contains("Arrastar", StringComparison.OrdinalIgnoreCase);

        var modalityRules = isMixed
            ? "MODALIDADE MISTA (MÚLTIPLOS TIPOS NA MESMA ATIVIDADE): Varie o campo 'questionType' entre as questões geradas usando tipos DIFERENTES entre: 'mc', 'tf', 'fill', 'drag' e 'open' (por exemplo: 1 de múltipla escolha 'mc', 1 de verdadeiro ou falso 'tf', 1 de preencher lacunas 'fill', 1 de arrastar e soltar 'drag' e/ou 1 dissertativa 'open'). " +
              "Regras OBRIGATÓRIAS por 'questionType':\n" +
              "- Se questionType = 'mc': 4 alternativas plausíveis, 1 com isCorrect = true e 3 com isCorrect = false.\n" +
              "- Se questionType = 'tf': afirmação objetiva e EXATAMENTE 2 opções ('Verdadeiro' e 'Falso'), 1 com isCorrect = true.\n" +
              "- Se questionType = 'fill': 'questionText' DEVE conter '__________' (10 underscores) e 'options' deve ter 4 termos curtos (1 com isCorrect = true e 3 distratores).\n" +
              "- Se questionType = 'drag': pedir para ordenar 4 etapas e 'options' deve ter EXATAMENTE 1 item com isCorrect = true contendo as 4 etapas na ordem correta separadas por ' → ' (sem números).\n" +
              "- Se questionType = 'open': pergunta aberta/discursiva e 'options' com EXATAMENTE 1 item (isCorrect = true) contendo o gabarito de referência."
            : isTrueFalse
            ? "MODALIDADE VERDADEIRO OU FALSO: Use questionType = 'tf' em todas as questões. Cada questão deve apresentar uma afirmação objetiva e clara sobre o conteúdo. " +
              "O array 'options' DEVE conter EXATAMENTE 2 opções com 'optionText' igual a 'Verdadeiro' e 'Falso' (sem explicação extra no texto da opção), " +
              "sendo EXATAMENTE 1 marcada com isCorrect = true e a outra isCorrect = false. Varie entre afirmações verdadeiras e falsas."
            : isOpen
            ? "MODALIDADE PERGUNTAS ABERTAS (DISSERTATIVA): Use questionType = 'open' em todas as questões. Cada questão deve ser uma pergunta técnica aberta/discursiva que exija explicação do colaborador. " +
              "O array 'options' DEVE conter EXATAMENTE 1 item com isCorrect = true contendo o gabarito esperado de referência (2 a 3 frases objetivas com os conceitos-chave esperados)."
            : isFillBlank
            ? "MODALIDADE PREENCHER LACUNAS: Use questionType = 'fill' em todas as questões. Cada 'questionText' DEVE ser uma frase objetiva contendo exatamente '__________' (10 underscores) no lugar de um termo/palavra-chave omitido do texto. " +
              "O array 'options' DEVE conter EXATAMENTE 4 termos/palavras curtas (1 a 4 palavras cada), sendo EXATAMENTE 1 com isCorrect = true (a palavra/termo exato que completa a lacuna) e 3 distratores plausíveis com isCorrect = false."
            : isDragAndDrop
            ? "MODALIDADE ARRASTAR E SOLTAR (ORDENAÇÃO DE ETAPAS): Use questionType = 'drag' em todas as questões. Cada 'questionText' deve pedir para o colaborador ordenar na sequência correta 4 etapas/passos do tema ou procedimento. " +
              "O array 'options' DEVE conter EXATAMENTE 1 item com isCorrect = true cujo 'optionText' contém as 4 etapas na ORDEM CORRETA separadas exatamente por ' → ' (espaço, seta →, espaço), SEM números na frente (exemplo: 'Identificar o incidente → Isolar credenciais afetadas → Aplicar correção técnica → Documentar lições aprendidas')."
            : "MODALIDADE MÚLTIPLA ESCOLHA: Use questionType = 'mc' em todas as questões. Cada questão deve ter EXATAMENTE 4 alternativas plausíveis, sendo EXATAMENTE 1 com isCorrect = true e 3 incorretas (isCorrect = false).";

        var cleanContext = string.IsNullOrWhiteSpace(sourceContent)
            ? $"Tema corporativo: {topicTitle} (Categoria: {category})."
            : sourceContent.Length > 4000 ? sourceContent[..4000] : sourceContent;

        var systemInstruction =
            "Você é um especialista corporativo em treinamento e gestão do conhecimento da plataforma NextStep. " +
            "Gere questões didáticas, claras, em Português do Brasil (PT-BR), baseadas fielmente no conteúdo fornecido. " +
            "Retorne exclusivamente um objeto JSON válido no formato: " +
            "{\"questions\": [{\"questionText\": \"...\", \"questionType\": \"mc|tf|open|fill|drag\", \"options\": [{\"optionText\": \"...\", \"isCorrect\": true}]}]}.";

        var userPrompt =
            $"Crie exatamente {questionCount} questões de treinamento corporativo sobre o tema \"{topicTitle}\" " +
            $"(Categoria: {category}, Nível Técnico: {levelLabel}, Modalidade: {modality}).\n\n" +
            $"Regras obrigatórias da modalidade:\n{modalityRules}\n\n" +
            $"Conteúdo de referência da Base de Conhecimento:\n{cleanContext}\n\n" +
            "Responda APENAS com o JSON válido no formato {\"questions\": [{\"questionText\": string, \"questionType\": \"mc\"|\"tf\"|\"open\"|\"fill\"|\"drag\", \"options\": [{\"optionText\": string, \"isCorrect\": boolean}]}]}.";

        var payload = new
        {
            model = _model,
            system_instruction = systemInstruction,
            input = userPrompt,
            store = false,
            response_format = new
            {
                type = "text",
                mime_type = "application/json",
                schema = new
                {
                    type = "object",
                    properties = new
                    {
                        questions = new
                        {
                            type = "array",
                            items = new
                            {
                                type = "object",
                                properties = new
                                {
                                    questionText = new { type = "string" },
                                    questionType = new { type = "string" },
                                    options = new
                                    {
                                        type = "array",
                                        items = new
                                        {
                                            type = "object",
                                            properties = new
                                            {
                                                optionText = new { type = "string" },
                                                isCorrect = new { type = "boolean" }
                                            },
                                            required = new[] { "optionText", "isCorrect" }
                                        }
                                    }
                                },
                                required = new[] { "questionText", "options" }
                            }
                        }
                    },
                    required = new[] { "questions" }
                }
            }
        };

        var outputText = await CallGeminiAsync(payload, systemInstruction, userPrompt, expectJson: true);
        if (string.IsNullOrWhiteSpace(outputText))
            return null;

        try
        {
            var cleanedJson = StripMarkdownCodeFences(outputText);
            var parsed = JsonSerializer.Deserialize<QuizGenerationEnvelope>(cleanedJson, JsonOptions);
            if (parsed?.Questions == null || parsed.Questions.Count == 0)
                return null;

            var validQuestions = parsed.Questions
                .Where(q => !string.IsNullOrWhiteSpace(q.QuestionText) && q.Options != null && q.Options.Count > 0)
                .ToList();

            foreach (var q in validQuestions)
            {
                var qType = isMixed
                    ? (q.QuestionType?.Trim().ToLowerInvariant() ?? "mc")
                    : (isTrueFalse ? "tf" : isOpen ? "open" : isDragAndDrop ? "drag" : isFillBlank ? "fill" : "mc");

                if (qType is not ("mc" or "tf" or "open" or "fill" or "drag"))
                {
                    qType = "mc";
                }
                q.QuestionType = qType;

                if (qType == "tf")
                {
                    var trueOpt = q.Options.FirstOrDefault(o => o.OptionText.Trim().StartsWith("Verdadeiro", StringComparison.OrdinalIgnoreCase));
                    var falseOpt = q.Options.FirstOrDefault(o => o.OptionText.Trim().StartsWith("Falso", StringComparison.OrdinalIgnoreCase));
                    var isTrueCorrect = trueOpt != null ? trueOpt.IsCorrect : !(falseOpt?.IsCorrect ?? false);
                    q.Options = new List<GeneratedQuizOptionDto>
                    {
                        new() { OptionText = "Verdadeiro", IsCorrect = isTrueCorrect },
                        new() { OptionText = "Falso", IsCorrect = !isTrueCorrect }
                    };
                }
                else if (qType == "open")
                {
                    var refOpt = q.Options.FirstOrDefault(o => o.IsCorrect) ?? q.Options[0];
                    q.Options = new List<GeneratedQuizOptionDto>
                    {
                        new() { OptionText = refOpt.OptionText.Trim(), IsCorrect = true }
                    };
                }
                else if (qType == "drag")
                {
                    var correctSeq = q.Options.FirstOrDefault(o => o.IsCorrect && o.OptionText.Contains("→"));
                    if (correctSeq != null)
                    {
                        q.Options = new List<GeneratedQuizOptionDto>
                        {
                            new() { OptionText = correctSeq.OptionText.Trim(), IsCorrect = true }
                        };
                    }
                    else if (q.Options.Count >= 2)
                    {
                        var joined = string.Join(" → ", q.Options.Select(o => o.OptionText.Trim()).Where(s => !string.IsNullOrWhiteSpace(s)));
                        q.Options = new List<GeneratedQuizOptionDto>
                        {
                            new() { OptionText = joined, IsCorrect = true }
                        };
                    }
                }
                else if (qType == "fill")
                {
                    if (!q.QuestionText.Contains("___"))
                    {
                        q.QuestionText = q.QuestionText.TrimEnd('.') + ": __________.";
                    }
                    if (!q.Options.Any(o => o.IsCorrect))
                    {
                        q.Options[0].IsCorrect = true;
                    }
                }
                else if (!q.Options.Any(o => o.IsCorrect))
                {
                    q.Options[0].IsCorrect = true;
                }
            }

            return validQuestions.Count > 0 ? validQuestions : null;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Erro ao desserializar JSON de questões retornado pelo Gemini.");
            return null;
        }
    }

    public async Task<string?> GenerateLearningInsightAsync(
        string userName,
        string activityTitle,
        string score,
        List<InsightQuestionAnswerDto> qaList)
    {
        if (!IsConfigured)
            return null;

        var sb = new StringBuilder();
        sb.AppendLine($"Colaborador: {userName}");
        sb.AppendLine($"Atividade/Quiz: {activityTitle}");
        sb.AppendLine($"Desempenho: {score}");
        sb.AppendLine("Respostas registradas:");
        for (int i = 0; i < qaList.Count; i++)
        {
            var qa = qaList[i];
            sb.AppendLine($"{i + 1}. Pergunta: {qa.Question}");
            sb.AppendLine($"   Resposta do colaborador: {qa.UserAnswer} ({(qa.IsCorrect ? "Correta" : "Incorreta")})");
            if (!qa.IsCorrect && !string.IsNullOrWhiteSpace(qa.CorrectAnswer))
            {
                sb.AppendLine($"   Gabarito esperado: {qa.CorrectAnswer}");
            }
        }

        var insightSystemInstruction =
            "Você é um tutor corporativo e especialista em análise pedagógica da plataforma NextStep. " +
            "Escreva um diagnóstico completo, bem estruturado e aprofundado em Português do Brasil (3 parágrafos claros, sem símbolos de markdown como ** ou ###). " +
            "Organize em 3 blocos separados por linha em branco:\n" +
            "1) Pontos Fortes e Domínio Demonstrado: analise o que o colaborador acertou e demonstrou dominar.\n" +
            "2) Lacunas Técnicas Identificadas: explique detalhadamente os erros cometidos e por que esses conceitos são críticos na operação.\n" +
            "3) Recomendações e Plano de Reforço: sugira ações práticas de estudo, revisão na Base de Conhecimento e próximos passos.";
        var insightInput = sb.ToString();

        var payload = new
        {
            model = _model,
            system_instruction = insightSystemInstruction,
            input = insightInput,
            store = false
        };

        var outputText = await CallGeminiAsync(payload, insightSystemInstruction, insightInput, expectJson: false);
        return string.IsNullOrWhiteSpace(outputText) ? null : outputText.Trim();
    }

    public async Task<string?> GenerateUserProfileInsightAsync(
        string userName,
        string fullProfileContext)
    {
        if (!IsConfigured)
            return null;

        var systemInstruction =
            "Você é um especialista sênior em People Analytics, Treinamento Corporativo e Gestão do Conhecimento da plataforma NextStep. " +
            "Gere uma análise 360° completa e executiva do colaborador em Português do Brasil, baseada exclusivamente nos dados reais fornecidos. " +
            "Não use marcações markdown brutas (sem **, sem ###, sem tabelas markdown). Use blocos claros separados por linha em branco com títulos curtos seguidos de dois-pontos:\n" +
            "Resumo Executivo:\n" +
            "Desempenho nas Últimas 5 Atividades:\n" +
            "Engajamento, Frequência e Ranking:\n" +
            "Colaboração no Fórum e Contribuições:\n" +
            "Pontos de Atenção e Plano de Desenvolvimento:\n" +
            "Seja detalhado, objetivo, construtivo e cite números reais, atividades e lacunas encontradas.";

        var userPrompt = $"Colaborador avaliado: {userName}\n\n{fullProfileContext}";

        var payload = new
        {
            model = _model,
            system_instruction = systemInstruction,
            input = userPrompt,
            store = false
        };

        var outputText = await CallGeminiAsync(payload, systemInstruction, userPrompt, expectJson: false);
        return string.IsNullOrWhiteSpace(outputText) ? null : outputText.Trim();
    }

    public async Task<string?> GenerateBadgeSqlAsync(
        string badgeName,
        string ruleDescription,
        int requiredPoints)
    {
        if (!IsConfigured)
            return null;

        var systemInstruction =
            "Você é um arquiteto especialista em PostgreSQL da plataforma corporativa NextStep.\n" +
            "Sua tarefa é gerar APENAS uma consulta SQL SELECT válida para PostgreSQL (usando aspas duplas em TODAS as tabelas e colunas PascalCase) " +
            "que retorne a coluna u.\"Id\" (uuid) dos colaboradores elegíveis para ganhar o emblema.\n\n" +
            "=== ESPECIFICAÇÃO COMPLETA DO BANCO DE DADOS (PostgreSQL) ===\n" +
            "1. \"Users\" (u) — Contas de usuários da plataforma:\n" +
            "   - \"Id\" (uuid PK), \"FullName\" (varchar), \"Email\" (varchar), \"Role\" (int: 0=Usuário Comum, 1=Admin), \"NexPoints\" (int), \"CreatedAt\" (timestamp)\n" +
            "2. \"UserStats\" (s) — Estatísticas consolidadas de gamificação por usuário (1:1 com Users):\n" +
            "   - \"Id\" (uuid PK), \"UserId\" (uuid FK->Users.Id), \"TotalXp\" (int), \"ActivitiesCompleted\" (int), \"CurrentStreak\" (int), \"LongestStreak\" (int), \"LastActivityDate\" (timestamp)\n" +
            "3. \"UserBadges\" (ub) — Emblemas já conquistados pelos usuários:\n" +
            "   - \"Id\" (uuid PK), \"UserId\" (uuid FK->Users.Id), \"BadgeId\" (uuid FK->Badges.Id), \"EarnedAt\" (timestamp), \"IsDisplayed\" (boolean)\n" +
            "4. \"Badges\" (b) — Catálogo de emblemas:\n" +
            "   - \"Id\" (uuid PK), \"Name\" (varchar), \"Rarity\" (int: 0=Comum, 1=Raro, 2=Épico, 3=Lendário), \"IsActive\" (boolean)\n" +
            "5. \"Processes\" (p) — Processos operacionais submetidos/homologados:\n" +
            "   - \"Id\" (uuid PK), \"Title\" (varchar), \"CategoryId\" (uuid FK->Categories.Id), \"AuthorId\" (uuid FK->Users.Id), \"Status\" (int: 0=Pending, 1=Approved, 2=Rejected), \"CreatedAt\" (timestamp)\n" +
            "6. \"Contents\" (c) — Itens da Base de Conhecimento (Estudos de Caso, Artigos, Erros Comuns):\n" +
            "   - \"Id\" (uuid PK), \"Title\" (varchar), \"Type\" (int: 0=CaseStudy, 1=Article, 2=CommonError), \"CategoryId\" (uuid FK->Categories.Id), \"AuthorId\" (uuid FK->Users.Id), \"Status\" (int: 0=Pending, 1=Approved, 2=Rejected), \"CreatedAt\" (timestamp)\n" +
            "7. \"Categories\" (cat) — Categorias/áreas:\n" +
            "   - \"Id\" (uuid PK), \"Name\" (varchar)\n" +
            "8. \"Activities\" (a) e \"Quizzes\" (q) — Atividades de treinamento:\n" +
            "   - \"Activities\": \"Id\" (uuid PK), \"Title\" (varchar), \"Type\" (int: 0=Quiz, 1=OpenQuestion), \"XpAmount\" (int), \"Level\" (int: 0=Beginner, 1=Intermediate, 2=Advanced), \"AuthorId\" (uuid)\n" +
            "   - \"Quizzes\": \"Id\" (uuid PK), \"Title\" (varchar), \"Modality\" (varchar), \"ActivityId\" (uuid FK->Activities.Id)\n" +
            "9. \"UserActivities\" (ua) — Conclusões e notas de atividades por usuário:\n" +
            "   - \"Id\" (uuid PK), \"UserId\" (uuid FK->Users.Id), \"ActivityId\" (uuid FK->Activities.Id), \"Completed\" (boolean), \"Score\" (int: 0..100), \"CompletedAt\" (timestamp)\n" +
            "10. \"LearningLogs\" (l) — Histórico de ações/aprovações:\n" +
            "   - \"Id\" (uuid PK), \"UserId\" (uuid FK->Users.Id), \"Action\" (varchar: ex. 'QUIZ_XP_APPROVED', 'PROCESS_REVIEW_APPROVED', 'PROCESS_REVIEW_PENDING', 'QUIZ_XP_PENDING'), \"Details\" (text JSON), \"CreatedAt\" (timestamp)\n" +
            "11. \"ForumQuestions\" (fq) e \"ForumComments\" (fc) — Fórum de dúvidas:\n" +
            "   - \"ForumQuestions\": \"Id\" (uuid PK), \"Title\" (varchar), \"AuthorId\" (uuid nullable), \"Votes\" (int), \"Tag\" (varchar), \"HasBestAnswer\" (boolean), \"IsKnownError\" (boolean), \"CreatedAt\" (timestamp)\n" +
            "   - \"ForumComments\": \"Id\" (uuid PK), \"ForumQuestionId\" (uuid FK->ForumQuestions.Id), \"AuthorId\" (uuid nullable), \"Votes\" (int), \"IsSolution\" (boolean), \"CreatedAt\" (timestamp)\n" +
            "12. \"StoreRedemptions\" (sr) — Resgates de recompensas na Loja NexP:\n" +
            "   - \"Id\" (uuid PK), \"UserId\" (uuid FK->Users.Id), \"Cost\" (int), \"Status\" (int: 0=Pending, 1=Approved, 2=Rejected), \"CreatedAt\" (timestamp)\n\n" +
            "=== REGRAS OBRIGATÓRIAS DA QUERY ===\n" +
            "1. Retorne SOMENTE o SQL SELECT puro, sem ponto e vírgula, sem explicações, sem comentários e sem blocos markdown.\n" +
            "2. Use APENAS tabelas e colunas listadas acima, sempre com aspas duplas exatas em PascalCase.\n" +
            "3. Retorne exatamente uma coluna: SELECT u.\"Id\" (ou SELECT DISTINCT u.\"Id\") FROM \"Users\" u.\n" +
            "4. Filtre SEMPRE u.\"Role\" = 0 (apenas colaboradores comuns, nunca administradores).\n" +
            "5. Inclua SEMPRE AND NOT EXISTS (SELECT 1 FROM \"UserBadges\" ub WHERE ub.\"UserId\" = u.\"Id\" AND ub.\"BadgeId\" = @BadgeId).\n" +
            "6. Coloque os valores numéricos/critérios diretamente na query conforme a regra descrita (NÃO use @RequiredPoints).";

        var userPrompt =
            $"Nome do Emblema: {badgeName}\n" +
            $"Regra de conquista desejada: {ruleDescription}\n" +
            "Gere apenas a consulta SQL SELECT PostgreSQL válida seguindo rigorosamente o schema acima.";

        var payload = new
        {
            model = _model,
            system_instruction = systemInstruction,
            input = userPrompt,
            store = false
        };

        var outputText = await CallGeminiAsync(payload, systemInstruction, userPrompt, expectJson: false);
        if (string.IsNullOrWhiteSpace(outputText))
            return null;

        return StripMarkdownCodeFences(outputText).Trim().TrimEnd(';');
    }

    private async Task<string?> CallGeminiAsync(
        object interactionsPayload,
        string systemInstruction,
        string userPrompt,
        bool expectJson)
    {
        var baseJson = JsonSerializer.Serialize(interactionsPayload, JsonOptions);
        var candidateModels = new[]
        {
            _model,
            "gemini-3.5-flash-lite",
            "gemini-3.7-flash",
            "gemini-3.6-flash",
            "gemini-2.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-flash-lite-latest"
        }.Distinct(StringComparer.OrdinalIgnoreCase).ToArray();

        foreach (var modelName in candidateModels)
        {
            var payloadJson = string.Equals(modelName, _model, StringComparison.OrdinalIgnoreCase)
                ? baseJson
                : ReplaceModelInJson(baseJson, modelName);

            var interactionsResult = await CallInteractionsApiAsync(payloadJson, modelName);
            if (!string.IsNullOrWhiteSpace(interactionsResult))
                return interactionsResult;
        }

        return await CallGenerateContentFallbackAsync(systemInstruction, userPrompt, expectJson, candidateModels);
    }

    private static string ReplaceModelInJson(string json, string newModel)
    {
        try
        {
            var node = System.Text.Json.Nodes.JsonNode.Parse(json)?.AsObject();
            if (node != null)
            {
                node["model"] = newModel;
                return node.ToJsonString();
            }
        }
        catch
        {
            // ignore
        }
        return json;
    }

    private async Task<string?> CallGenerateContentFallbackAsync(
        string systemInstruction,
        string userPrompt,
        bool expectJson,
        string[] fallbackModels)
    {
        foreach (var fallbackModel in fallbackModels)
        {
            try
            {
                var endpoint = $"https://generativelanguage.googleapis.com/v1beta/models/{fallbackModel}:generateContent?key={Uri.EscapeDataString(_apiKey)}";
                var bodyObj = new
                {
                    system_instruction = new
                    {
                        parts = new[] { new { text = systemInstruction } }
                    },
                    contents = new[]
                    {
                        new
                        {
                            role = "user",
                            parts = new[] { new { text = userPrompt } }
                        }
                    },
                    generationConfig = expectJson
                        ? (object)new { responseMimeType = "application/json", temperature = 0.4 }
                        : new { temperature = 0.4 }
                };

                using var request = new HttpRequestMessage(HttpMethod.Post, endpoint);
                request.Content = new StringContent(
                    JsonSerializer.Serialize(bodyObj, JsonOptions),
                    Encoding.UTF8,
                    "application/json");

                using var response = await _httpClient.SendAsync(request);
                var body = await response.Content.ReadAsStringAsync();

                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning(
                        "Gemini fallback ({Model}) retornou status {StatusCode}: {Body}",
                        fallbackModel,
                        (int)response.StatusCode,
                        body.Length > 400 ? body[..400] : body);
                    continue;
                }

                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("candidates", out var candidates) &&
                    candidates.ValueKind == JsonValueKind.Array &&
                    candidates.GetArrayLength() > 0)
                {
                    var first = candidates[0];
                    if (first.TryGetProperty("content", out var content) &&
                        content.TryGetProperty("parts", out var parts) &&
                        parts.ValueKind == JsonValueKind.Array)
                    {
                        var sb = new StringBuilder();
                        foreach (var part in parts.EnumerateArray())
                        {
                            if (part.TryGetProperty("text", out var textEl))
                            {
                                sb.Append(textEl.GetString());
                            }
                        }
                        var result = sb.ToString().Trim();
                        if (!string.IsNullOrWhiteSpace(result))
                            return result;
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Erro ao chamar fallback Gemini generateContent ({Model}).", fallbackModel);
            }
        }

        return null;
    }

    private async Task<string?> CallInteractionsApiAsync(string payloadJson, string modelName)
    {
        for (int attempt = 1; attempt <= 2; attempt++)
        {
            try
            {
                using var request = new HttpRequestMessage(HttpMethod.Post, InteractionsEndpoint);
                request.Headers.Add("x-goog-api-key", _apiKey);
                request.Headers.Add("Api-Revision", ApiRevisionHeader);
                request.Content = new StringContent(
                    payloadJson,
                    Encoding.UTF8,
                    "application/json");

                using var response = await _httpClient.SendAsync(request);
                var body = await response.Content.ReadAsStringAsync();

                if (response.IsSuccessStatusCode)
                {
                    return ExtractOutputText(body);
                }

                var statusCode = (int)response.StatusCode;
                _logger.LogWarning(
                    "Gemini Interactions API ({Model}, tentativa {Attempt}) retornou status {StatusCode}: {Body}",
                    modelName,
                    attempt,
                    statusCode,
                    body.Length > 500 ? body[..500] : body);

                // Retry curto apenas em indisponibilidade temporária (503/429)
                if ((statusCode == 503 || statusCode == 429) && attempt == 1)
                {
                    await Task.Delay(1200);
                    continue;
                }

                return null;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Erro ao chamar Gemini Interactions API ({Model}, tentativa {Attempt}).", modelName, attempt);
                return null;
            }
        }

        return null;
    }

    private static string? ExtractOutputText(string jsonBody)
    {
        using var doc = JsonDocument.Parse(jsonBody);
        var root = doc.RootElement;

        // Campo direto output_text quando retornado na raiz
        if (root.TryGetProperty("output_text", out var directOutput) && directOutput.ValueKind == JsonValueKind.String)
        {
            var directStr = directOutput.GetString();
            if (!string.IsNullOrWhiteSpace(directStr))
                return directStr;
        }

        // v1beta Interactions API: steps[] -> trailing model_output -> content[] with type == "text"
        if (root.TryGetProperty("steps", out var steps) && steps.ValueKind == JsonValueKind.Array)
        {
            var texts = new List<string>();
            foreach (var step in steps.EnumerateArray())
            {
                var stepType = step.TryGetProperty("type", out var tProp) ? tProp.GetString() : null;
                if (!string.Equals(stepType, "model_output", StringComparison.OrdinalIgnoreCase))
                    continue;

                if (step.TryGetProperty("content", out var content) && content.ValueKind == JsonValueKind.Array)
                {
                    foreach (var part in content.EnumerateArray())
                    {
                        var partType = part.TryGetProperty("type", out var pt) ? pt.GetString() : null;
                        if (string.Equals(partType, "text", StringComparison.OrdinalIgnoreCase) &&
                            part.TryGetProperty("text", out var textVal))
                        {
                            var str = textVal.GetString();
                            if (!string.IsNullOrWhiteSpace(str))
                                texts.Add(str);
                        }
                    }
                }
            }

            if (texts.Count > 0)
                return string.Join("\n", texts);
        }

        // Fallback caso a resposta venha no formato outputs[]
        if (root.TryGetProperty("outputs", out var outputs) && outputs.ValueKind == JsonValueKind.Array)
        {
            var texts = new List<string>();
            foreach (var item in outputs.EnumerateArray())
            {
                if (item.TryGetProperty("text", out var textVal))
                {
                    var str = textVal.GetString();
                    if (!string.IsNullOrWhiteSpace(str))
                        texts.Add(str);
                }
            }

            if (texts.Count > 0)
                return string.Join("\n", texts);
        }

        return null;
    }

    private static string StripMarkdownCodeFences(string text)
    {
        var trimmed = text.Trim();
        if (trimmed.StartsWith("```"))
        {
            var firstNewLine = trimmed.IndexOf('\n');
            if (firstNewLine > 0)
            {
                trimmed = trimmed[(firstNewLine + 1)..];
            }
            if (trimmed.EndsWith("```"))
            {
                trimmed = trimmed[..^3];
            }
        }
        return trimmed.Trim();
    }

    private sealed class QuizGenerationEnvelope
    {
        public List<GeneratedQuizQuestionDto> Questions { get; set; } = new();
    }
}
