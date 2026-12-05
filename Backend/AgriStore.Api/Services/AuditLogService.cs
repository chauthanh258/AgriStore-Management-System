using AgriStore.Api.Data;
using AgriStore.Api.DTOs.AuditLogs;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Services;

public sealed class AuditLogService(ApplicationDbContext dbContext) : IAuditLogService
{
    public async Task<AuditLogListResponse> GetPagedAsync(
        AuditLogQuery query,
        CancellationToken cancellationToken)
    {
        var logs = dbContext.AuditLogs.AsNoTracking();
        if (query.UserId.HasValue)
        {
            logs = logs.Where(item => item.UserId == query.UserId.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Action))
        {
            var action = query.Action.Trim();
            logs = logs.Where(item => item.Action == action);
        }

        if (!string.IsNullOrWhiteSpace(query.TableName))
        {
            var tableName = query.TableName.Trim();
            logs = logs.Where(item => item.TableName == tableName);
        }

        if (query.RecordId.HasValue)
        {
            logs = logs.Where(item => item.RecordId == query.RecordId.Value);
        }

        if (query.FromDate.HasValue)
        {
            var fromDate = AsUtc(query.FromDate.Value);
            logs = logs.Where(item => item.CreatedAt >= fromDate);
        }

        if (query.ToDate.HasValue)
        {
            var toDate = AsUtc(query.ToDate.Value);
            logs = logs.Where(item => item.CreatedAt <= toDate);
        }

        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);
        var totalCount = await logs.CountAsync(cancellationToken);
        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        var offset = ((long)page - 1) * pageSize;
        var items = offset > int.MaxValue
            ? []
            : await (
                from log in logs
                join user in dbContext.Users on log.UserId equals (Guid?)user.Id into users
                from user in users.DefaultIfEmpty()
                orderby log.CreatedAt descending, log.Id
                select new AuditLogResponse(
                    log.Id,
                    log.UserId,
                    user == null ? null : user.FullName,
                    log.Action,
                    log.TableName,
                    log.RecordId,
                    log.OldValue,
                    log.NewValue,
                    log.IpAddress,
                    new DateTimeOffset(DateTime.SpecifyKind(log.CreatedAt, DateTimeKind.Utc))))
                .Skip((int)offset)
                .Take(pageSize)
                .ToArrayAsync(cancellationToken);

        return new AuditLogListResponse(items, page, pageSize, totalCount, totalPages);
    }

    private static DateTime AsUtc(DateTime value) =>
        DateTime.SpecifyKind(value, value.Kind == DateTimeKind.Unspecified ? DateTimeKind.Utc : value.Kind)
            .ToUniversalTime();
}
