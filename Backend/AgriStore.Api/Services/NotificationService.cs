using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Notifications;
using AgriStore.Api.Security;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Services;

public sealed class NotificationService(ApplicationDbContext dbContext) : INotificationService
{
    public Task<NotificationListResponse> GetForUserAsync(
        Guid userId,
        NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        var notifications = dbContext.Notifications
            .AsNoTracking()
            .Where(item => item.UserId == userId);

        return BuildListAsync(notifications, query, cancellationToken);
    }

    public Task<NotificationListResponse> GetForAdminAsync(
        NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        var notifications = dbContext.Notifications.AsNoTracking();
        if (query.UserId.HasValue)
        {
            notifications = notifications.Where(item => item.UserId == query.UserId.Value);
        }

        return BuildListAsync(notifications, query, cancellationToken);
    }

    public async Task<NotificationResponse?> CreateAsync(
        CreateNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var userExists = await dbContext.Users
            .AnyAsync(user => user.Id == request.UserId, cancellationToken);
        if (!userExists)
        {
            return null;
        }

        var notification = new Notification
        {
            Id = Guid.NewGuid(),
            UserId = request.UserId,
            Title = request.Title.Trim(),
            Content = request.Content.Trim(),
            Type = request.Type.Trim(),
            CreatedAt = DateTime.UtcNow
        };

        dbContext.Notifications.Add(notification);
        await dbContext.SaveChangesAsync(cancellationToken);
        return Map(notification);
    }

    public async Task<(NotificationResponse Notification, Guid? PreviousUserId)?> UpdateAsync(
        Guid notificationId,
        UpdateNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var notification = await dbContext.Notifications
            .SingleOrDefaultAsync(item => item.Id == notificationId, cancellationToken);
        if (notification is null)
        {
            return null;
        }

        var userExists = await dbContext.Users
            .AnyAsync(user => user.Id == request.UserId, cancellationToken);
        if (!userExists)
        {
            return null;
        }

        var previousUserId = notification.UserId;
        notification.UserId = request.UserId;
        notification.Title = request.Title.Trim();
        notification.Content = request.Content.Trim();
        notification.Type = request.Type.Trim();
        notification.IsRead = request.IsRead;
        await dbContext.SaveChangesAsync(cancellationToken);
        return (Map(notification), previousUserId);
    }

    public async Task<IReadOnlyCollection<NotificationResponse>> CreateForOperationsAsync(
        string title,
        string content,
        string type,
        CancellationToken cancellationToken,
        string? actionUrl = null)
    {
        var roleIds = await dbContext.Roles
            .Where(role =>
                role.Name == SystemRoles.Admin ||
                role.Name == SystemRoles.Manager ||
                role.Name == SystemRoles.Staff)
            .Select(role => role.Id)
            .ToArrayAsync(cancellationToken);
        if (roleIds.Length == 0)
        {
            return [];
        }

        var userIds = await (
                from userRole in dbContext.UserRoles
                join user in dbContext.Users on userRole.UserId equals user.Id
                where roleIds.Contains(userRole.RoleId) && user.IsActive
                select user.Id)
            .Distinct()
            .ToArrayAsync(cancellationToken);

        return await CreateForUsersAsync(userIds, title, content, type, actionUrl, cancellationToken);
    }

    public async Task<NotificationResponse?> CreateForUserAsync(
        Guid userId,
        string title,
        string content,
        string type,
        CancellationToken cancellationToken,
        string? actionUrl = null)
    {
        var userExists = await dbContext.Users
            .AnyAsync(user => user.Id == userId && user.IsActive, cancellationToken);
        if (!userExists)
        {
            return null;
        }

        var notifications = await CreateForUsersAsync(
            [userId],
            title,
            content,
            type,
            actionUrl,
            cancellationToken);
        return notifications.Single();
    }

    public async Task<Guid?> SetReadAsync(
        Guid notificationId,
        Guid userId,
        bool isAdmin,
        bool isRead,
        CancellationToken cancellationToken)
    {
        var notification = await dbContext.Notifications
            .SingleOrDefaultAsync(
                item => item.Id == notificationId && (isAdmin || item.UserId == userId),
                cancellationToken);
        if (notification is null)
        {
            return null;
        }

        if (notification.IsRead != isRead)
        {
            notification.IsRead = isRead;
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        return notification.UserId;
    }

    public async Task<int> MarkAllReadAsync(Guid userId, CancellationToken cancellationToken)
    {
        var unread = await dbContext.Notifications
            .Where(item => item.UserId == userId && !item.IsRead)
            .ToListAsync(cancellationToken);
        foreach (var notification in unread)
        {
            notification.IsRead = true;
        }

        if (unread.Count > 0)
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        return unread.Count;
    }

    public async Task<Guid?> DeleteAsync(
        Guid notificationId,
        Guid userId,
        bool isAdmin,
        CancellationToken cancellationToken)
    {
        var notification = await dbContext.Notifications
            .SingleOrDefaultAsync(
                item => item.Id == notificationId && (isAdmin || item.UserId == userId),
                cancellationToken);
        if (notification is null)
        {
            return null;
        }

        dbContext.Notifications.Remove(notification);
        await dbContext.SaveChangesAsync(cancellationToken);
        return notification.UserId;
    }

    private static async Task<NotificationListResponse> BuildListAsync(
        IQueryable<Notification> notifications,
        NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        if (query.IsRead.HasValue)
        {
            notifications = notifications.Where(item => item.IsRead == query.IsRead.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Type))
        {
            var type = query.Type.Trim();
            notifications = notifications.Where(item => item.Type == type);
        }

        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, 100);
        var totalCount = await notifications.CountAsync(cancellationToken);
        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        var offset = ((long)page - 1) * pageSize;
        var items = offset > int.MaxValue
            ? []
            : await notifications
                .OrderByDescending(item => item.CreatedAt)
                .ThenBy(item => item.Id)
                .Skip((int)offset)
                .Take(pageSize)
                .Select(item => new NotificationResponse(
                    item.Id,
                    item.UserId,
                    item.Title,
                    item.Content,
                    item.Type,
                    item.IsRead,
                    new DateTimeOffset(DateTime.SpecifyKind(item.CreatedAt, DateTimeKind.Utc)),
                    item.ActionUrl))
                .ToArrayAsync(cancellationToken);

        return new NotificationListResponse(items, page, pageSize, totalCount, totalPages);
    }

    private static NotificationResponse Map(Notification notification) => new(
        notification.Id,
        notification.UserId,
        notification.Title,
        notification.Content,
        notification.Type,
        notification.IsRead,
        new DateTimeOffset(DateTime.SpecifyKind(notification.CreatedAt, DateTimeKind.Utc)),
        notification.ActionUrl);

    private async Task<IReadOnlyCollection<NotificationResponse>> CreateForUsersAsync(
        IReadOnlyCollection<Guid> userIds,
        string title,
        string content,
        string type,
        string? actionUrl,
        CancellationToken cancellationToken)
    {
        if (userIds.Count == 0)
        {
            return [];
        }

        var createdAt = DateTime.UtcNow;
        var notifications = userIds.Select(userId => new Notification
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Title = title,
            Content = content,
            Type = type,
            ActionUrl = actionUrl,
            CreatedAt = createdAt
        }).ToArray();

        dbContext.Notifications.AddRange(notifications);
        await dbContext.SaveChangesAsync(cancellationToken);
        return notifications.Select(Map).ToArray();
    }
}
