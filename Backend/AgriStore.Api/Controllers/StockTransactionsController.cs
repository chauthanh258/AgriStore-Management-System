using System.Security.Claims;
using AgriStore.Api.DTOs.Inventories;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using AgriStore.Api.Security;

namespace AgriStore.Api.Controllers;

/// <summary>API tạo và tra cứu giao dịch kho.</summary>
[ApiController]
[Authorize(Policy = AuthorizationPolicies.ManageOperations)]
[Route("api/stock-transactions")]
public sealed class StockTransactionsController(
    IStockTransactionService stockTransactionService,
    IWarehouseScopeService warehouseScopeService) : ControllerBase
{
    /// <summary>Lấy lịch sử phiếu giao dịch kho.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(StockTransactionListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<StockTransactionListResponse>> GetAll(
        [FromQuery] StockTransactionQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        return Ok(await stockTransactionService.GetPagedAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken));
    }

    /// <summary>Lấy chi tiết một phiếu giao dịch kho.</summary>
    [HttpGet("{batchId:guid}")]
    [ProducesResponseType(typeof(StockTransactionResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<StockTransactionResponse>> GetById(
        Guid batchId,
        CancellationToken cancellationToken)
    {
        var result = await stockTransactionService.GetByIdAsync(batchId, cancellationToken);
        if (result is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            result.WarehouseId,
            cancellationToken);
        return scope.IsAllowed ? Ok(result) : Forbid();
    }

    /// <summary>Tạo phiếu giao dịch nhập, xuất, kiểm kê hoặc điều chỉnh.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(StockTransactionResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<StockTransactionResponse>> Create(
        CreateStockTransactionRequest request,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            request.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed || !scope.WarehouseId.HasValue) return Forbid();

        var result = await stockTransactionService.CreateAsync(
            request with { WarehouseId = scope.WarehouseId.Value },
            GetCurrentUserId(),
            cancellationToken);

        return result.Succeeded
            ? CreatedAtAction(nameof(GetById), new { batchId = result.Value!.BatchId }, result.Value)
            : Problem(result);
    }

    /// <summary>Chuyển hàng nguyên tử giữa hai kho, tạo giao dịch xuất và nhập đối ứng.</summary>
    [HttpPost("transfer")]
    [ProducesResponseType(typeof(StockTransferResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<StockTransferResponse>> Transfer(
        CreateStockTransferRequest request,
        CancellationToken cancellationToken)
    {
        var sourceScope = await warehouseScopeService.ResolveAsync(
            User,
            request.SourceWarehouseId,
            cancellationToken);
        var destinationScope = await warehouseScopeService.ResolveAsync(
            User,
            request.DestinationWarehouseId,
            cancellationToken);
        if (!sourceScope.IsAllowed ||
            !destinationScope.IsAllowed ||
            !sourceScope.WarehouseId.HasValue ||
            !destinationScope.WarehouseId.HasValue)
        {
            return Forbid();
        }

        var result = await stockTransactionService.TransferAsync(
            request with
            {
                SourceWarehouseId = sourceScope.WarehouseId.Value,
                DestinationWarehouseId = destinationScope.WarehouseId.Value
            },
            GetCurrentUserId(),
            cancellationToken);

        if (!result.Succeeded)
        {
            return Problem(result);
        }

        return result.StatusCode == StatusCodes.Status201Created
            ? CreatedAtAction(
                nameof(GetById),
                new { batchId = result.Value!.OutboundTransaction.BatchId },
                result.Value)
            : Ok(result.Value);
    }

    private Guid? GetCurrentUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        return Guid.TryParse(userIdValue, out var userId) ? userId : null;
    }

    private ObjectResult Problem<T>(StockTransactionServiceResult<T> result)
    {
        var details = new ProblemDetails
        {
            Status = result.StatusCode,
            Title = "Không thể hoàn tất giao dịch kho.",
            Detail = string.Join(" ", result.Errors),
            Instance = HttpContext.Request.Path
        };

        return StatusCode(result.StatusCode, details);
    }
}