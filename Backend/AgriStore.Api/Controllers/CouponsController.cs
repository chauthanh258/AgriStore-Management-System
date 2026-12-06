using AgriStore.Api.DTOs.Coupons;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Route("api/coupons")]
[Authorize(Policy = AuthorizationPolicies.ManageOperations)]
public sealed class CouponsController(ICouponService couponService) : ControllerBase
{
    /// <summary>Returns a searchable page of coupons for administration.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(CouponListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<CouponListResponse>> GetAll(
        [FromQuery] CouponListQuery query,
        CancellationToken cancellationToken) =>
        Ok(await couponService.GetPagedAsync(query, cancellationToken));

    /// <summary>Returns a coupon by identifier.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(CouponResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<CouponResponse>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var coupon = await couponService.GetByIdAsync(id, cancellationToken);
        return coupon is null ? NotFound() : Ok(coupon);
    }

    /// <summary>Creates a coupon.</summary>
    [HttpPost]
    [ProducesResponseType(typeof(CouponResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CouponResponse>> Create(
        [FromBody] CreateCouponRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var coupon = await couponService.CreateAsync(request, cancellationToken);
            return CreatedAtAction(nameof(GetById), new { id = coupon.Id }, coupon);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Thông tin voucher không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể tạo voucher.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
    }

    /// <summary>Updates a coupon's configuration.</summary>
    [HttpPut("{id:guid}")]
    [ProducesResponseType(typeof(CouponResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<CouponResponse>> Update(
        Guid id,
        [FromBody] UpdateCouponRequest request,
        CancellationToken cancellationToken)
    {
        try
        {
            var coupon = await couponService.UpdateAsync(id, request, cancellationToken);
            return coupon is null ? NotFound() : Ok(coupon);
        }
        catch (ArgumentException exception)
        {
            return BadRequest(new ProblemDetails
            {
                Title = "Thông tin voucher không hợp lệ.",
                Detail = exception.Message,
                Status = StatusCodes.Status400BadRequest
            });
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể cập nhật voucher.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
    }

    /// <summary>Deletes an unused coupon.</summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        try
        {
            return await couponService.DeleteAsync(id, cancellationToken)
                ? NoContent()
                : NotFound();
        }
        catch (InvalidOperationException exception)
        {
            return Conflict(new ProblemDetails
            {
                Title = "Không thể xóa voucher.",
                Detail = exception.Message,
                Status = StatusCodes.Status409Conflict
            });
        }
    }
}
