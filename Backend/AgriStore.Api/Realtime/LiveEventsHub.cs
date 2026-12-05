using System.Security.Claims;
using AgriStore.Api.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace AgriStore.Api.Realtime;

public static class LiveEventGroups
{
    public const string Operations = "operations";

    public static string User(Guid userId) => $"user:{userId:D}";
}

[Authorize]
public sealed class LiveEventsHub : Hub
{
    public override async Task OnConnectedAsync()
    {
        var user = Context.User;
        if (user is null)
        {
            Context.Abort();
            return;
        }

        if (!TryGetUserId(user, out var userId))
        {
            Context.Abort();
            return;
        }

        if (user.IsInRole(SystemRoles.Admin) ||
            user.IsInRole(SystemRoles.Manager) ||
            user.IsInRole(SystemRoles.Staff))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, LiveEventGroups.Operations);
            await Groups.AddToGroupAsync(Context.ConnectionId, LiveEventGroups.User(userId));
        }
        else if (user.IsInRole(SystemRoles.Customer))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, LiveEventGroups.User(userId));
        }
        else
        {
            Context.Abort();
            return;
        }

        await base.OnConnectedAsync();
    }

    private static bool TryGetUserId(ClaimsPrincipal principal, out Guid userId)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue("sub");
        return Guid.TryParse(value, out userId);
    }
}
