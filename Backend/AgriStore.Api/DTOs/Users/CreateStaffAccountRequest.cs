using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Users;

public sealed record CreateStaffAccountRequest
{
    [Required, MaxLength(200)]
    public required string FullName { get; init; }

    [Required, EmailAddress, MaxLength(256)]
    public required string Email { get; init; }

    [Phone, MaxLength(50)]
    public string? PhoneNumber { get; init; }

    [Required]
    public required Guid WarehouseId { get; init; }

    [Required, RegularExpression("^(Manager|Staff)$")]
    public required string Role { get; init; }
}

public sealed record StaffAccountCreatedResponse(
    UserResponse User,
    string TemporaryPassword);
