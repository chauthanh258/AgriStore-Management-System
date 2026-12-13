using System.Security.Claims;
using AgriStore.Api.DTOs.Orders;
using AgriStore.Api.Security;
using Microsoft.AspNetCore.Authorization;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Npgsql;

namespace AgriStore.Api.Controllers;

[ApiController]
[Route("api/orders")]
public sealed class OrdersController(
    IOrderService orderService,
    IWarehouseScopeService warehouseScopeService) : ControllerBase
{
    [HttpGet]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<OrderListResponse>> GetAll(
        [FromQuery] OrderListQuery query,
        CancellationToken cancellationToken)
    {
        var scope = await warehouseScopeService.ResolveAsync(
            User,
            query.WarehouseId,
            cancellationToken);
        if (!scope.IsAllowed) return Forbid();

        var result = await orderService.GetPagedAsync(
            query with { WarehouseId = scope.WarehouseId },
            cancellationToken);
        return Ok(result);
    }

    [HttpGet("{id:guid}")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<OrderResponse>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var order = await orderService.GetByIdAsync(id, cancellationToken);
        if (order is null) return NotFound();

        var scope = await warehouseScopeService.ResolveAsync(
            User,
            order.WarehouseId,
            cancellationToken);
        return scope.IsAllowed ? Ok(order) : Forbid();
    }

    [HttpPost("pos")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderResponse>> CreatePos(
        [FromBody] CreatePosOrderRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                request.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            var order = await orderService.CreatePosAsync(
                request with { WarehouseId = scope.WarehouseId },
                GetCurrentUserId(),
                cancellationToken);

            return CreatedAtAction(
                nameof(GetById),
                new { id = order.Id },
                order);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể tạo đơn POS.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể tạo đơn POS.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    [HttpPost("online")]
    [Authorize(Roles = SystemRoles.Customer)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderResponse>> CreateOnline(
        [FromBody] CreateOnlineOrderRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var order = await orderService.CreateOnlineAsync(
                request,
                GetCurrentUserId(),
                cancellationToken);

            return CreatedAtAction(
                nameof(GetById),
                new { id = order.Id },
                order);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể tạo đơn online.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể tạo đơn online.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderResponse>> Update(
        Guid id,
        [FromBody] UpdateOrderRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var existing = await orderService.GetByIdAsync(id, cancellationToken);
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
            if (!requestedScope.IsAllowed) return Forbid();

            var order = await orderService.UpdateAsync(
                id,
                request with { WarehouseId = requestedScope.WarehouseId },
                cancellationToken);

            return order is null ? NotFound() : Ok(order);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể cập nhật đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể cập nhật đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    [HttpPatch("{id:guid}/status")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderResponse>> UpdateStatus(
        Guid id,
        [FromBody] UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var existing = await orderService.GetByIdAsync(id, cancellationToken);
            if (existing is null) return NotFound();

            var scope = await warehouseScopeService.ResolveAsync(
                User,
                existing.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            var order = await orderService.UpdateStatusAsync(
                id,
                request,
                cancellationToken);

            return order is null ? NotFound() : Ok(order);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể cập nhật trạng thái đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể cập nhật trạng thái đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    [HttpPost("{id:guid}/coupon")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(OrderResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<OrderResponse>> ApplyCoupon(
        Guid id,
        [FromBody] ApplyCouponRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var existing = await orderService.GetByIdAsync(id, cancellationToken);
            if (existing is null) return NotFound();

            var scope = await warehouseScopeService.ResolveAsync(
                User,
                existing.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            var order = await orderService.ApplyCouponAsync(id, request, cancellationToken);
            return order is null ? NotFound() : Ok(order);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể áp dụng mã giảm giá.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể áp dụng mã giảm giá.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    [HttpPost("pos/coupon-preview")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(CouponPreviewResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CouponPreviewResponse>> GetPosCouponPreview(
        [FromBody] PosCouponPreviewRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var scope = await warehouseScopeService.ResolveAsync(
                User,
                request.WarehouseId,
                cancellationToken);
            if (!scope.IsAllowed) return Forbid();

            return Ok(await orderService.GetPosCouponPreviewAsync(
                request with { WarehouseId = scope.WarehouseId },
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể xem mã giảm giá POS.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể xem mã giảm giá POS.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
        catch (Exception exception) when (IsSerializationConflict(exception))
        {
            return InventoryConflict();
        }
    }

    private ObjectResult InventoryConflict() =>
        Conflict(new ProblemDetails
        {
            Title = "Dữ liệu đơn hàng hoặc tồn kho vừa thay đổi.",
            Detail = "Vui lòng tải lại dữ liệu và thử lại thao tác.",
            Status = StatusCodes.Status409Conflict
        });

    private static bool IsSerializationConflict(Exception exception)
    {
        for (Exception? current = exception;
             current is not null;
             current = current.InnerException)
        {
            if (current is PostgresException
                {
                    SqlState: PostgresErrorCodes.SerializationFailure
                })
            {
                return true;
            }
        }

        return false;
    }

    private Guid? GetCurrentUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        return Guid.TryParse(userIdValue, out var userId)
            ? userId
            : null;
    }
}