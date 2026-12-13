using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.PurchaseOrders;

/// <summary>
/// Query tìm kiếm và phân trang danh sách đơn nhập hàng.
/// </summary>
/// <param name="Page">Trang hiện tại (mặc định 1).</param>
/// <param name="PageSize">Số bản ghi mỗi trang (mặc định 20, tối đa 100).</param>
/// <param name="Status">Lọc theo trạng thái: Draft, Ordered, Received, Cancelled.</param>
/// <param name="Search">Tìm theo mã PO (prefix, không phân biệt hoa thường).</param>
/// <param name="SupplierId">Lọc theo nhà cung cấp.</param>
/// <param name="FromDate">Lọc đơn từ ngày (theo OrderDate, UTC).</param>
/// <param name="ToDate">Lọc đơn đến ngày (theo OrderDate, UTC).</param>
/// <param name="WarehouseId">Lọc đơn theo kho phụ trách.</param>
public sealed record PurchaseOrderListQuery(
    int Page = 1,
    int PageSize = 20,
    string? Status = null,
    string? Search = null,
    Guid? SupplierId = null,
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    Guid? WarehouseId = null);

public sealed record PurchaseOrderListItemResponse(
    Guid Id,
    string Code,
    string SupplierName,
    string WarehouseName,
    DateTime OrderDate,
    DateTime? ExpectedDate,
    string Status,
    decimal TotalAmount);

public sealed record PurchaseOrderListResponse(
    IReadOnlyCollection<PurchaseOrderListItemResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);

public sealed record PurchaseOrderRequest
{
    [Required]
    public Guid SupplierId { get; init; }

    [Required]
    public Guid WarehouseId { get; init; }

    [Required]
    public DateTimeOffset OrderDate { get; init; }

    public DateTimeOffset? ExpectedDate { get; init; }

    [MaxLength(2000)]
    public string? Notes { get; init; }

    [Required, MinLength(1)]
    public required IReadOnlyCollection<PurchaseOrderLineRequest> Details { get; init; }
}

public sealed record PurchaseOrderLineRequest
{
    [Required]
    public Guid ProductId { get; init; }

    [Range(typeof(decimal), "0.001", "999999999999999.999", ParseLimitsInInvariantCulture = true)]
    public decimal Quantity { get; init; }

    [Range(typeof(decimal), "0", "9999999999999999.99", ParseLimitsInInvariantCulture = true)]
    public decimal UnitPrice { get; init; }
}

public sealed record PurchaseOrderResponse(
    Guid Id,
    string Code,
    Guid SupplierId,
    string SupplierName,
    Guid WarehouseId,
    string WarehouseName,
    DateTime OrderDate,
    DateTime? ExpectedDate,
    string Status,
    decimal TotalAmount,
    string? Notes,
    IReadOnlyCollection<PurchaseOrderDetailResponse> Details);

public sealed record PurchaseOrderDetailResponse(
    Guid Id,
    Guid ProductId,
    string ProductCode,
    string ProductName,
    decimal Quantity,
    decimal UnitPrice,
    decimal TotalPrice,
    decimal ReceivedQuantity);

public sealed record ReceivePurchaseOrderRequest
{
    [Required, MinLength(1)]
    public required IReadOnlyCollection<ReceivePurchaseOrderLineRequest> Details { get; init; }
}

public sealed record ReceivePurchaseOrderLineRequest
{
    [Required]
    public Guid ProductId { get; init; }

    [Range(typeof(decimal), "0.001", "999999999999999.999", ParseLimitsInInvariantCulture = true)]
    public decimal ReceivedQuantity { get; init; }
}
