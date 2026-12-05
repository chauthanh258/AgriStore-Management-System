using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Inventories;
using AgriStore.Api.DTOs.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class RealtimeInventoryApiTests
{
    [Fact]
    public async Task LowStockTransitionCreatesPersistentOperationsNotifications()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var sale = await factory.SeedSaleAsync(5m);

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var product = await dbContext.Products.SingleAsync(item => item.Id == sale.ProductId);
            product.Code = "LOW-STOCK-TEST";
            product.Name = "Low stock test product";
            product.MinStockAlert = 3m;
            await dbContext.SaveChangesAsync();
        }

        var exportResponse = await client.PostAsJsonAsync(
            "/api/stock-transactions",
            CreateExport(sale, 3m));
        Assert.Equal(HttpStatusCode.Created, exportResponse.StatusCode);

        var firstAlerts = await client.GetFromJsonAsync<NotificationListResponse>(
            "/api/notifications/admin?type=low_stock&page=1&pageSize=100");
        Assert.NotNull(firstAlerts);
        Assert.NotEmpty(firstAlerts.Items);
        Assert.All(firstAlerts.Items, alert =>
        {
            Assert.Contains("Low stock test product", alert.Title);
            Assert.Contains("LOW-STOCK-TEST", alert.Content);
            Assert.Equal(
                $"/admin/inventory?search=LOW-STOCK-TEST&warehouseId={sale.WarehouseId:D}&lowStockOnly=true",
                alert.ActionUrl);
        });

        var exportWhileAlreadyLow = await client.PostAsJsonAsync(
            "/api/stock-transactions",
            CreateExport(sale, 0.5m));
        Assert.Equal(HttpStatusCode.Created, exportWhileAlreadyLow.StatusCode);

        var afterSecondExport = await client.GetFromJsonAsync<NotificationListResponse>(
            "/api/notifications/admin?type=low_stock&page=1&pageSize=100");
        Assert.NotNull(afterSecondExport);
        Assert.Equal(firstAlerts.TotalCount, afterSecondExport.TotalCount);
    }

    private static CreateStockTransactionRequest CreateExport(SaleSeed sale, decimal quantity) =>
        new()
        {
            WarehouseId = sale.WarehouseId,
            TransactionType = StockTransactionTypes.Export,
            Notes = "Test low-stock trigger",
            Lines =
            [
                new CreateStockTransactionLineRequest
                {
                    ProductId = sale.ProductId,
                    Quantity = quantity
                }
            ]
        };
}
