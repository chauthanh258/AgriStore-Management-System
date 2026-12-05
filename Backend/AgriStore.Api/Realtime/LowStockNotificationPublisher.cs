using AgriStore.Api.DTOs.Notifications;
using AgriStore.Api.Services;

namespace AgriStore.Api.Realtime;

public sealed class LowStockNotificationPublisher(
    INotificationService notificationService,
    RealtimeEventQueue eventQueue)
{
    public async Task EnqueueAsync(
        IReadOnlyCollection<LowStockRealtimeEvent> alerts,
        CancellationToken cancellationToken)
    {
        foreach (var alert in alerts)
        {
            var title = $"Tồn kho thấp: {alert.ProductName}";
            var content =
                $"{alert.ProductCode} tại kho {alert.WarehouseName} còn {alert.AvailableQuantity}, " +
                $"ngưỡng cảnh báo là {alert.MinStockAlert}.";
            var notifications = await notificationService.CreateForOperationsAsync(
                title,
                content,
                "low_stock",
                cancellationToken,
                actionUrl:
                    $"/admin/inventory?search={Uri.EscapeDataString(alert.ProductCode)}&warehouseId={alert.WarehouseId:D}&lowStockOnly=true");

            foreach (var notification in notifications)
            {
                eventQueue.AddToUser(notification.UserId, "NotificationReceived", notification);
            }

            eventQueue.AddToOperations("LowStock", alert);
        }
    }
}
