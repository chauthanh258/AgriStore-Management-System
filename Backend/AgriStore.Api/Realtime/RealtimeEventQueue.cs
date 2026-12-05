namespace AgriStore.Api.Realtime;

public sealed class RealtimeEventQueue(IRealtimeNotifier notifier)
{
    private readonly List<PendingRealtimeEvent> _events = [];

    public void AddToOperations(string eventName, object payload) =>
        _events.Add(new PendingRealtimeEvent(null, eventName, payload));

    public void AddToUser(Guid userId, string eventName, object payload) =>
        _events.Add(new PendingRealtimeEvent(userId, eventName, payload));

    public async Task DispatchAsync(CancellationToken cancellationToken)
    {
        var pending = _events.ToArray();
        _events.Clear();

        foreach (var item in pending)
        {
            if (item.UserId.HasValue)
            {
                await notifier.SendToUserAsync(
                    item.UserId.Value,
                    item.EventName,
                    item.Payload,
                    cancellationToken);
            }
            else
            {
                await notifier.SendToOperationsAsync(
                    item.EventName,
                    item.Payload,
                    cancellationToken);
            }
        }
    }

    private sealed record PendingRealtimeEvent(Guid? UserId, string EventName, object Payload);
}
