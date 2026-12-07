using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Notifications;
using AgriStore.Api.DTOs.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class RealtimeOrderApiTests
{
    [Fact]
    public async Task OrderCreationAndStatusChangesPersistNotificationsForRecipients()
    {
        using var factory = new ApiTestFactory();
        var sale = await factory.SeedSaleAsync(20m);
        var userId = Guid.NewGuid();
        await SeedUserAsync(factory, userId);
        var onlineOrder = await factory.SeedOnlineOrderAsync(sale, userId);
        using var customer = factory.CreateClientAs(userId, "Customer");
        using var admin = factory.CreateClient();

        var createResponse = await customer.PostAsJsonAsync(
            "/api/orders/online",
            new CreateOnlineOrderRequest(
                onlineOrder.ShippingAddressId,
                onlineOrder.ShippingMethodId,
                onlineOrder.WarehouseId,
                null,
                [new OrderItemRequest(sale.ProductId, 1m)],
                CheckoutRequestId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var order = await createResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);

        var operationsNotifications = await admin.GetFromJsonAsync<NotificationListResponse>(
            "/api/notifications/admin?type=new_order");
        Assert.NotNull(operationsNotifications);
        Assert.NotEmpty(operationsNotifications.Items);
        Assert.All(
            operationsNotifications.Items,
            notification => Assert.Equal($"/admin/orders?orderId={order.Id:D}", notification.ActionUrl));

        var statusResponse = await admin.PatchAsJsonAsync(
            $"/api/orders/{order.Id}/status",
            new UpdateOrderStatusRequest("Confirmed"));
        Assert.Equal(HttpStatusCode.OK, statusResponse.StatusCode);

        var customerNotifications = await customer.GetFromJsonAsync<NotificationListResponse>(
            "/api/notifications?type=order_status");
        Assert.NotNull(customerNotifications);
        var statusNotification = Assert.Single(customerNotifications.Items);
        Assert.Contains("Confirmed", statusNotification.Content);
        Assert.Equal($"/tai-khoan?orderId={order.Id:D}#don-hang", statusNotification.ActionUrl);

        var linkedOrder = await customer.GetFromJsonAsync<AgriStore.Api.DTOs.Orders.OrderListResponse>(
            $"/api/account/orders?orderId={order.Id:D}");
        Assert.NotNull(linkedOrder);
        Assert.Equal(order.Id, Assert.Single(linkedOrder.Items).Id);
    }

    private static async Task SeedUserAsync(ApiTestFactory factory, Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        dbContext.Users.Add(new ApplicationUser
        {
            Id = userId,
            UserName = $"order-{userId:N}",
            NormalizedUserName = $"ORDER-{userId:N}",
            Email = $"{userId:N}@example.test",
            NormalizedEmail = $"{userId:N}@EXAMPLE.TEST",
            FullName = "Order Test Customer"
        });
        await dbContext.SaveChangesAsync();
    }
}
