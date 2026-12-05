using Microsoft.AspNetCore.SignalR;

namespace AgriStore.Api.Realtime;

public sealed class SignalRRealtimeNotifier(
    IHubContext<LiveEventsHub> hubContext,
    ILogger<SignalRRealtimeNotifier> logger) : IRealtimeNotifier
{
    public Task SendToOperationsAsync(
        string eventName,
        object payload,
        CancellationToken cancellationToken) =>
        SendAsync(
            () => hubContext.Clients.Group(LiveEventGroups.Operations)
                .SendAsync(eventName, payload, cancellationToken),
            eventName);

    public Task SendToUserAsync(
        Guid userId,
        string eventName,
        object payload,
        CancellationToken cancellationToken) =>
        SendAsync(
            () => hubContext.Clients.Group(LiveEventGroups.User(userId))
                .SendAsync(eventName, payload, cancellationToken),
            eventName);

    private async Task SendAsync(Func<Task> send, string eventName)
    {
        try
        {
            await send();
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "SignalR event {EventName} could not be delivered.", eventName);
        }
    }
}
