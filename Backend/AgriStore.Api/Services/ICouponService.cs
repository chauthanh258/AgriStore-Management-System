using AgriStore.Api.DTOs.Coupons;

namespace AgriStore.Api.Services;

public interface ICouponService
{
    Task<CouponListResponse> GetPagedAsync(CouponListQuery query, CancellationToken cancellationToken);
    Task<CouponResponse?> GetByIdAsync(Guid id, CancellationToken cancellationToken);
    Task<CouponResponse> CreateAsync(CreateCouponRequest request, CancellationToken cancellationToken);
    Task<CouponResponse?> UpdateAsync(Guid id, UpdateCouponRequest request, CancellationToken cancellationToken);
    Task<bool> DeleteAsync(Guid id, CancellationToken cancellationToken);
}
