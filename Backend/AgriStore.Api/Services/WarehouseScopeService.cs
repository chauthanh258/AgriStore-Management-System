using System.Security.Claims;
using AgriStore.Api.Data;
using AgriStore.Api.Security;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Services;

public sealed class WarehouseScopeService(ApplicationDbContext dbContext) : IWarehouseScopeService
{
    public async Task<WarehouseScopeResolution> ResolveAsync(
        ClaimsPrincipal principal,
        Guid? requestedWarehouseId,
        CancellationToken cancellationToken)
    {
        if (principal.IsInRole(SystemRoles.Admin))
        {
            return new WarehouseScopeResolution(true, requestedWarehouseId);
        }

        var userIdValue = principal.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? principal.FindFirstValue("sub");
        if (!Guid.TryParse(userIdValue, out var userId))
        {
            return new WarehouseScopeResolution(false, null);
        }

        var isStaff = principal.IsInRole(SystemRoles.Manager) ||
            principal.IsInRole(SystemRoles.Staff);
        if (!isStaff)
        {
            return new WarehouseScopeResolution(false, null);
        }

        var assignedWarehouseId = await dbContext.Users
            .AsNoTracking()
            .Where(user => user.Id == userId)
            .Select(user => user.WarehouseId)
            .SingleOrDefaultAsync(cancellationToken);

        if (!assignedWarehouseId.HasValue ||
            requestedWarehouseId.HasValue && requestedWarehouseId.Value != assignedWarehouseId.Value)
        {
            return new WarehouseScopeResolution(false, null);
        }

        return new WarehouseScopeResolution(true, assignedWarehouseId);
    }
}
