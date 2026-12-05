using AgriStore.Api.DTOs.ShippingMethods;

namespace AgriStore.Api.Services;

public interface IShippingMethodService
{
    Task<ShippingMethodListResponse> GetPagedAsync(
        ShippingMethodListQuery query,
        CancellationToken cancellationToken);

    Task<ShippingMethodResponse?> GetByIdAsync(Guid id, CancellationToken cancellationToken);

    Task<ShippingMethodServiceResult<ShippingMethodResponse>> CreateAsync(
        CreateShippingMethodRequest request,
        CancellationToken cancellationToken);

    Task<ShippingMethodServiceResult<ShippingMethodResponse>> UpdateAsync(
        Guid id,
        UpdateShippingMethodRequest request,
        CancellationToken cancellationToken);

    Task<ShippingMethodServiceResult<ShippingMethodResponse>> DeleteAsync(
        Guid id,
        CancellationToken cancellationToken);
}

public sealed record ShippingMethodServiceResult<T>(
    T? Value,
    int StatusCode,
    IReadOnlyCollection<string> Errors)
{
    public bool Succeeded => StatusCode is >= 200 and < 300;

    public static ShippingMethodServiceResult<T> Success(T value) => new(value, 200, []);
    public static ShippingMethodServiceResult<T> Failure(int statusCode, params string[] errors) =>
        new(default, statusCode, errors);
}
