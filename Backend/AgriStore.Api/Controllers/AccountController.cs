using System.Security.Claims;
using AgriStore.Api.DTOs.Customers;
using AgriStore.Api.DTOs.Orders;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Route("api/account")]
[Authorize(Roles = SystemRoles.Customer)]
public sealed class AccountController(
    ICustomerService customerService,
    IOrderService orderService) : ControllerBase
{
    [HttpGet("profile")]
    [ProducesResponseType(typeof(CustomerResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerResponse>> GetProfile(
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var profile = await customerService.GetByUserIdAsync(userId.Value, cancellationToken);
        return profile is null
            ? NotFound("Tài khoản chưa có hồ sơ khách hàng.")
            : Ok(profile);
    }

    [HttpPut("profile")]
    [ProducesResponseType(typeof(CustomerResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CustomerResponse>> UpdateProfile(
        [FromBody] UpdateAccountProfileRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        try
        {
            var profile = await customerService.UpdateAccountProfileAsync(
                userId.Value,
                request,
                cancellationToken);
            return profile is null
                ? NotFound("Tài khoản chưa có hồ sơ khách hàng.")
                : Ok(profile);
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể cập nhật hồ sơ.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
    }

    [HttpGet("orders")]
    [ProducesResponseType(typeof(OrderListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<OrderListResponse>> GetOrders(
        [FromQuery] AccountOrderListQuery query,
        CancellationToken cancellationToken = default)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        return Ok(await orderService.GetCustomerOrdersAsync(
            userId.Value,
            query,
            cancellationToken));
    }

    [HttpGet("orders/{orderId:guid}")]
    [ProducesResponseType(typeof(CustomerOrderDetailResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CustomerOrderDetailResponse>> GetOrderDetails(
        Guid orderId,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        var order = await orderService.GetCustomerOrderDetailsAsync(
            userId.Value,
            orderId,
            cancellationToken);
        return order is null ? NotFound() : Ok(order);
    }

    [HttpPost("checkout/quote")]
    [ProducesResponseType(typeof(CheckoutQuoteResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CheckoutQuoteResponse>> GetCheckoutQuote(
        [FromBody] CheckoutQuoteRequest request,
        CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId is null) return Unauthorized();

        try
        {
            return Ok(await orderService.GetCheckoutQuoteAsync(
                userId.Value,
                request,
                cancellationToken));
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Không thể tính báo giá đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể tính báo giá đơn hàng.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
    }

    [HttpGet("addresses")]
    [ProducesResponseType(typeof(IReadOnlyCollection<AddressResponse>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyCollection<AddressResponse>>> GetAddresses(
        CancellationToken cancellationToken)
    {
        var customerId = await GetCustomerIdAsync(cancellationToken);
        return customerId is null
            ? NotFound("Tài khoản chưa có hồ sơ khách hàng.")
            : Ok(await customerService.GetAddressesAsync(customerId.Value, cancellationToken));
    }

    [HttpPost("addresses")]
    [ProducesResponseType(typeof(AddressResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AddressResponse>> CreateAddress(
        [FromBody] CreateAddressRequest request,
        CancellationToken cancellationToken)
    {
        var customerId = await GetCustomerIdAsync(cancellationToken);
        if (customerId is null)
        {
            return NotFound("Tài khoản chưa có hồ sơ khách hàng.");
        }

        var address = await customerService.CreateAddressAsync(
            customerId.Value,
            request,
            cancellationToken);

        return address is null
            ? NotFound("Không tìm thấy hồ sơ khách hàng.")
            : CreatedAtAction(nameof(GetAddresses), new { }, address);
    }

    [HttpPut("addresses/{addressId:guid}")]
    [ProducesResponseType(typeof(AddressResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AddressResponse>> UpdateAddress(
        Guid addressId,
        [FromBody] UpdateAddressRequest request,
        CancellationToken cancellationToken)
    {
        var customerId = await GetCustomerIdAsync(cancellationToken);
        if (customerId is null) return NotFound("Tài khoản chưa có hồ sơ khách hàng.");

        var address = await customerService.UpdateAddressAsync(
            customerId.Value, addressId, request, cancellationToken);
        return address is null ? NotFound() : Ok(address);
    }

    [HttpPatch("addresses/{addressId:guid}/default")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetDefaultAddress(
        Guid addressId,
        CancellationToken cancellationToken)
    {
        var customerId = await GetCustomerIdAsync(cancellationToken);
        if (customerId is null) return NotFound("Tài khoản chưa có hồ sơ khách hàng.");

        var updated = await customerService.SetDefaultAddressAsync(
            customerId.Value, addressId, cancellationToken);
        return updated ? NoContent() : NotFound();
    }

    [HttpDelete("addresses/{addressId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteAddress(
        Guid addressId,
        CancellationToken cancellationToken)
    {
        var customerId = await GetCustomerIdAsync(cancellationToken);
        if (customerId is null) return NotFound("Tài khoản chưa có hồ sơ khách hàng.");

        var deleted = await customerService.DeleteAddressAsync(
            customerId.Value,
            addressId,
            cancellationToken);
        return deleted ? NoContent() : NotFound();
    }

    private Guid? GetCurrentUserId()
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? User.FindFirstValue("sub");

        return Guid.TryParse(userIdValue, out var userId)
            ? userId
            : null;
    }

    private async Task<Guid?> GetCustomerIdAsync(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        return userId.HasValue
            ? await customerService.GetIdByUserIdAsync(userId.Value, cancellationToken)
            : null;
    }
}
