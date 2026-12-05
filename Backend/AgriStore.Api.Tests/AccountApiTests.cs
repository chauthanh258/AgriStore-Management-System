using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Customers;
using AgriStore.Api.DTOs.Orders;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class AccountApiTests
{
    [Fact]
    public async Task CustomerCanUpdateOwnProfileAndOnlyReadTheirOwnOrders()
    {
        using var factory = new ApiTestFactory();
        var userId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var customerId = Guid.NewGuid();
        var otherCustomerId = Guid.NewGuid();

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            dbContext.Users.AddRange(
                CreateUser(userId, "First Customer"),
                CreateUser(otherUserId, "Other Customer"));
            dbContext.Customers.AddRange(
                new Customer
                {
                    Id = customerId,
                    UserId = userId,
                    FullName = "First Customer",
                    Phone = "0900000001",
                    Email = "first@example.test"
                },
                new Customer
                {
                    Id = otherCustomerId,
                    UserId = otherUserId,
                    FullName = "Other Customer",
                    Phone = "0900000002",
                    Email = "other@example.test"
                });
            dbContext.Orders.AddRange(
                new Order
                {
                    Id = Guid.NewGuid(),
                    Code = "OWN-ORDER",
                    UserId = userId,
                    CustomerId = customerId,
                    Status = "Pending",
                    OrderDate = DateTime.UtcNow,
                    TotalAmount = 250m
                },
                new Order
                {
                    Id = Guid.NewGuid(),
                    Code = "OTHER-ORDER",
                    UserId = otherUserId,
                    CustomerId = otherCustomerId,
                    Status = "Pending",
                    OrderDate = DateTime.UtcNow,
                    TotalAmount = 500m
                });
            await dbContext.SaveChangesAsync();
        }

        using var client = factory.CreateClientAs(userId, "Customer");
        var profileResponse = await client.GetAsync("/api/account/profile");
        Assert.Equal(HttpStatusCode.OK, profileResponse.StatusCode);

        var updateResponse = await client.PutAsJsonAsync(
            "/api/account/profile",
            new UpdateAccountProfileRequest(
                "Updated Customer",
                "0900000003",
                "Nam",
                new DateTime(1994, 8, 15, 0, 0, 0, DateTimeKind.Utc),
                "No allergies"));
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updatedProfile = await updateResponse.Content.ReadFromJsonAsync<CustomerResponse>();
        Assert.NotNull(updatedProfile);
        Assert.Equal("Updated Customer", updatedProfile.FullName);
        Assert.Equal("0900000003", updatedProfile.Phone);
        Assert.Equal("first@example.test", updatedProfile.Email);

        var orders = await client.GetFromJsonAsync<OrderListResponse>(
            "/api/account/orders?page=1&pageSize=10");
        Assert.NotNull(orders);
        Assert.Equal(1, orders.TotalCount);
        Assert.Equal("OWN-ORDER", Assert.Single(orders.Items).Code);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDbContext = verifyScope.ServiceProvider
            .GetRequiredService<ApplicationDbContext>();
        var updatedUser = await verifyDbContext.Users.FindAsync(userId);
        Assert.NotNull(updatedUser);
        Assert.Equal("Updated Customer", updatedUser.FullName);
        Assert.Equal("0900000003", updatedUser.PhoneNumber);
    }

    [Fact]
    public async Task CustomerCannotChangeAnotherCustomersAddress_AndDeletingDefaultPromotesNextAddress()
    {
        using var factory = new ApiTestFactory();
        var userId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        var customerId = Guid.NewGuid();
        var otherCustomerId = Guid.NewGuid();
        var defaultAddressId = Guid.NewGuid();
        var nextAddressId = Guid.NewGuid();
        var otherAddressId = Guid.NewGuid();

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            dbContext.Users.AddRange(
                CreateUser(userId, "First Customer"),
                CreateUser(otherUserId, "Other Customer"));
            dbContext.Customers.AddRange(
                new Customer
                {
                    Id = customerId,
                    UserId = userId,
                    FullName = "First Customer",
                    Phone = "0900000011"
                },
                new Customer
                {
                    Id = otherCustomerId,
                    UserId = otherUserId,
                    FullName = "Other Customer",
                    Phone = "0900000012"
                });
            dbContext.Addresses.AddRange(
                CreateAddress(defaultAddressId, customerId, "Default receiver", true),
                CreateAddress(nextAddressId, customerId, "Next receiver", false),
                CreateAddress(otherAddressId, otherCustomerId, "Other receiver", true));
            await dbContext.SaveChangesAsync();
        }

        using var client = factory.CreateClientAs(userId, "Customer");
        var addresses = await client.GetFromJsonAsync<AddressResponse[]>("/api/account/addresses");
        Assert.NotNull(addresses);
        Assert.Equal(2, addresses.Length);
        Assert.DoesNotContain(addresses, address => address.Id == otherAddressId);

        var updateOtherAddress = await client.PutAsJsonAsync(
            $"/api/account/addresses/{otherAddressId}",
            new UpdateAddressRequest(
                "Changed receiver",
                "0900000013",
                "Province",
                "District",
                "Ward",
                "Changed address"));
        var deleteOtherAddress = await client.DeleteAsync(
            $"/api/account/addresses/{otherAddressId}");
        Assert.Equal(HttpStatusCode.NotFound, updateOtherAddress.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, deleteOtherAddress.StatusCode);

        var deleteDefaultAddress = await client.DeleteAsync(
            $"/api/account/addresses/{defaultAddressId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteDefaultAddress.StatusCode);
        var remainingAddresses = await client.GetFromJsonAsync<AddressResponse[]>(
            "/api/account/addresses");
        Assert.NotNull(remainingAddresses);
        var remainingAddress = Assert.Single(remainingAddresses);
        Assert.Equal(nextAddressId, remainingAddress.Id);
        Assert.True(remainingAddress.IsDefault);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDbContext = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        Assert.NotNull(await verifyDbContext.Addresses.FindAsync(otherAddressId));
    }

    [Fact]
    public async Task NonCustomerCannotAccessCustomerAccountEndpoints()
    {
        using var factory = new ApiTestFactory();
        using var adminClient = factory.CreateClient();

        var profileResponse = await adminClient.GetAsync("/api/account/profile");
        var ordersResponse = await adminClient.GetAsync("/api/account/orders");

        Assert.Equal(HttpStatusCode.Forbidden, profileResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, ordersResponse.StatusCode);
    }

    private static ApplicationUser CreateUser(Guid userId, string fullName)
    {
        var email = $"{userId:N}@example.test";
        return new ApplicationUser
        {
            Id = userId,
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            FullName = fullName,
            PhoneNumber = "0900000000"
        };
    }

    private static Address CreateAddress(
        Guid addressId,
        Guid customerId,
        string receiverName,
        bool isDefault)
    {
        return new Address
        {
            Id = addressId,
            CustomerId = customerId,
            ReceiverName = receiverName,
            Phone = "0900000010",
            Province = "Province",
            District = "District",
            Ward = "Ward",
            DetailAddress = "Street 1",
            IsDefault = isDefault
        };
    }
}
