using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using NextStep.Application.Interfaces.Services;
using NextStep.Infrastructure.Data;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class HealthController : ControllerBase
{
    private readonly NextStepDbContext _db;
    private readonly IGeminiAiService _geminiAiService;
    private readonly IConfiguration _configuration;

    public HealthController(
        NextStepDbContext db,
        IGeminiAiService geminiAiService,
        IConfiguration configuration)
    {
        _db = db;
        _geminiAiService = geminiAiService;
        _configuration = configuration;
    }

    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var aiModel = Environment.GetEnvironmentVariable("GEMINI_MODEL")
                      ?? _configuration["Gemini:Model"];
        if (string.IsNullOrWhiteSpace(aiModel))
        {
            aiModel = "gemini-3.8-flash";
        }
        var aiConfigured = _geminiAiService.IsConfigured;
        var aiStatus = aiConfigured ? "Online" : "Modo Fallback";

        try
        {
            var canConnect = await _db.Database.CanConnectAsync();
            var usersCount = canConnect ? await _db.Users.CountAsync() : 0;
            return Ok(new
            {
                status = "healthy",
                databaseConnected = canConnect,
                usersCount,
                aiConfigured,
                aiStatus,
                aiProvider = "Google Gemini",
                aiModel = aiModel.Trim(),
                timestamp = DateTime.UtcNow
            });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new
            {
                status = "unhealthy",
                databaseConnected = false,
                aiConfigured,
                aiStatus,
                aiProvider = "Google Gemini",
                aiModel = aiModel.Trim(),
                error = ex.Message,
                timestamp = DateTime.UtcNow
            });
        }
    }
}
