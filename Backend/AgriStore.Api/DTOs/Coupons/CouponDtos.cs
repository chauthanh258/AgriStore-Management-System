using System.ComponentModel.DataAnnotations;

namespace AgriStore.Api.DTOs.Coupons;

/// <summary>Filters the paged administrative coupon list.</summary>
public sealed record CouponListQuery(
    int Page = 1,
    int PageSize = 20,
    string? Search = null,
    string? Status = null);

/// <summary>Creates a coupon available for order discounts.</summary>
public sealed record CreateCouponRequest
{
    [Required, StringLength(50, MinimumLength = 1)]
    public required string Code { get; init; }

    [StringLength(500)]
    public string? Description { get; init; }

    [Required, RegularExpression("(?i)^(percent|fixed)$")]
    public required string DiscountType { get; init; }

    [Range(typeof(decimal), "0.01", "999999999")]
    public decimal DiscountValue { get; init; }

    [Range(typeof(decimal), "0", "999999999")]
    public decimal? MinOrderAmount { get; init; }

    [Range(typeof(decimal), "0.01", "999999999")]
    public decimal? MaxDiscount { get; init; }

    public DateTimeOffset StartDate { get; init; }

    public DateTimeOffset EndDate { get; init; }

    [Range(1, int.MaxValue)]
    public int? UsageLimit { get; init; }

    public bool IsActive { get; init; } = true;
}

/// <summary>Updates the configurable fields of an existing coupon.</summary>
public sealed record UpdateCouponRequest
{
    [Required, StringLength(50, MinimumLength = 1)]
    public required string Code { get; init; }

    [StringLength(500)]
    public string? Description { get; init; }

    [Required, RegularExpression("(?i)^(percent|fixed)$")]
    public required string DiscountType { get; init; }

    [Range(typeof(decimal), "0.01", "999999999")]
    public decimal DiscountValue { get; init; }

    [Range(typeof(decimal), "0", "999999999")]
    public decimal? MinOrderAmount { get; init; }

    [Range(typeof(decimal), "0.01", "999999999")]
    public decimal? MaxDiscount { get; init; }

    public DateTimeOffset StartDate { get; init; }

    public DateTimeOffset EndDate { get; init; }

    [Range(1, int.MaxValue)]
    public int? UsageLimit { get; init; }

    public bool IsActive { get; init; }
}

/// <summary>Represents a coupon returned by the administrative API.</summary>
public sealed record CouponResponse(
    Guid Id,
    string Code,
    string? Description,
    string DiscountType,
    decimal DiscountValue,
    decimal? MinOrderAmount,
    decimal? MaxDiscount,
    DateTimeOffset StartDate,
    DateTimeOffset EndDate,
    int? UsageLimit,
    int UsedCount,
    bool IsActive,
    string Status);

/// <summary>A page of administrative coupon records.</summary>
public sealed record CouponListResponse(
    IReadOnlyCollection<CouponResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);
