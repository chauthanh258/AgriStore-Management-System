using System.Security.Claims;
using System.Text.Json;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.Security;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Metadata;

namespace AgriStore.Api.Data;

public sealed class AuditLogInterceptor(IHttpContextAccessor httpContextAccessor) : SaveChangesInterceptor
{
    private static readonly string[] SensitivePropertyFragments =
    [
        "password",
        "token",
        "secret",
        "securitystamp",
        "concurrencystamp",
        "email",
        "phone",
        "address",
        "dateofbirth"
    ];

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        AddAuditEntries(eventData.Context as ApplicationDbContext);
        return result;
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        AddAuditEntries(eventData.Context as ApplicationDbContext);
        return ValueTask.FromResult(result);
    }

    private void AddAuditEntries(ApplicationDbContext? dbContext)
    {
        var httpContext = httpContextAccessor.HttpContext;
        var principal = httpContext?.User;
        if (dbContext is null ||
            principal is null ||
            !IsAdminPortal(principal))
        {
            return;
        }

        var userId = GetUserId(principal);
        var auditLogs = dbContext.ChangeTracker
            .Entries()
            .Where(entry =>
                entry.Entity is not AuditLog &&
                entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted)
            .Select(entry => CreateAuditLog(entry, userId, httpContext?.Connection.RemoteIpAddress?.ToString()))
            .OfType<AuditLog>()
            .ToArray();

        if (auditLogs.Length > 0)
        {
            dbContext.AuditLogs.AddRange(auditLogs);
        }
    }

    private static AuditLog? CreateAuditLog(
        Microsoft.EntityFrameworkCore.ChangeTracking.EntityEntry entry,
        Guid? userId,
        string? ipAddress)
    {
        var state = entry.State;
        var oldValues = new Dictionary<string, object?>(StringComparer.Ordinal);
        var newValues = new Dictionary<string, object?>(StringComparer.Ordinal);

        foreach (var property in entry.Properties)
        {
            if (IsSensitive(property.Metadata.Name))
            {
                continue;
            }

            var original = property.OriginalValue;
            var current = property.CurrentValue;
            if (state == EntityState.Modified &&
                (!property.IsModified || Equals(original, current)))
            {
                continue;
            }

            if (state is EntityState.Modified or EntityState.Deleted)
            {
                oldValues[property.Metadata.Name] = original;
            }

            if (state is EntityState.Added or EntityState.Modified)
            {
                newValues[property.Metadata.Name] = current;
            }
        }

        if (state == EntityState.Modified && oldValues.Count == 0 && newValues.Count == 0)
        {
            return null;
        }

        var key = entry.Metadata.FindPrimaryKey();
        var keyValue = key?.Properties.Count == 1
            ? entry.Property(key.Properties[0].Name).CurrentValue
            : null;
        var tableName = entry.Metadata.GetTableName() ?? entry.Metadata.ClrType.Name;

        return new AuditLog
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Action = state switch
            {
                EntityState.Added => "Create",
                EntityState.Modified => "Update",
                EntityState.Deleted => "Delete",
                _ => throw new InvalidOperationException("Unsupported audit state.")
            },
            TableName = tableName,
            RecordId = keyValue is Guid id ? id : null,
            OldValue = oldValues.Count == 0 ? null : JsonSerializer.Serialize(oldValues),
            NewValue = newValues.Count == 0 ? null : JsonSerializer.Serialize(newValues),
            IpAddress = ipAddress
        };
    }

    private static bool IsAdminPortal(ClaimsPrincipal principal) =>
        principal.IsInRole(SystemRoles.Admin) ||
        principal.IsInRole(SystemRoles.Manager) ||
        principal.IsInRole(SystemRoles.Staff);

    private static Guid? GetUserId(ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub");
        return Guid.TryParse(value, out var userId) ? userId : null;
    }

    private static bool IsSensitive(string propertyName) =>
        SensitivePropertyFragments.Any(fragment =>
            propertyName.Contains(fragment, StringComparison.OrdinalIgnoreCase));
}
