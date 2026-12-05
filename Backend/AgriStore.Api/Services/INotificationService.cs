using AgriStore.Api.DTOs.Notifications;

namespace AgriStore.Api.Services;

public interface INotificationService
{
    Task<NotificationListResponse> GetForUserAsync(
        Guid userId,
        NotificationListQuery query,
        CancellationToken cancellationToken);

    Task<NotificationListResponse> GetForAdminAsync(
        NotificationListQuery query,
        CancellationToken cancellationToken);

    Task<NotificationResponse?> CreateAsync(
        CreateNotificationRequest request,
        CancellationToken cancellationToken);

    Task<(NotificationResponse Notification, Guid? PreviousUserId)?> UpdateAsync(
        Guid notificationId,
        UpdateNotificationRequest request,
        CancellationToken cancellationToken);

    Task<IReadOnlyCollection<NotificationResponse>> CreateForOperationsAsync(
        string title,
        string content,
        string type,
        CancellationToken cancellationToken,
        string? actionUrl = null);

    Task<NotificationResponse?> CreateForUserAsync(
        Guid userId,
        string title,
        string content,
        string type,
        CancellationToken cancellationToken,
        string? actionUrl = null);

    Task<Guid?> SetReadAsync(
        Guid notificationId,
        Guid userId,
        bool isAdmin,
        bool isRead,
        CancellationToken cancellationToken);

    Task<int> MarkAllReadAsync(Guid userId, CancellationToken cancellationToken);

    Task<Guid?> DeleteAsync(
        Guid notificationId,
        Guid userId,
        bool isAdmin,
        CancellationToken cancellationToken);
}
