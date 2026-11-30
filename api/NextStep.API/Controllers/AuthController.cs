using System;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using NextStep.Application.DTOs.Auth;
using NextStep.Application.Interfaces.Services;
using NextStep.Infrastructure.Data;
using NextStep.Infrastructure.Data.Seeders;

namespace NextStep.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly NextStepDbContext _context;
    private readonly ILogger<AuthController> _logger;

    public AuthController(IAuthService authService, NextStepDbContext context, ILogger<AuthController> logger)
    {
        _authService = authService;
        _context = context;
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
}

public class ForgotPasswordRequest
{
    public string Email { get; set; } = string.Empty;
}
