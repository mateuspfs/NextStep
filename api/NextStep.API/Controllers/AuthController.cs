using System;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using NextStep.Application.DTOs.Auth;
using NextStep.Application.Interfaces.Services;
using NextStep.Domain.Entities;
using NextStep.Infrastructure.Data;
using NextStep.Infrastructure.Data.Seeders;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly IPasswordService _passwordService;
    private readonly NextStepDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly ILogger<AuthController> _logger;

    public AuthController(
        IAuthService authService,
        IPasswordService passwordService,
        NextStepDbContext context,
        IConfiguration configuration,
        ILogger<AuthController> logger)
    {
        _authService = authService;
        _passwordService = passwordService;
        _context = context;
        _configuration = configuration;
        _logger = logger;
    }

    [HttpPost("register")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Register([FromBody] RegisterRequest request)
    {
        try
        {
            var response = await _authService.RegisterAsync(request);
            return Ok(response);
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Erro ao registrar usuário {Email}", request?.Email);
            return StatusCode(500, new { message = $"Erro interno ao registrar usuário: {ex.Message}" });
        }
    }

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        try
        {
            var response = await _authService.LoginAsync(request);
            return Ok(response);
        }
        catch (UnauthorizedAccessException ex)
        {
            return Unauthorized(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Erro ao autenticar usuário {Email}", request?.Email);
            return StatusCode(500, new { message = $"Erro interno ao autenticar: {ex.Message}" });
        }
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
    {
        try
        {
            if (request == null || string.IsNullOrWhiteSpace(request.Email))
            {
                return BadRequest(new { message = "Informe um e-mail corporativo válido." });
            }

            await _authService.RequestPasswordResetAsync(request.Email);
            return Ok(new
            {
                message = "Solicitação registrada com sucesso! O administrador foi notificado e gerará sua nova senha temporária."
            });
        }
        catch (InvalidOperationException ex)
        {
            return BadRequest(new { message = ex.Message });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Erro ao registrar solicitação de redefinição de senha para {Email}", request?.Email);
            return StatusCode(500, new { message = "Erro interno ao solicitar redefinição de senha." });
        }
    }

    [HttpPost("admin-recovery")]
    [AllowAnonymous]
    public async Task<IActionResult> AdminRecovery([FromBody] AdminRecoveryRequest request)
    {
        if (request == null ||
            string.IsNullOrWhiteSpace(request.Email) ||
            string.IsNullOrWhiteSpace(request.RecoveryKey) ||
            string.IsNullOrWhiteSpace(request.NewPassword))
        {
            return BadRequest(new { message = "Preencha o e-mail do Administrador, a chave mestra de recuperação e a nova senha." });
        }

        var configuredKey = Environment.GetEnvironmentVariable("ADMIN_RECOVERY_KEY")
                            ?? _configuration["Security:AdminRecoveryKey"];

        if (string.IsNullOrWhiteSpace(configuredKey))
        {
            return StatusCode(503, new { message = "Chave mestra de recuperação (ADMIN_RECOVERY_KEY) não configurada no servidor." });
        }

        var providedBytes = Encoding.UTF8.GetBytes(request.RecoveryKey.Trim());
        var expectedBytes = Encoding.UTF8.GetBytes(configuredKey.Trim());
        if (providedBytes.Length != expectedBytes.Length || !CryptographicOperations.FixedTimeEquals(providedBytes, expectedBytes))
        {
            return Unauthorized(new { message = "Chave mestra de recuperação inválida." });
        }

        var pwd = request.NewPassword.Trim();
        if (pwd.Length < 8 || !Regex.IsMatch(pwd, "[A-Z]") || !Regex.IsMatch(pwd, "[0-9]") || !Regex.IsMatch(pwd, "[^A-Za-z0-9]"))
        {
            return BadRequest(new
            {
                message = "A nova senha deve ter no mínimo 8 caracteres, 1 letra maiúscula, 1 número e 1 caractere especial."
            });
        }

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        var adminUser = await _context.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);
        if (adminUser == null || adminUser.Role != UserRole.Admin)
        {
            return BadRequest(new { message = "Conta administrativa não encontrada para o e-mail informado." });
        }

        adminUser.PasswordHash = _passwordService.HashPassword(pwd);
        adminUser.MustChangePassword = false;
        adminUser.PasswordResetRequested = false;
        adminUser.PasswordResetRequestedAt = null;
        adminUser.UpdatedAt = DateTime.UtcNow;
        await _context.SaveChangesAsync();

        _logger.LogWarning("Recuperação emergencial de senha executada para o Admin {Email}", adminUser.Email);

        return Ok(new
        {
            message = "Senha do Administrador redefinida com sucesso! Você já pode fazer login com a nova senha."
        });
    }
}

public class ForgotPasswordRequest
{
    public string Email { get; set; } = string.Empty;
}

public class AdminRecoveryRequest
{
    public string Email { get; set; } = string.Empty;
    public string RecoveryKey { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}
