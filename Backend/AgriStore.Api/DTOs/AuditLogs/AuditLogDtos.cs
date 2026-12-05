namespace AgriStore.Api.DTOs.AuditLogs;

public sealed record AuditLogQuery(
    int Page = 1,
    int PageSize = 20,
    Guid? UserId = null,
    string? Action = null,
    string? TableName = null,
    Guid? RecordId = null,
    DateTime? FromDate = null,
    DateTime? ToDate = null);

public sealed record AuditLogResponse(
    Guid Id,
    Guid? UserId,
    string? UserName,
    string Action,
    string TableName,
    Guid? RecordId,
    string? OldValue,
    string? NewValue,
    string? IpAddress,
    DateTimeOffset CreatedAt);

public sealed record AuditLogListResponse(
    IReadOnlyCollection<AuditLogResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);
