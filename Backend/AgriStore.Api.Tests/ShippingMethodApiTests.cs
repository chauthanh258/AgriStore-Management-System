using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.ShippingMethods;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class ShippingMethodApiTests
{
    [Fact]
    public async Task ShippingMethods_CustomerGetsActiveOnly_AndCannotManage()
    {
        using var factory = new ApiTestFactory();
        using var manager = factory.CreateClient();
        var active = await CreateAsync(manager, ValidRequest("Express"));
        var inactive = await CreateAsync(manager, ValidRequest("Legacy") with { IsActive = false });

        using var customer = factory.CreateClientAs(Guid.NewGuid(), "Customer");
        var list = await customer.GetFromJsonAsync<ShippingMethodListResponse>("/api/shipping-methods?isActive=false");
        var inactiveDetails = await customer.GetAsync($"/api/shipping-methods/{inactive.Id}");
        var forbiddenCreate = await customer.PostAsJsonAsync(
            "/api/shipping-methods",
            ValidRequest("Customer option"));

        Assert.NotNull(list);
        Assert.Equal(active.Id, Assert.Single(list.Items).Id);
        Assert.Equal(HttpStatusCode.NotFound, inactiveDetails.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenCreate.StatusCode);
    }

    [Fact]
    public async Task ShippingMethods_CreateUpdateAndDelete_PreserveOrderForeignKeyBehavior()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();

        var createResponse = await client.PostAsJsonAsync(
            "/api/shipping-methods",
            ValidRequest("  Standard  "));
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<ShippingMethodResponse>();
        Assert.NotNull(created);
        Assert.Equal("Standard", created.Name);

        var updateResponse = await client.PutAsJsonAsync(
            $"/api/shipping-methods/{created.Id}",
            new UpdateShippingMethodRequest
            {
                Name = "Priority",
                Description = "  tracked  ",
                Fee = 15m,
                EstimatedDays = 2,
                IsActive = true
            });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<ShippingMethodResponse>();
        Assert.NotNull(updated);
        Assert.Equal("Priority", updated.Name);
        Assert.Equal("tracked", updated.Description);
        Assert.Equal(15m, updated.Fee);

        var deleteResponse = await client.DeleteAsync($"/api/shipping-methods/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDb = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.False(await verifyDb.ShippingMethods.AnyAsync(item => item.Id == created.Id));
        var shippingMethodForeignKey = verifyDb.Model.FindEntityType(typeof(Order))!
            .GetForeignKeys()
            .Single(foreignKey => foreignKey.Properties.Any(property =>
                property.Name == nameof(Order.ShippingMethodId)));
        Assert.Equal(DeleteBehavior.SetNull, shippingMethodForeignKey.DeleteBehavior);
    }

    [Fact]
    public async Task ShippingMethods_RejectInvalidValuesAndDuplicateNames()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();

        var invalid = await client.PostAsJsonAsync(
            "/api/shipping-methods",
            ValidRequest("Invalid") with { Fee = -1m, EstimatedDays = 0 });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var first = await client.PostAsJsonAsync("/api/shipping-methods", ValidRequest("Same name"));
        var duplicate = await client.PostAsJsonAsync("/api/shipping-methods", ValidRequest("Same name"));

        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, duplicate.StatusCode);
    }

    private static CreateShippingMethodRequest ValidRequest(string name) =>
        new()
        {
            Name = name,
            Description = "delivery",
            Fee = 10m,
            EstimatedDays = 3,
            IsActive = true
        };

    private static async Task<ShippingMethodResponse> CreateAsync(
        HttpClient client,
        CreateShippingMethodRequest request)
    {
        var response = await client.PostAsJsonAsync("/api/shipping-methods", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var result = await response.Content.ReadFromJsonAsync<ShippingMethodResponse>();
        Assert.NotNull(result);
        return result;
    }
}
