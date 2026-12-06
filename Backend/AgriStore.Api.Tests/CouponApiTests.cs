using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.DTOs.Coupons;
using AgriStore.Api.DTOs.Orders;

namespace AgriStore.Api.Tests;

public sealed class CouponApiTests
{
    [Fact]
    public async Task AdminCanCreateSearchUpdateAndDeleteUnusedCoupon()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var createResponse = await client.PostAsJsonAsync("/api/coupons", ValidCoupon("spring10"));

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        Assert.NotNull(createResponse.Headers.Location);
        var created = await createResponse.Content.ReadFromJsonAsync<CouponResponse>();
        Assert.NotNull(created);
        Assert.Equal("SPRING10", created.Code);
        Assert.Equal("Active", created.Status);

        var list = await client.GetFromJsonAsync<CouponListResponse>(
            "/api/coupons?search=spring&status=Active");
        Assert.NotNull(list);
        Assert.Equal(1, list.TotalCount);
        Assert.Equal(created.Id, Assert.Single(list.Items).Id);

        var updateResponse = await client.PutAsJsonAsync(
            $"/api/coupons/{created.Id}",
            ValidCoupon("spring20") with { DiscountValue = 20m });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<CouponResponse>();
        Assert.NotNull(updated);
        Assert.Equal("SPRING20", updated.Code);
        Assert.Equal(20m, updated.DiscountValue);

        var deleteResponse = await client.DeleteAsync($"/api/coupons/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
    }

    [Fact]
    public async Task CouponRejectsDuplicateCodesAndInvalidPercentValues()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();

        var firstResponse = await client.PostAsJsonAsync("/api/coupons", ValidCoupon("unique10"));
        Assert.Equal(HttpStatusCode.Created, firstResponse.StatusCode);

        var duplicateResponse = await client.PostAsJsonAsync("/api/coupons", ValidCoupon("UNIQUE10"));
        Assert.Equal(HttpStatusCode.Conflict, duplicateResponse.StatusCode);

        var invalidResponse = await client.PostAsJsonAsync(
            "/api/coupons",
            ValidCoupon("invalid101") with { DiscountValue = 101m });
        Assert.Equal(HttpStatusCode.BadRequest, invalidResponse.StatusCode);
    }

    [Fact]
    public async Task CouponCannotBeDeletedAfterItHasBeenAppliedToAnOrder()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var sale = await factory.SeedSaleAsync(quantity: 10);
        var couponResponse = await client.PostAsJsonAsync("/api/coupons", ValidCoupon("order10"));
        Assert.Equal(HttpStatusCode.Created, couponResponse.StatusCode);
        var coupon = await couponResponse.Content.ReadFromJsonAsync<CouponResponse>();
        Assert.NotNull(coupon);

        var orderResponse = await client.PostAsJsonAsync(
            "/api/orders/pos",
            new CreatePosOrderRequest(
                null,
                sale.WarehouseId,
                null,
                [new OrderItemRequest(sale.ProductId, 1)]));
        Assert.Equal(HttpStatusCode.Created, orderResponse.StatusCode);
        var order = await orderResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);

        var applyResponse = await client.PostAsJsonAsync(
            $"/api/orders/{order.Id}/coupon",
            new ApplyCouponRequest(coupon.Code));
        Assert.Equal(HttpStatusCode.OK, applyResponse.StatusCode);

        var deleteResponse = await client.DeleteAsync($"/api/coupons/{coupon.Id}");
        Assert.Equal(HttpStatusCode.Conflict, deleteResponse.StatusCode);
    }

    private static CreateCouponRequest ValidCoupon(string code) => new()
    {
        Code = code,
        Description = "Test coupon",
        DiscountType = "Percent",
        DiscountValue = 10m,
        MinOrderAmount = null,
        MaxDiscount = 500m,
        StartDate = DateTimeOffset.UtcNow.AddDays(-1),
        EndDate = DateTimeOffset.UtcNow.AddDays(10),
        UsageLimit = 5,
        IsActive = true
    };
}
