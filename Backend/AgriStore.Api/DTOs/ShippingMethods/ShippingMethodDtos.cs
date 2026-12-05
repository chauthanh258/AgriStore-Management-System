using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.ShippingMethods;

public sealed record ShippingMethodResponse(
    Guid Id,
    string Name,
    string? Description,
    decimal Fee,
    int EstimatedDays,
    bool IsActive);

public sealed record ShippingMethodListQuery(
    int Page = 1,
    int PageSize = 20,
    string? Search = null,
    bool? IsActive = null);

public sealed record ShippingMethodListResponse(
    IReadOnlyCollection<ShippingMethodResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);

public sealed record CreateShippingMethodRequest
{
    [Required, StringLength(100, MinimumLength = 1)]
    public required string Name { get; init; }

    [StringLength(1000)]
    public string? Description { get; init; }

    public decimal Fee { get; init; }

    [Range(1, int.MaxValue)]
    public int EstimatedDays { get; init; }

    public bool IsActive { get; init; } = true;
}

public sealed record UpdateShippingMethodRequest
{
    [Required, StringLength(100, MinimumLength = 1)]
    public required string Name { get; init; }

    [StringLength(1000)]
    public string? Description { get; init; }

    public decimal Fee { get; init; }

    [Range(1, int.MaxValue)]
    public int EstimatedDays { get; init; }

    public bool IsActive { get; init; } = true;
}
