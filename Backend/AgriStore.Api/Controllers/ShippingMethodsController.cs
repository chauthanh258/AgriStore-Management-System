using AgriStore.Api.DTOs.ShippingMethods;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

/// <summary>API quản lý phương thức vận chuyển.</summary>
[ApiController]
[Authorize]
[Route("api/shipping-methods")]
public sealed class ShippingMethodsController(
    IShippingMethodService shippingMethodService,
    IAuthorizationService authorizationService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(ShippingMethodListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<ShippingMethodListResponse>> GetAll(
        [FromQuery] ShippingMethodListQuery query,
        CancellationToken cancellationToken)
    {
        if (!(await authorizationService.AuthorizeAsync(User, AuthorizationPolicies.ManageOperations)).Succeeded)
        {
            query = query with { IsActive = true };
        }

        return Ok(await shippingMethodService.GetPagedAsync(query, cancellationToken));
    }

    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(ShippingMethodResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ShippingMethodResponse>> GetById(Guid id, CancellationToken cancellationToken)
    {
        var method = await shippingMethodService.GetByIdAsync(id, cancellationToken);
        var canManage = (await authorizationService
            .AuthorizeAsync(User, AuthorizationPolicies.ManageOperations)).Succeeded;

        return method is null || (!canManage && !method.IsActive)
            ? NotFound()
            : Ok(method);
    }

    [HttpPost]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(ShippingMethodResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ShippingMethodResponse>> Create(
        CreateShippingMethodRequest request,
        CancellationToken cancellationToken)
    {
        var result = await shippingMethodService.CreateAsync(request, cancellationToken);
        return result.Succeeded
            ? CreatedAtAction(nameof(GetById), new { id = result.Value!.Id }, result.Value)
            : Problem(result, "Không thể tạo phương thức vận chuyển.");
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(typeof(ShippingMethodResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ShippingMethodResponse>> Update(
        Guid id,
        UpdateShippingMethodRequest request,
        CancellationToken cancellationToken)
    {
        var result = await shippingMethodService.UpdateAsync(id, request, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result, "Không thể cập nhật phương thức vận chuyển.");
    }

    [HttpDelete("{id:guid}")]
    [Authorize(Policy = AuthorizationPolicies.ManageOperations)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        var result = await shippingMethodService.DeleteAsync(id, cancellationToken);
        return result.Succeeded ? NoContent() : Problem(result, "Không thể xóa phương thức vận chuyển.");
    }

    private ObjectResult Problem(ShippingMethodServiceResult<ShippingMethodResponse> result, string title)
    {
        var details = new ProblemDetails
        {
            Status = result.StatusCode,
            Title = title,
            Detail = string.Join(" ", result.Errors),
            Instance = HttpContext.Request.Path
        };
        return StatusCode(result.StatusCode, details);
    }
}
