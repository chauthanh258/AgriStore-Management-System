using System.Security.Claims;

namespace AgriStore.Api.Services;

public sealed record WarehouseScopeResolution(
    bool IsAllowed,
    Guid? WarehouseId);

public interface IWarehouseScopeService
{
    Task<WarehouseScopeResolution> ResolveAsync(
        ClaimsPrincipal principal,
        Guid? requestedWarehouseId,
        CancellationToken cancellationToken);
}
