using AgriStore.Api.DTOs.Reports;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Authorize(Policy = AuthorizationPolicies.ViewReports)]
[Route("api/reports")]
public sealed class ReportsController(
    IReportService reportService,
    IWarehouseScopeService warehouseScopeService) : ControllerBase
{
    /// <summary>Báo cáo doanh thu theo ngày hoặc tháng từ các payment đã thanh toán.</summary>
    [HttpGet("revenue")]
    [ProducesResponseType(typeof(RevenueReportResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<RevenueReportResponse>> GetRevenue(
        [FromQuery] RevenueReportQuery query,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                query.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            return Ok(await reportService.GetRevenueAsync(
                query with { WarehouseId = scope.WarehouseId },
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Tham số báo cáo doanh thu không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
    }

    /// <summary>
    /// Calculates gross profit from paid orders that have cost snapshots for every item.
    /// </summary>
    [HttpGet("gross-profit")]
    [ProducesResponseType(typeof(GrossProfitReportResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<GrossProfitReportResponse>> GetGrossProfit(
        [FromQuery] GrossProfitReportQuery query,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                query.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            return Ok(await reportService.GetGrossProfitAsync(
                query with { WarehouseId = scope.WarehouseId },
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Tham số báo cáo lợi nhuận không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
    }

    /// <summary>Trả về sản phẩm bán chạy theo số lượng trong khoảng ngày đã chọn.</summary>
    [HttpGet("top-selling-products")]
    [ProducesResponseType(typeof(IReadOnlyCollection<TopSellingProductResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<IReadOnlyCollection<TopSellingProductResponse>>> GetTopSellingProducts(
        [FromQuery] TopSellingProductsQuery query,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                query.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            return Ok(await reportService.GetTopSellingProductsAsync(
                query with { WarehouseId = scope.WarehouseId },
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Tham số báo cáo sản phẩm bán chạy không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
    }

    /// <summary>Báo cáo tồn thực tế, hàng giữ đơn và tồn khả dụng theo kho.</summary>
    [HttpGet("inventory")]
    [ProducesResponseType(typeof(IReadOnlyCollection<InventoryReportItemResponse>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyCollection<InventoryReportItemResponse>>> GetInventory(
        [FromQuery] InventoryReportQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        return Ok(await reportService.GetInventoryAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken));
    }

    /// <summary>Summarizes order statuses and paid payment methods in a date range.</summary>
    [HttpGet("sales-breakdown")]
    [ProducesResponseType(typeof(SalesBreakdownResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<SalesBreakdownResponse>> GetSalesBreakdown(
        [FromQuery] SalesBreakdownQuery query,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                query.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            return Ok(await reportService.GetSalesBreakdownAsync(
                query with { WarehouseId = scope.WarehouseId },
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Tham số báo cáo đơn hàng không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
    }
}