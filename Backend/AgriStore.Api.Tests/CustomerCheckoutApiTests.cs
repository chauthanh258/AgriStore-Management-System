using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Orders;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class CustomerCheckoutApiTests
{
    [Fact]
    public async Task CustomerCanQuoteVoucherCreateCodOrderAndReadOnlyTheirOrderDetails()
    {
        using var factory = new ApiTestFactory();
        var userId = Guid.NewGuid();
        var customerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var sale = await factory.SeedSaleAsync(quantity: 10m);
        var addressId = Guid.NewGuid();
        var shippingMethodId = Guid.NewGuid();

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            dbContext.Users.Add(CreateUser(userId));
            dbContext.Customers.Add(new Customer
            {
                Id = customerId,
                UserId = userId,
                FullName = "Checkout Customer",
                Phone = "0900000010"
            });
            dbContext.Addresses.Add(new Address
            {
                Id = addressId,
                CustomerId = customerId,
                ReceiverName = "Người nhận",
                Phone = "0900000011",
                Province = "Tỉnh A",
                District = "Huyện B",
                Ward = "Xã C",
                DetailAddress = "Số 1"
            });
            dbContext.ShippingMethods.Add(new ShippingMethod
            {
                Id = shippingMethodId,
                Name = "Giao tiêu chuẩn",
                Fee = 15m,
                EstimatedDays = 2,
                IsActive = true
            });
            dbContext.Coupons.Add(new Coupon
            {
                Id = Guid.NewGuid(),
                Code = "WELCOME10",
                DiscountType = "Percent",
                DiscountValue = 10m,
                MinOrderAmount = 100m,
                MaxDiscount = 50m,
                StartDate = DateTime.UtcNow.AddDays(-1),
                EndDate = DateTime.UtcNow.AddDays(1),
                UsageLimit = 1,
                IsActive = true
            });
            await dbContext.SaveChangesAsync();
        }

        using var client = factory.CreateClientAs(userId, "Customer");
        var quoteRequest = new CheckoutQuoteRequest(
            addressId,
            shippingMethodId,
            [new OrderItemRequest(sale.ProductId, 2m)],
            "WELCOME10");
        var quoteResponse = await client.PostAsJsonAsync(
            "/api/account/checkout/quote",
            quoteRequest);

        Assert.Equal(HttpStatusCode.OK, quoteResponse.StatusCode);
        var quote = await quoteResponse.Content.ReadFromJsonAsync<CheckoutQuoteResponse>();
        Assert.NotNull(quote);
        Assert.Equal(200m, quote.SubTotal);
        Assert.Equal(20m, quote.DiscountAmount);
        Assert.Equal(15m, quote.ShippingFee);
        Assert.Equal(195m, quote.TotalAmount);

        var checkoutRequestId = Guid.NewGuid();
        var createOrderRequest = new CreateOnlineOrderRequest(
            addressId,
            shippingMethodId,
            sale.WarehouseId,
            null,
            [new OrderItemRequest(sale.ProductId, 2m)],
            "WELCOME10",
            "CashOnDelivery",
            checkoutRequestId);
        var orderResponse = await client.PostAsJsonAsync(
            "/api/orders/online",
            createOrderRequest);
        Assert.Equal(HttpStatusCode.Created, orderResponse.StatusCode);
        var order = await orderResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);
        Assert.Equal(customerId, order.CustomerId);
        Assert.Equal(20m, order.DiscountAmount);
        Assert.Equal(195m, order.TotalAmount);
        Assert.Equal("CashOnDelivery", order.PaymentMethod);
        Assert.Equal("Pending", order.PaymentStatus);

        var retryResponse = await client.PostAsJsonAsync(
            "/api/orders/online",
            createOrderRequest);
        Assert.Equal(HttpStatusCode.Created, retryResponse.StatusCode);
        var retryOrder = await retryResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(retryOrder);
        Assert.Equal(order.Id, retryOrder.Id);

        var conflictingRetryResponse = await client.PostAsJsonAsync(
            "/api/orders/online",
            createOrderRequest with { Note = "Nội dung khác" });
        Assert.Equal(HttpStatusCode.Conflict, conflictingRetryResponse.StatusCode);

        var detail = await client.GetFromJsonAsync<CustomerOrderDetailResponse>(
            $"/api/account/orders/{order.Id}");
        Assert.NotNull(detail);
        Assert.Equal(order.Id, detail.Order.Id);
        Assert.Equal("Người nhận", detail.ShippingAddress?.ReceiverName);
        Assert.Equal("Số 1", detail.ShippingAddress?.DetailAddress);
        Assert.Equal("Giao tiêu chuẩn", detail.ShippingMethodName);
        Assert.Equal("CashOnDelivery", detail.Payment?.PaymentMethod);
        Assert.Equal("Pending", detail.Payment?.Status);

        using var otherClient = factory.CreateClientAs(otherUserId, "Customer");
        var otherCustomerDetail = await otherClient.GetAsync(
            $"/api/account/orders/{order.Id}");
        Assert.Equal(HttpStatusCode.NotFound, otherCustomerDetail.StatusCode);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDbContext = verifyScope.ServiceProvider
            .GetRequiredService<ApplicationDbContext>();
        var coupon = Assert.Single(verifyDbContext.Coupons);
        Assert.Equal(1, coupon.UsedCount);
        var payment = Assert.Single(verifyDbContext.Payments);
        Assert.Equal("CashOnDelivery", payment.PaymentMethod);
        Assert.Equal("Pending", payment.Status);
    }

    [Fact]
    public async Task CheckoutQuoteRejectsInvalidVoucherAndInsufficientStock()
    {
        using var factory = new ApiTestFactory();
        var userId = Guid.NewGuid();
        var customerId = Guid.NewGuid();
        var sale = await factory.SeedSaleAsync(quantity: 1m);
        var addressId = Guid.NewGuid();
        var shippingMethodId = Guid.NewGuid();

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            dbContext.Users.Add(CreateUser(userId));
            dbContext.Customers.Add(new Customer
            {
                Id = customerId,
                UserId = userId,
                FullName = "Checkout Customer",
                Phone = "0900000012"
            });
            dbContext.Addresses.Add(new Address
            {
                Id = addressId,
                CustomerId = customerId,
                ReceiverName = "Người nhận",
                Phone = "0900000013",
                Province = "Tỉnh A",
                District = "Huyện B",
                Ward = "Xã C",
                DetailAddress = "Số 1"
            });
            dbContext.ShippingMethods.Add(new ShippingMethod
            {
                Id = shippingMethodId,
                Name = "Giao tiêu chuẩn",
                Fee = 15m,
                EstimatedDays = 2,
                IsActive = true
            });
            await dbContext.SaveChangesAsync();
        }

        using var client = factory.CreateClientAs(userId, "Customer");
        var invalidCouponResponse = await client.PostAsJsonAsync(
            "/api/account/checkout/quote",
            new CheckoutQuoteRequest(
                addressId,
                shippingMethodId,
                [new OrderItemRequest(sale.ProductId, 1m)],
                "NOT-REAL"));
        Assert.Equal(HttpStatusCode.BadRequest, invalidCouponResponse.StatusCode);

        var insufficientStockResponse = await client.PostAsJsonAsync(
            "/api/account/checkout/quote",
            new CheckoutQuoteRequest(
                addressId,
                shippingMethodId,
                [new OrderItemRequest(sale.ProductId, 2m)],
                null));
        Assert.Equal(HttpStatusCode.Conflict, insufficientStockResponse.StatusCode);
    }

    private static ApplicationUser CreateUser(Guid userId)
    {
        var email = $"{userId:N}@example.test";
        return new ApplicationUser
        {
            Id = userId,
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            FullName = "Checkout Customer",
            PhoneNumber = "0900000010"
        };
    }
}
