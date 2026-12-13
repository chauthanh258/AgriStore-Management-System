namespace AgriStore.Api.DTOs.Orders;

public sealed record OrderDetailResponse(
    Guid Id,
    Guid ProductId,
    string ProductCode,
    string ProductName,
    decimal Quantity,
    decimal UnitPrice,
    decimal Discount,
    decimal TotalPrice
);

public sealed record OrderResponse(
    Guid Id,
    string Code,
    Guid? WarehouseId,
    Guid? CustomerId,
    Guid? UserId,
    DateTime OrderDate,
    string Status,
    Guid? ShippingAddressId,
    Guid? ShippingMethodId,
    decimal SubTotal,
    decimal DiscountAmount,
    decimal ShippingFee,
    decimal TotalAmount,
    string? Note,
    Guid? CouponId,
    IReadOnlyCollection<OrderDetailResponse> Details,
    string? PaymentMethod = null,
    string? PaymentStatus = null
);

public sealed record CheckoutQuoteItemResponse(
    Guid ProductId,
    string ProductCode,
    string ProductName,
    decimal Quantity,
    decimal UnitPrice,
    decimal TotalPrice
);

public sealed record CouponOptionResponse(
    string Code,
    string? Description,
    string DiscountType,
    decimal DiscountValue,
    decimal? MinOrderAmount,
    decimal? MaxDiscount,
    decimal DiscountAmount
);

public sealed record CheckoutQuoteResponse(
    IReadOnlyCollection<CheckoutQuoteItemResponse> Items,
    decimal SubTotal,
    Guid? CouponId,
    string? CouponCode,
    decimal DiscountAmount,
    decimal ShippingFee,
    decimal TotalAmount,
    IReadOnlyCollection<CouponOptionResponse> AvailableCoupons
);

public sealed record CouponPreviewResponse(
    decimal SubTotal,
    string? CouponCode,
    decimal DiscountAmount,
    decimal TotalAmount,
    IReadOnlyCollection<CouponOptionResponse> AvailableCoupons
);

public sealed record CustomerOrderShippingAddressResponse(
    string ReceiverName,
    string Phone,
    string Province,
    string District,
    string Ward,
    string DetailAddress
);

public sealed record CustomerOrderPaymentResponse(
    string PaymentMethod,
    decimal Amount,
    string Status,
    DateTimeOffset? PaidAt
);

public sealed record CustomerOrderDeliveryResponse(
    string? TrackingCode,
    string? ShipperName,
    string? ShipperPhone,
    string Status,
    DateTimeOffset? ShippedAt,
    DateTimeOffset? DeliveredAt
);

public sealed record CustomerOrderDetailResponse(
    OrderResponse Order,
    CustomerOrderShippingAddressResponse? ShippingAddress,
    string? ShippingMethodName,
    CustomerOrderPaymentResponse? Payment,
    CustomerOrderDeliveryResponse? Delivery
);

public sealed record OrderListResponse(
    IReadOnlyCollection<OrderResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages
);