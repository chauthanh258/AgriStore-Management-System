using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Reports;

/// <summary>Khoảng thời gian và cách nhóm dữ liệu doanh thu.</summary>
public sealed record RevenueReportQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    [param: RegularExpression("(?i)^(day|month)$", ErrorMessage = "GroupBy chỉ nhận day hoặc month.")]
    string GroupBy = "day",
    Guid? WarehouseId = null);

/// <summary>Một kỳ trong báo cáo doanh thu.</summary>
public sealed record RevenuePeriodResponse(
    DateOnly Period,
    decimal Revenue,
    int PaidOrderCount);

/// <summary>Tổng hợp doanh thu trong khoảng thời gian được chọn.</summary>
public sealed record RevenueReportResponse(
    string GroupBy,
    DateOnly FromDate,
    DateOnly ToDate,
    decimal TotalRevenue,
    int PaidOrderCount,
    IReadOnlyCollection<RevenuePeriodResponse> Periods);

/// <summary>Filters the gross-profit report by the payment date range.</summary>
public sealed record GrossProfitReportQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    Guid? WarehouseId = null);

/// <summary>Gross profit calculated only for paid orders with complete cost snapshots.</summary>
public sealed record GrossProfitReportResponse(
    DateOnly FromDate,
    DateOnly ToDate,
    decimal NetSales,
    decimal CostOfGoodsSold,
    decimal GrossProfit,
    int IncludedPaidOrderCount,
    int ExcludedPaidOrderCount);

/// <summary>Bộ lọc danh sách sản phẩm bán chạy.</summary>
public sealed record TopSellingProductsQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    [param: Range(1, 100)] int Limit = 10,
    Guid? WarehouseId = null);

/// <summary>Số lượng và doanh thu của một sản phẩm đã bán.</summary>
public sealed record TopSellingProductResponse(
    Guid ProductId,
    string ProductCode,
    string ProductName,
    decimal QuantitySold,
    decimal Revenue);

/// <summary>Bộ lọc báo cáo tồn kho.</summary>
public sealed record InventoryReportQuery(
    Guid? WarehouseId = null,
    bool LowStockOnly = false);

/// <summary>Một dòng tồn kho trong báo cáo.</summary>
public sealed record InventoryReportItemResponse(
    Guid ProductId,
    string ProductCode,
    string ProductName,
    Guid WarehouseId,
    string WarehouseName,
    decimal Quantity,
    decimal ReservedQuantity,
    decimal AvailableQuantity,
    decimal MinStockAlert,
    bool IsLowStock);

/// <summary>Filters order and payment summaries by order/payment date.</summary>
public sealed record SalesBreakdownQuery(
    DateOnly? FromDate = null,
    DateOnly? ToDate = null,
    Guid? WarehouseId = null);

/// <summary>Summarizes orders grouped by their current status.</summary>
public sealed record OrderStatusSummaryResponse(
    string Status,
    int OrderCount,
    decimal TotalAmount);

/// <summary>Summarizes paid payments grouped by payment method.</summary>
public sealed record PaymentMethodSummaryResponse(
    string PaymentMethod,
    int PaymentCount,
    decimal TotalAmount);

/// <summary>Order status and paid payment-method summaries for a date range.</summary>
public sealed record SalesBreakdownResponse(
    DateOnly FromDate,
    DateOnly ToDate,
    IReadOnlyCollection<OrderStatusSummaryResponse> OrdersByStatus,
    IReadOnlyCollection<PaymentMethodSummaryResponse> PaidPaymentsByMethod);