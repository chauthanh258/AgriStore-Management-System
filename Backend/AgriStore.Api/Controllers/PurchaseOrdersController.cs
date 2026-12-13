using System.Security.Claims;
using AgriStore.Api.DTOs.PurchaseOrders;
using AgriStore.Api.Security;
using Microsoft.AspNetCore.Authorization;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Route("api/purchase-orders")]
[Authorize(Policy = AuthorizationPolicies.ManageOperations)]
public sealed class PurchaseOrdersController(
    IPurchaseOrderService purchaseOrderService,
    IWarehouseScopeService warehouseScopeService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(PurchaseOrderListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<PurchaseOrderListResponse>> GetAll(
        [FromQuery] PurchaseOrderListQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        return Ok(await purchaseOrderService.GetPagedAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken));
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PurchaseOrderResponse>> GetById(Guid id, CancellationToken cancellationToken)
    {
        var order = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (order is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            order.WarehouseId,
            cancellationToken);
        return scope.IsAllowed ? Ok(order) : Forbid();
    }

    [HttpPost]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PurchaseOrderResponse>> Create(
        PurchaseOrderRequest request,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            request.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed || !scope.WarehouseId.HasValue) return Forbid();

        var result = await purchaseOrderService.CreateAsync(
            request with { WarehouseId = scope.WarehouseId.Value },
            cancellationToken);
        return result.Succeeded
            ? CreatedAtAction(nameof(GetById), new { id = result.Value!.Id }, result.Value)
            : Problem(result);
    }

    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseOrderResponse>> Update(
        Guid id,
        PurchaseOrderRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (existing is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            existing.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var requestedScope = await warehouseScopeService.ResolveAsync(
            User,
            request.WarehouseId,
            cancellationToken);
        if (!requestedScope.IsAllowed || !requestedScope.WarehouseId.HasValue) return Forbid();

        var result = await purchaseOrderService.UpdateAsync(
            id,
            request with { WarehouseId = requestedScope.WarehouseId.Value },
            cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    [HttpPost("{id:guid}/details")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseOrderResponse>> AddDetail(
        Guid id,
        PurchaseOrderLineRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (existing is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            existing.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await purchaseOrderService.AddDetailAsync(id, request, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    [HttpDelete("{id:guid}/details/{detailId:guid}")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseOrderResponse>> RemoveDetail(
        Guid id,
        Guid detailId,
        CancellationToken cancellationToken)
    {
        var existing = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (existing is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            existing.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await purchaseOrderService.RemoveDetailAsync(id, detailId, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    [HttpPost("{id:guid}/order")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseOrderResponse>> MarkOrdered(
        Guid id,
        CancellationToken cancellationToken)
    {
        var existing = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (existing is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            existing.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await purchaseOrderService.MarkOrderedAsync(id, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    [HttpPost("{id:guid}/receive")]
    [ProducesResponseType(typeof(PurchaseOrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<PurchaseOrderResponse>> Receive(
        Guid id,
        ReceivePurchaseOrderRequest request,
        CancellationToken cancellationToken)
    {
        var existing = await purchaseOrderService.GetByIdAsync(id, cancellationToken);
        if (existing is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            existing.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await purchaseOrderService.ReceiveAsync(
            id,
            request,
            GetCurrentUserId(),
            cancellationToken);

        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    private Guid? GetCurrentUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        return Guid.TryParse(userIdValue, out var userId) ? userId : null;
    }

    private ObjectResult Problem(PurchaseOrderServiceResult<PurchaseOrderResponse> result)
    {
        var details = new ProblemDetails
        {
            Status = result.StatusCode,
            Title = "Không thể hoàn tất yêu cầu quản lý đơn nhập hàng.",
            Detail = string.Join(" ", result.Errors),
            Instance = HttpContext.Request.Path
        };

        return StatusCode(result.StatusCode, details);
    }
}