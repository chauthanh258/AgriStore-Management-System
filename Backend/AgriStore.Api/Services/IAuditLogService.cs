using AgriStore.Api.DTOs.AuditLogs;

namespace AgriStore.Api.Services;

public interface IAuditLogService
{
    Task<AuditLogListResponse> GetPagedAsync(
        AuditLogQuery query,
        CancellationToken cancellationToken);
}
