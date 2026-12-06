using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.DTOs.Customers;

namespace AgriStore.Api.Tests;

public sealed class CustomerAdminApiTests
{
    [Fact]
    public async Task AdminCanCreateSearchUpdateAndDeleteCustomer()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();

        var createResponse = await client.PostAsJsonAsync(
            "/api/customers",
            new CreateCustomerRequest(
                "Nguyễn An",
                "0901234567",
                "an@example.test",
                null,
                null,
                "Khách hàng mới",
                "VIP"));
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var created = await createResponse.Content.ReadFromJsonAsync<CustomerResponse>();
        Assert.NotNull(created);
        Assert.Equal("VIP", created.Segment);

        var list = await client.GetFromJsonAsync<CustomerListResponse>(
            "/api/customers?page=1&pageSize=10&search=0901234567");
        Assert.NotNull(list);
        Assert.Equal(1, list.TotalCount);

        var updateResponse = await client.PutAsJsonAsync(
            $"/api/customers/{created.Id}",
            new UpdateCustomerRequest(
                "Nguyễn An Mới",
                "0901234567",
                "an-new@example.test",
                "Other",
                null,
                "Đã cập nhật",
                "Retail"));
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);
        var updated = await updateResponse.Content.ReadFromJsonAsync<CustomerResponse>();
        Assert.NotNull(updated);
        Assert.Equal("Nguyễn An Mới", updated.FullName);
        Assert.Equal("Retail", updated.Segment);

        var deleteResponse = await client.DeleteAsync($"/api/customers/{created.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
    }

    [Fact]
    public async Task AdminCanAdjustPointsWithReason_AndCannotCreateNegativeBalance()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var createResponse = await client.PostAsJsonAsync(
            "/api/customers",
            new CreateCustomerRequest(
                "Nguyễn Điểm",
                "0901234568",
                null,
                null,
                null,
                null,
                "VIP"));
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var customer = await createResponse.Content.ReadFromJsonAsync<CustomerResponse>();
        Assert.NotNull(customer);
        Assert.Equal("VIP", customer.Segment);

        var addResponse = await client.PostAsJsonAsync(
            $"/api/customers/{customer.Id}/loyalty-points",
            new AdjustLoyaltyPointsRequest(100, "Thưởng sinh nhật"));
        Assert.Equal(HttpStatusCode.Created, addResponse.StatusCode);
        Assert.NotNull(addResponse.Headers.Location);
        var createdAdjustment = await addResponse.Content.ReadFromJsonAsync<LoyaltyPointTransactionResponse>();
        Assert.NotNull(createdAdjustment);
        var singleAdjustment = await client.GetFromJsonAsync<LoyaltyPointTransactionResponse>(
            addResponse.Headers.Location);
        Assert.NotNull(singleAdjustment);
        Assert.Equal(createdAdjustment.Id, singleAdjustment.Id);

        var deductResponse = await client.PostAsJsonAsync(
            $"/api/customers/{customer.Id}/loyalty-points",
            new AdjustLoyaltyPointsRequest(-50, "Đổi quà"));
        Assert.Equal(HttpStatusCode.Created, deductResponse.StatusCode);

        var invalidDeduction = await client.PostAsJsonAsync(
            $"/api/customers/{customer.Id}/loyalty-points",
            new AdjustLoyaltyPointsRequest(-51, "Điểm không đủ"));
        Assert.Equal(HttpStatusCode.Conflict, invalidDeduction.StatusCode);

        var updatedCustomer = await client.GetFromJsonAsync<CustomerResponse>(
            $"/api/customers/{customer.Id}");
        Assert.NotNull(updatedCustomer);
        Assert.Equal(50, updatedCustomer.LoyaltyPoints);

        var history = await client.GetFromJsonAsync<LoyaltyPointTransactionListResponse>(
            $"/api/customers/{customer.Id}/loyalty-points?page=1&pageSize=10");
        Assert.NotNull(history);
        Assert.Equal(2, history.TotalCount);
        Assert.Equal(-50, history.Items.First().ChangePoints);
        Assert.Equal(50, history.Items.First().BalanceAfter);
    }

    [Fact]
    public async Task LoyaltyPointAdjustmentRequiresANonEmptyReason()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var createResponse = await client.PostAsJsonAsync(
            "/api/customers",
            new CreateCustomerRequest("Nguyễn Lý Do", "0901234569", null, null, null, null));
        var customer = await createResponse.Content.ReadFromJsonAsync<CustomerResponse>();
        Assert.NotNull(customer);

        var response = await client.PostAsJsonAsync(
            $"/api/customers/{customer.Id}/loyalty-points",
            new { changePoints = 10, reason = " " });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var unchanged = await client.GetFromJsonAsync<CustomerResponse>(
            $"/api/customers/{customer.Id}");
        Assert.NotNull(unchanged);
        Assert.Equal(0, unchanged.LoyaltyPoints);
    }
}
