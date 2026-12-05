namespace AgriStore.Api.Realtime;

public interface IRealtimeNotifier
{
    Task SendToOperationsAsync(
        string eventName,
        object payload,
        CancellationToken cancellationToken);

    Task SendToUserAsync(
        Guid userId,
        string eventName,
        object payload,
        CancellationToken cancellationToken);
}
