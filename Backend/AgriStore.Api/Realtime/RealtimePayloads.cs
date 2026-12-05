namespace AgriStore.Api.Realtime;

public sealed record NewOrderRealtimeEvent(
    Guid OrderId,
    string Code,
    string Status,
    DateTimeOffset CreatedAt);

public sealed record OrderStatusRealtimeEvent(
    Guid OrderId,
    string Code,
    string Status,
    DateTimeOffset UpdatedAt);

public sealed record LowStockRealtimeEvent(
    Guid ProductId,
    string ProductCode,
    string ProductName,
    Guid WarehouseId,
    string WarehouseName,
    decimal AvailableQuantity,
    decimal MinStockAlert);
