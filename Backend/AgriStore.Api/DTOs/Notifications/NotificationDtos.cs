using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Notifications;

public sealed record NotificationListQuery(
    int Page = 1,
    int PageSize = 20,
    bool? IsRead = null,
    Guid? UserId = null,
    string? Type = null);

public sealed record CreateNotificationRequest
{
    [Required]
    public Guid UserId { get; init; }

    [Required]
    [StringLength(200, MinimumLength = 1)]
    public string Title { get; init; } = string.Empty;

    [Required]
    [StringLength(10000, MinimumLength = 1)]
    public string Content { get; init; } = string.Empty;

    [Required]
    [StringLength(50, MinimumLength = 1)]
    public string Type { get; init; } = string.Empty;
}

public sealed record UpdateNotificationRequest
{
    [Required]
    public Guid UserId { get; init; }

    [Required]
    [StringLength(200, MinimumLength = 1)]
    public string Title { get; init; } = string.Empty;

    [Required]
    [StringLength(10000, MinimumLength = 1)]
    public string Content { get; init; } = string.Empty;

    [Required]
    [StringLength(50, MinimumLength = 1)]
    public string Type { get; init; } = string.Empty;

    public bool IsRead { get; init; }
}

public sealed record NotificationReadRequest
{
    public required bool IsRead { get; init; }
}

public sealed record NotificationResponse(
    Guid Id,
    Guid UserId,
    string Title,
    string Content,
    string Type,
    bool IsRead,
    DateTimeOffset CreatedAt,
    string? ActionUrl);

public sealed record NotificationListResponse(
    IReadOnlyCollection<NotificationResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);
