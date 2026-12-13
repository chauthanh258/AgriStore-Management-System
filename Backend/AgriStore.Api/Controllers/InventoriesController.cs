using AgriStore.Api.DTOs.Inventories;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Authorize(Policy = AuthorizationPolicies.ManageOperations)]
[Route("api/inventories")]
public sealed class InventoriesController(
    IInventoryService inventoryService,
    IWarehouseScopeService warehouseScopeService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(InventoryListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<InventoryListResponse>> GetInventories(
        [FromQuery] InventoryListQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await inventoryService.GetInventoriesAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken);
        return Ok(result);
    }

    [HttpGet("low-stock")]
    [ProducesResponseType(typeof(InventoryListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<InventoryListResponse>> GetLowStock(
        [FromQuery] LowStockQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await inventoryService.GetLowStockAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken);
        return Ok(result);
    }
}