using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.DTOs.Inventories;
using AgriStore.Api.DTOs.Orders;
using AgriStore.Api.DTOs.Products;

namespace AgriStore.Api.Tests;

public sealed class ProductInventoryOrderApiTests
{
    [Fact]
    public async Task ProductCanBeCreatedStockedSoldAndReadBackAcrossModules()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var catalog = await factory.SeedCatalogAsync();
        var warehouseId = await factory.SeedWarehouseAsync();

        var createProductResponse = await client.PostAsJsonAsync(
            "/api/products",
            new CreateProductRequest
            {
                Code = "FLOW-001",
                Name = "Organic Tomato",
                CategoryId = catalog.CategoryId,
                UnitId = catalog.UnitId,
                CostPrice = 50m,
                SellingPrice = 100m,
                MinStockAlert = 2m,
                IsActive = true
            });

        Assert.Equal(HttpStatusCode.Created, createProductResponse.StatusCode);
        var product = await createProductResponse.Content.ReadFromJsonAsync<ProductResponse>();
        Assert.NotNull(product);

        var stockResponse = await client.PostAsJsonAsync(
            "/api/stock-transactions",
            new CreateStockTransactionRequest
            {
                WarehouseId = warehouseId,
                TransactionType = StockTransactionTypes.Import,
                Notes = "Initial product stock",
                Lines = [new CreateStockTransactionLineRequest
                {
                    ProductId = product.Id,
                    Quantity = 8m
                }]
            });
        Assert.Equal(HttpStatusCode.Created, stockResponse.StatusCode);

        var sale = new SaleSeed(warehouseId, product.Id);
        Assert.Equal(8m, await factory.GetInventoryQuantityAsync(sale));

        var orderResponse = await client.PostAsJsonAsync(
            "/api/orders/pos",
            new CreatePosOrderRequest(
                null,
                warehouseId,
                null,
                [new OrderItemRequest(product.Id, 3m)]));
        Assert.Equal(HttpStatusCode.Created, orderResponse.StatusCode);
        var order = await orderResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);
        Assert.Equal("Confirmed", order.Status);
        var detail = Assert.Single(order.Details);
        Assert.Equal(product.Id, detail.ProductId);
        Assert.Equal("Organic Tomato", detail.ProductName);
        Assert.Equal(100m, detail.UnitPrice);
        Assert.Equal(5m, await factory.GetInventoryQuantityAsync(sale));

        var inventoryResponse = await client.GetFromJsonAsync<InventoryListResponse>(
            $"/api/inventories?productId={product.Id}&warehouseId={warehouseId}");
        Assert.NotNull(inventoryResponse);
        var inventory = Assert.Single(inventoryResponse.Items);
        Assert.Equal(5m, inventory.Quantity);
        Assert.Equal(5m, inventory.AvailableQuantity);

        var updateProductResponse = await client.PutAsJsonAsync(
            $"/api/products/{product.Id}",
            new UpdateProductRequest
            {
                Code = product.Code,
                Name = product.Name,
                CategoryId = product.CategoryId,
                UnitId = product.UnitId,
                CostPrice = product.CostPrice,
                SellingPrice = 120m,
                MinStockAlert = product.MinStockAlert,
                IsActive = true
            });
        Assert.Equal(HttpStatusCode.OK, updateProductResponse.StatusCode);

        var updatedProduct = await client.GetFromJsonAsync<ProductResponse>(
            $"/api/products/{product.Id}");
        var persistedOrder = await client.GetFromJsonAsync<OrderResponse>(
            $"/api/orders/{order.Id}");
        Assert.NotNull(updatedProduct);
        Assert.NotNull(persistedOrder);
        Assert.Equal(120m, updatedProduct.SellingPrice);
        Assert.Equal(100m, Assert.Single(persistedOrder.Details).UnitPrice);
    }

    [Fact]
    public async Task OnlineOrderReservesAvailableStock_UntilConfirmedOrCancelled()
    {
        using var factory = new ApiTestFactory();
        using var adminClient = factory.CreateClient();
        var sale = await factory.SeedSaleAsync(quantity: 5m);
        var userId = Guid.NewGuid();
        var onlineOrder = await factory.SeedOnlineOrderAsync(sale, userId);
        using var customerClient = factory.CreateClientAs(userId, "Customer");

        var orderResponse = await customerClient.PostAsJsonAsync(
            "/api/orders/online",
            CreateOnlineRequest(onlineOrder, quantity: 3m));

        Assert.Equal(HttpStatusCode.Created, orderResponse.StatusCode);
        var order = await orderResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);
        Assert.Equal("Pending", order.Status);
        Assert.Equal(5m, await factory.GetInventoryQuantityAsync(sale));
        Assert.Equal(3m, await factory.GetInventoryReservedQuantityAsync(sale));

        var unavailablePosOrder = await adminClient.PostAsJsonAsync(
            "/api/orders/pos",
            new CreatePosOrderRequest(
                null,
                sale.WarehouseId,
                null,
                [new OrderItemRequest(sale.ProductId, 3m)]));
        Assert.Equal(HttpStatusCode.Conflict, unavailablePosOrder.StatusCode);

        var cancelPendingResponse = await adminClient.PatchAsJsonAsync(
            $"/api/orders/{order.Id}/status",
            new UpdateOrderStatusRequest("Cancelled"));
        Assert.Equal(HttpStatusCode.OK, cancelPendingResponse.StatusCode);
        Assert.Equal(5m, await factory.GetInventoryQuantityAsync(sale));
        Assert.Equal(0m, await factory.GetInventoryReservedQuantityAsync(sale));

        var secondOrderResponse = await customerClient.PostAsJsonAsync(
            "/api/orders/online",
            CreateOnlineRequest(onlineOrder, quantity: 3m));
        Assert.Equal(HttpStatusCode.Created, secondOrderResponse.StatusCode);
        var secondOrder = await secondOrderResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(secondOrder);
        Assert.Equal(3m, await factory.GetInventoryReservedQuantityAsync(sale));

        var confirmResponse = await adminClient.PatchAsJsonAsync(
            $"/api/orders/{secondOrder.Id}/status",
            new UpdateOrderStatusRequest("Confirmed"));
        Assert.Equal(HttpStatusCode.OK, confirmResponse.StatusCode);
        Assert.Equal(2m, await factory.GetInventoryQuantityAsync(sale));
        Assert.Equal(0m, await factory.GetInventoryReservedQuantityAsync(sale));

        var cancelResponse = await adminClient.PatchAsJsonAsync(
            $"/api/orders/{secondOrder.Id}/status",
            new UpdateOrderStatusRequest("Cancelled"));
        Assert.Equal(HttpStatusCode.OK, cancelResponse.StatusCode);
        Assert.Equal(5m, await factory.GetInventoryQuantityAsync(sale));
        Assert.Equal(0m, await factory.GetInventoryReservedQuantityAsync(sale));
    }

    [Fact]
    public async Task OnlineOrderCannotReserveMoreThanAvailableStock()
    {
        using var factory = new ApiTestFactory();
        var sale = await factory.SeedSaleAsync(quantity: 2m);
        var userId = Guid.NewGuid();
        var onlineOrder = await factory.SeedOnlineOrderAsync(sale, userId);
        using var customerClient = factory.CreateClientAs(userId, "Customer");

        var response = await customerClient.PostAsJsonAsync(
            "/api/orders/online",
            CreateOnlineRequest(onlineOrder, quantity: 3m));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(2m, await factory.GetInventoryQuantityAsync(sale));
        Assert.Equal(0m, await factory.GetInventoryReservedQuantityAsync(sale));
    }

    [Fact]
    public async Task UpdatingPendingOrderReconcilesReservationAndRejectsOverselling()
    {
        using var factory = new ApiTestFactory();
        using var adminClient = factory.CreateClient();
        var sale = await factory.SeedSaleAsync(quantity: 5m);
        var userId = Guid.NewGuid();
        var onlineOrder = await factory.SeedOnlineOrderAsync(sale, userId);
        using var customerClient = factory.CreateClientAs(userId, "Customer");
        var createResponse = await customerClient.PostAsJsonAsync(
            "/api/orders/online",
            CreateOnlineRequest(onlineOrder, quantity: 2m));
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var order = await createResponse.Content.ReadFromJsonAsync<OrderResponse>();
        Assert.NotNull(order);

        var updateRequest = new UpdateOrderRequest(
            onlineOrder.CustomerId,
            onlineOrder.ShippingAddressId,
            onlineOrder.ShippingMethodId,
            onlineOrder.WarehouseId,
            null,
            [new OrderItemRequest(sale.ProductId, 4m)]);
        var updateResponse = await adminClient.PutAsJsonAsync(
            $"/api/orders/{order.Id}",
            updateRequest);

        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        Assert.Equal(4m, await factory.GetInventoryReservedQuantityAsync(sale));

        var oversellRequest = updateRequest with
        {
            Items = [new OrderItemRequest(sale.ProductId, 6m)]
        };
        var oversellResponse = await adminClient.PutAsJsonAsync(
            $"/api/orders/{order.Id}",
            oversellRequest);

        Assert.Equal(HttpStatusCode.Conflict, oversellResponse.StatusCode);
        Assert.Equal(4m, await factory.GetInventoryReservedQuantityAsync(sale));
        var persistedOrder = await adminClient.GetFromJsonAsync<OrderResponse>(
            $"/api/orders/{order.Id}");
        Assert.NotNull(persistedOrder);
        Assert.Equal(4m, Assert.Single(persistedOrder.Details).Quantity);
    }

    private static CreateOnlineOrderRequest CreateOnlineRequest(
        OnlineOrderSeed onlineOrder,
        decimal quantity) =>
        new(
            onlineOrder.ShippingAddressId,
            onlineOrder.ShippingMethodId,
            onlineOrder.WarehouseId,
            null,
            [new OrderItemRequest(onlineOrder.ProductId, quantity)],
            CheckoutRequestId: Guid.NewGuid());
}
