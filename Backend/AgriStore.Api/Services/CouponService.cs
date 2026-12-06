using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Coupons;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Services;

public sealed class CouponService(ApplicationDbContext dbContext) : ICouponService
{
    private const int MaxPageSize = 100;

    public async Task<CouponListResponse> GetPagedAsync(
        CouponListQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);
        var couponsQuery = dbContext.Coupons.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim().ToUpperInvariant();
            couponsQuery = couponsQuery.Where(coupon =>
                coupon.Code.ToUpper().Contains(search) ||
                (coupon.Description != null && coupon.Description.ToUpper().Contains(search)));
        }

        if (!string.IsNullOrWhiteSpace(query.Status))
        {
            var now = DateTime.UtcNow;
            couponsQuery = query.Status.Trim().ToLowerInvariant() switch
            {
                "active" => couponsQuery.Where(coupon =>
                    coupon.IsActive &&
                    coupon.StartDate <= now &&
                    coupon.EndDate >= now &&
                    (!coupon.UsageLimit.HasValue || coupon.UsedCount < coupon.UsageLimit.Value)),
                "scheduled" => couponsQuery.Where(coupon =>
                    coupon.IsActive &&
                    coupon.StartDate > now &&
                    (!coupon.UsageLimit.HasValue || coupon.UsedCount < coupon.UsageLimit.Value)),
                "expired" => couponsQuery.Where(coupon =>
                    coupon.IsActive && coupon.EndDate < now &&
                    (!coupon.UsageLimit.HasValue || coupon.UsedCount < coupon.UsageLimit.Value)),
                "exhausted" => couponsQuery.Where(coupon =>
                    coupon.IsActive && coupon.UsageLimit.HasValue &&
                    coupon.UsedCount >= coupon.UsageLimit.Value),
                "inactive" => couponsQuery.Where(coupon => !coupon.IsActive),
                _ => throw new ArgumentException(
                    "Trạng thái chỉ nhận Active, Scheduled, Expired, Exhausted hoặc Inactive.")
            };
        }

        var totalCount = await couponsQuery.CountAsync(cancellationToken);
        var coupons = await couponsQuery
            .OrderByDescending(coupon => coupon.StartDate)
            .ThenBy(coupon => coupon.Code)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        return new CouponListResponse(
            coupons.Select(Map).ToList(),
            page,
            pageSize,
            totalCount,
            Math.Max(1, (int)Math.Ceiling(totalCount / (double)pageSize)));
    }

    public async Task<CouponResponse?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var coupon = await dbContext.Coupons
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        return coupon is null ? null : Map(coupon);
    }

    public async Task<CouponResponse> CreateAsync(
        CreateCouponRequest request,
        CancellationToken cancellationToken)
    {
        Validate(request.DiscountType, request.DiscountValue, request.MinOrderAmount,
            request.MaxDiscount, request.StartDate, request.EndDate, request.UsageLimit);

        var code = NormalizeCode(request.Code);
        if (await dbContext.Coupons.AnyAsync(item => item.Code.ToUpper() == code, cancellationToken))
        {
            throw new InvalidOperationException("Mã voucher đã tồn tại.");
        }

        var coupon = new Coupon
        {
            Id = Guid.NewGuid(),
            Code = code,
            Description = CleanText(request.Description),
            DiscountType = NormalizeDiscountType(request.DiscountType),
            DiscountValue = request.DiscountValue,
            MinOrderAmount = request.MinOrderAmount,
            MaxDiscount = request.MaxDiscount,
            StartDate = request.StartDate.UtcDateTime,
            EndDate = request.EndDate.UtcDateTime,
            UsageLimit = request.UsageLimit,
            IsActive = request.IsActive
        };

        dbContext.Coupons.Add(coupon);
        await dbContext.SaveChangesAsync(cancellationToken);
        return Map(coupon);
    }

    public async Task<CouponResponse?> UpdateAsync(
        Guid id,
        UpdateCouponRequest request,
        CancellationToken cancellationToken)
    {
        Validate(request.DiscountType, request.DiscountValue, request.MinOrderAmount,
            request.MaxDiscount, request.StartDate, request.EndDate, request.UsageLimit);

        var coupon = await dbContext.Coupons
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (coupon is null)
        {
            return null;
        }

        var code = NormalizeCode(request.Code);
        if (await dbContext.Coupons.AsNoTracking()
                .AnyAsync(item => item.Id != id && item.Code.ToUpper() == code, cancellationToken))
        {
            throw new InvalidOperationException("Mã voucher đã tồn tại.");
        }

        if (request.UsageLimit.HasValue && request.UsageLimit.Value < coupon.UsedCount)
        {
            throw new ArgumentException("Giới hạn lượt dùng không được nhỏ hơn số lượt đã sử dụng.");
        }

        coupon.Code = code;
        coupon.Description = CleanText(request.Description);
        coupon.DiscountType = NormalizeDiscountType(request.DiscountType);
        coupon.DiscountValue = request.DiscountValue;
        coupon.MinOrderAmount = request.MinOrderAmount;
        coupon.MaxDiscount = request.MaxDiscount;
        coupon.StartDate = request.StartDate.UtcDateTime;
        coupon.EndDate = request.EndDate.UtcDateTime;
        coupon.UsageLimit = request.UsageLimit;
        coupon.IsActive = request.IsActive;

        await dbContext.SaveChangesAsync(cancellationToken);
        return Map(coupon);
    }

    public async Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        var coupon = await dbContext.Coupons
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (coupon is null)
        {
            return false;
        }

        if (await dbContext.Orders.AsNoTracking()
                .AnyAsync(order => order.CouponId == id, cancellationToken))
        {
            throw new InvalidOperationException(
                "Không thể xóa voucher đã được áp dụng cho đơn hàng. Hãy vô hiệu hóa voucher.");
        }

        dbContext.Coupons.Remove(coupon);
        await dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    private static void Validate(
        string discountType,
        decimal discountValue,
        decimal? minOrderAmount,
        decimal? maxDiscount,
        DateTimeOffset startDate,
        DateTimeOffset endDate,
        int? usageLimit)
    {
        var normalizedType = NormalizeDiscountType(discountType);
        if (normalizedType == "Percent" && discountValue > 100)
        {
            throw new ArgumentException("Mức giảm theo phần trăm không được vượt quá 100%.");
        }

        if (minOrderAmount < 0 || maxDiscount <= 0 || usageLimit <= 0)
        {
            throw new ArgumentException("Giá trị đơn tối thiểu, giảm tối đa và lượt dùng không hợp lệ.");
        }

        if (startDate >= endDate)
        {
            throw new ArgumentException("Ngày bắt đầu phải trước ngày kết thúc.");
        }
    }

    private static string NormalizeCode(string code) => code.Trim().ToUpperInvariant();

    private static string NormalizeDiscountType(string discountType) =>
        discountType.Trim().ToUpperInvariant() switch
        {
            "PERCENT" => "Percent",
            "FIXED" => "Fixed",
            _ => throw new ArgumentException("Loại giảm giá chỉ nhận Percent hoặc Fixed.")
        };

    private static string? CleanText(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static CouponResponse Map(Coupon coupon) => new(
        coupon.Id,
        coupon.Code,
        coupon.Description,
        coupon.DiscountType,
        coupon.DiscountValue,
        coupon.MinOrderAmount,
        coupon.MaxDiscount,
        new DateTimeOffset(DateTime.SpecifyKind(coupon.StartDate, DateTimeKind.Utc)),
        new DateTimeOffset(DateTime.SpecifyKind(coupon.EndDate, DateTimeKind.Utc)),
        coupon.UsageLimit,
        coupon.UsedCount,
        coupon.IsActive,
        GetStatus(coupon, DateTime.UtcNow));

    private static string GetStatus(Coupon coupon, DateTime now)
    {
        if (!coupon.IsActive) return "Inactive";
        if (coupon.UsageLimit.HasValue && coupon.UsedCount >= coupon.UsageLimit.Value)
            return "Exhausted";
        if (now < coupon.StartDate) return "Scheduled";
        if (now > coupon.EndDate) return "Expired";
        return "Active";
    }
}
