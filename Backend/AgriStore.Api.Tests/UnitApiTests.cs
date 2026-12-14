using System.Net.Http.Json;
using AgriStore.Api.DTOs.Units;

namespace AgriStore.Api.Tests;

public sealed class UnitApiTests
{
    [Fact]
    public async Task ListUnits_AllowsAnonymousAccess()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateAnonymousClient();
        var catalog = await factory.SeedCatalogAsync();

        var result = await client.GetFromJsonAsync<UnitListResponse>("/api/units");

        Assert.NotNull(result);
        Assert.Contains(result.Items, unit => unit.Id == catalog.UnitId);
    }
}
