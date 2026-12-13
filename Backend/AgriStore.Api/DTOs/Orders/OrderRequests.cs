using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Orders;

public sealed record OrderItemRequest(
    Guid ProductId,

    [param: Range(0.001, 1000000, ErrorMessage = "Số lượng phải lớn hơn 0.")]
    decimal Quantity
);

public sealed record CreatePosOrderRequest(
    Guid? CustomerId,
    Guid? WarehouseId,

    [param: StringLength(1000)]
    string? Note,

    [param: Required(ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    [param: MinLength(1, ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    IReadOnlyCollection<OrderItemRequest> Items
);

public sealed record CreateOnlineOrderRequest(
    Guid ShippingAddressId,
    Guid ShippingMethodId,
    Guid? WarehouseId,

    [param: StringLength(1000)]
    string? Note,

    [param: Required(ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    [param: MinLength(1, ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    IReadOnlyCollection<OrderItemRequest> Items,

    [param: StringLength(50)]
    string? CouponCode = null,

    [param: Required(ErrorMessage = "Phương thức thanh toán là bắt buộc.")]
    [param: RegularExpression("(?i)^CashOnDelivery$", ErrorMessage = "Hiện chỉ hỗ trợ thanh toán khi nhận hàng (COD).")]
    string PaymentMethod = "CashOnDelivery",

    Guid CheckoutRequestId = default
);

public sealed record CheckoutQuoteRequest(
    Guid ShippingAddressId,
    Guid ShippingMethodId,

    [param: Required(ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    [param: MinLength(1, ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    IReadOnlyCollection<OrderItemRequest> Items,

    [param: StringLength(50)]
    string? CouponCode,

    bool AutoApplyBest = false
);

public sealed record PosCouponPreviewRequest(
    Guid? WarehouseId,

    [param: Required(ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    [param: MinLength(1, ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    IReadOnlyCollection<OrderItemRequest> Items,

    [param: StringLength(50)]
    string? CouponCode = null,

    bool AutoApplyBest = false
);

public sealed record AccountOrderListQuery(
    int Page = 1,
    int PageSize = 10,
    string? Search = null,
    string? Status = null,
    Guid? OrderId = null
);

public sealed record UpdateOrderRequest(
    Guid? CustomerId,
    Guid? ShippingAddressId,
    Guid? ShippingMethodId,
    Guid? WarehouseId,

    [param: StringLength(1000)]
    string? Note,

    [param: Required(ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    [param: MinLength(1, ErrorMessage = "Đơn hàng phải có ít nhất một sản phẩm.")]
    IReadOnlyCollection<OrderItemRequest> Items
);

public sealed record OrderListQuery(
    int Page = 1,
    int PageSize = 20,
    string? Search = null,
    string? Status = null,
    Guid? CustomerId = null,
    DateTime? FromDate = null,
    DateTime? ToDate = null,
    Guid? WarehouseId = null
);

public sealed record UpdateOrderStatusRequest(
    [param: Required(ErrorMessage = "Trạng thái đơn hàng là bắt buộc.")]
    string Status
);

public sealed record ApplyCouponRequest(
    [param: Required(ErrorMessage = "Mã giảm giá là bắt buộc.")]
    [param: StringLength(50, MinimumLength = 1)]
    string Code
);