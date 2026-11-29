using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using NextStep.Domain.Entities;

namespace NextStep.Application.DTOs.Auth;

public class CreateUserRequest
{
    [Required]
    [StringLength(100, MinimumLength = 3)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    [StringLength(100, MinimumLength = 8)]
    public string Password { get; set; } = string.Empty;

    public string? PhotoUrl { get; set; }

    [Required]
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public UserRole Role { get; set; }
}

public class UpdateUserRequest
{
    [Required]
    [StringLength(100, MinimumLength = 3)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    public string? Password { get; set; }

    public string? PhotoUrl { get; set; }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public UserRole? Role { get; set; }
}
