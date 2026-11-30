using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Extensions.Logging;
using NextStep.Application.DTOs.Auth;
using NextStep.Application.Interfaces.Repositories;
using NextStep.Application.Interfaces.Services;
using NextStep.Domain.Entities;

namespace NextStep.Infrastructure.Services;

public class UserService : IUserService
{
    private readonly IUserRepository _userRepository;
    private readonly IUserStatsRepository _userStatsRepository;
    private readonly IRankService _rankService;
    private readonly IPasswordService _passwordService;
    private readonly ILogger<UserService> _logger;

    public UserService(
        IUserRepository userRepository,
        IUserStatsRepository userStatsRepository,
        IRankService rankService,
        IPasswordService passwordService,
        ILogger<UserService> logger)
    {
        _userRepository = userRepository;
        _userStatsRepository = userStatsRepository;
        _rankService = rankService;
        _passwordService = passwordService;
        _logger = logger;
    }

    public async Task<UserDto> CreateUserAsync(CreateUserRequest request)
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
            Role = (Domain.Entities.UserRole)request.Role,
            NexPoints = 0,
            MustChangePassword = true,
            PasswordResetRequested = false,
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
            _logger.LogWarning(ex, "Aviso ao inicializar stats/rank do usuário criado {Email}", user.Email);
        }

        return MapUserDto(user);
    }

    public async Task<UserDto?> UpdateUserAsync(Guid id, UpdateUserRequest request, bool isAdminReset = false)
    {
        var user = await _userRepository.GetByIdAsync(id);
        if (user == null) return null;

        var normalizedEmail = request.Email.Trim().ToLowerInvariant();
        if (!string.Equals(user.Email, normalizedEmail, StringComparison.OrdinalIgnoreCase))
        {
            if (await _userRepository.EmailExistsAsync(normalizedEmail))
            {
                throw new InvalidOperationException("E-mail já está em uso por outro usuário.");
            }
            user.Email = normalizedEmail;
        }

        user.FullName = request.FullName.Trim();
        if (request.PhotoUrl != null)
        {
            user.PhotoUrl = string.IsNullOrWhiteSpace(request.PhotoUrl) ? null : request.PhotoUrl.Trim();
        }
        else if (user.PhotoUrl == "MUST_CHANGE_PWD")
        {
            user.PhotoUrl = null;
        }

        if (request.Role.HasValue)
        {
            user.Role = request.Role.Value;
        }

        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            if (request.Password.Length < 8 ||
                !request.Password.Any(char.IsUpper) ||
                !request.Password.Any(char.IsDigit) ||
                !request.Password.Any(ch => !char.IsLetterOrDigit(ch)))
            {
                throw new InvalidOperationException("A senha deve ter no mínimo 8 caracteres, uma letra maiúscula, um número e um caractere especial.");
            }

            if (_passwordService.VerifyPassword(request.Password, user.PasswordHash))
            {
                throw new InvalidOperationException("A nova senha não pode ser igual à senha temporária ou atual.");
            }
            user.PasswordHash = _passwordService.HashPassword(request.Password);
            if (isAdminReset)
            {
                // Admin resetting another user's password -> force user to change on next login without wiping PhotoUrl
                user.MustChangePassword = true;
                user.PasswordResetRequested = false;
                user.PasswordResetRequestedAt = null;
            }
            else
            {
                // User changing their own password -> clear pending flags
                user.MustChangePassword = false;
                user.PasswordResetRequested = false;
                user.PasswordResetRequestedAt = null;
            }
        }
        user.UpdatedAt = DateTime.UtcNow;

        await _userRepository.UpdateAsync(user);

        return MapUserDto(user);
    }

    public async Task<IEnumerable<UserDto>> GetAllUsersAsync()
    {
        var users = await _userRepository.GetAllAsync();
        return users.Select(MapUserDto);
    }

    public async Task<UserDto?> GetUserByIdAsync(Guid id)
    {
        var user = await _userRepository.GetByIdAsync(id);
        if (user == null) return null;

        return MapUserDto(user);
    }

    private static UserDto MapUserDto(User u)
    {
        var legacyMustChange = u.PhotoUrl == "MUST_CHANGE_PWD";
        var mustChange = u.MustChangePassword || legacyMustChange;
        return new UserDto
        {
            Id = u.Id,
            FullName = u.FullName,
            Email = u.Email,
            PhotoUrl = legacyMustChange ? null : u.PhotoUrl,
            Role = (Domain.Entities.UserRole)u.Role,
            NexPoints = u.NexPoints,
            MustChangePassword = mustChange,
            PasswordResetRequested = u.PasswordResetRequested,
            PasswordResetRequestedAt = u.PasswordResetRequestedAt,
            CreatedAt = u.CreatedAt
        };
    }

    public async Task<bool> DeleteUserAsync(Guid id)
    {
        var user = await _userRepository.GetByIdAsync(id);
        if (user == null) return false;

        await _userRepository.DeleteAsync(user);
        return true;
    }
}
