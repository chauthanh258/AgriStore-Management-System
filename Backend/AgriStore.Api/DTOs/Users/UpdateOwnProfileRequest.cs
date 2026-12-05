using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Users;

public sealed record UpdateOwnProfileRequest
{
    [Required, MaxLength(200)]
    public required string FullName { get; init; }

    [Required, EmailAddress, MaxLength(256)]
    public required string Email { get; init; }

    [Phone, MaxLength(50)]
    public string? PhoneNumber { get; init; }

    [MaxLength(500)]
    public string? Avatar { get; init; }
}