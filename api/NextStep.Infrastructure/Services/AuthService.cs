using System;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using NextStep.Application.DTOs.Auth;
using NextStep.Application.Interfaces.Repositories;
using NextStep.Application.Interfaces.Services;
using NextStep.Domain.Entities;

namespace NextStep.Infrastructure.Services;

public class AuthService : IAuthService
{
    private readonly IUserRepository _userRepository;
    private readonly IUserStatsRepository _userStatsRepository;
    private readonly IRankService _rankService;
    private readonly IJwtService _jwtService;
    private readonly IPasswordService _passwordService;
    private readonly ILogger<AuthService> _logger;

    public AuthService(
        IUserRepository userRepository,
        IUserStatsRepository userStatsRepository,
        IRankService rankService,
        IJwtService jwtService,
        IPasswordService passwordService,
        ILogger<AuthService> logger)
    {
        _userRepository = userRepository;
        _userStatsRepository = userStatsRepository;
        _rankService = rankService;
        _jwtService = jwtService;
        _passwordService = passwordService;
        _logger = logger;
    }

    public async Task<AuthResponse> RegisterAsync(RegisterRequest request)
    {
        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (await _userRepository.EmailExistsAsync(normalizedEmail))
        {
            throw new InvalidOperationException("E-mail já cadastrado.");
        }

        if (string.IsNullOrWhiteSpace(request.Password) ||
            request.Password.Length < 8 ||
            !request.Password.Any(char.IsUpper) ||
            !request.Password.Any(char.IsDigit) ||
            !request.Password.Any(ch => !char.IsLetterOrDigit(ch)))
        {
            throw new InvalidOperationException("A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.");
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = request.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = _passwordService.HashPassword(request.Password),
            PhotoUrl = string.IsNullOrWhiteSpace(request.PhotoUrl) ? null : request.PhotoUrl.Trim(),
            Role = UserRole.Common,
            NexPoints = 0,
            MustChangePassword = false,
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        await _userRepository.AddAsync(user);

        try
        {
            await _userStatsRepository.GetOrCreateByUserAsync(user.Id);
            await _rankService.UpdateUserRankAsync(user.Id);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Aviso ao inicializar stats/rank do novo usuário {Email}", user.Email);
        }

        var token = _jwtService.GenerateToken(user);
        var refreshToken = _jwtService.GenerateRefreshToken();

        return new AuthResponse
        {
            Token = token,
            RefreshToken = refreshToken,
            ExpiresAt = DateTime.UtcNow.AddHours(1),
            User = new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhotoUrl = user.PhotoUrl,
                Role = user.Role,
                NexPoints = user.NexPoints,
                MustChangePassword = user.MustChangePassword,
                PasswordResetRequested = user.PasswordResetRequested,
                PasswordResetRequestedAt = user.PasswordResetRequestedAt,
                CreatedAt = user.CreatedAt
            }
        };
    }

    public async Task<AuthResponse> LoginAsync(LoginRequest request)
    {
        var user = await _userRepository.GetByEmailAsync(request.Email);
        if (user == null || !_passwordService.VerifyPassword(request.Password, user.PasswordHash))
        {
            throw new UnauthorizedAccessException("E-mail ou senha inválidos.");
        }

        var token = _jwtService.GenerateToken(user);
        var refreshToken = _jwtService.GenerateRefreshToken();

        var legacyMustChange = user.PhotoUrl == "MUST_CHANGE_PWD";
        var mustChange = user.MustChangePassword || legacyMustChange;

        return new AuthResponse
        {
            Token = token,
            RefreshToken = refreshToken,
            ExpiresAt = DateTime.UtcNow.AddHours(1),
            User = new UserDto
            {
                Id = user.Id,
                FullName = user.FullName,
                Email = user.Email,
                PhotoUrl = legacyMustChange ? null : user.PhotoUrl,
                Role = user.Role,
                NexPoints = user.NexPoints,
                MustChangePassword = mustChange,
                PasswordResetRequested = user.PasswordResetRequested,
                PasswordResetRequestedAt = user.PasswordResetRequestedAt,
                CreatedAt = user.CreatedAt
            }
        };
    }

    public async Task<bool> RequestPasswordResetAsync(string email)
    {
        if (string.IsNullOrWhiteSpace(email))
        {
            throw new InvalidOperationException("Informe um e-mail válido.");
        }

        var user = await _userRepository.GetByEmailAsync(email);
        if (user == null)
        {
            // Retorna true para não vazar se o e-mail existe ou não na base
            return true;
        }

        user.PasswordResetRequested = true;
        user.PasswordResetRequestedAt = DateTime.UtcNow;
        user.UpdatedAt = DateTime.UtcNow;
        await _userRepository.UpdateAsync(user);

        _logger.LogInformation("Solicitação de redefinição de senha registrada para {Email}", user.Email);
        return true;
    }
}
