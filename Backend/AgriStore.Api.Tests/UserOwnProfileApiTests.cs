using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Users;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class UserOwnProfileApiTests
{
    [Fact]
    public async Task StaffCanUpdateOwnProfileWithoutChangingRolesOrOtherUsers()
    {
        using var factory = new ApiTestFactory();
        var staffId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        using var staffClient = factory.CreateClientAs(staffId, "Staff");

        using (var scope = factory.Services.CreateScope())
        {
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var staffRole = new ApplicationRole
            {
                Id = Guid.NewGuid(),
                Name = "Staff",
                NormalizedName = "STAFF"
            };
            dbContext.Roles.Add(staffRole);
            dbContext.Users.AddRange(
                CreateUser(staffId, "Staff", "staff@example.test"),
                CreateUser(otherUserId, "Other User", "other@example.test"));
            dbContext.UserRoles.Add(new ApplicationUserRole
            {
                UserId = staffId,
                RoleId = staffRole.Id
            });
            await dbContext.SaveChangesAsync();
        }

        var ownProfile = await staffClient.GetFromJsonAsync<UserResponse>("/api/users/me");
        Assert.NotNull(ownProfile);
        Assert.Equal(staffId, ownProfile.Id);
        Assert.Contains("Staff", ownProfile.Roles);

        var updateResponse = await staffClient.PutAsJsonAsync(
            "/api/users/me",
            new UpdateOwnProfileRequest
            {
                FullName = "Updated Staff",
                Email = "updated-staff@example.test",
                PhoneNumber = "0901234567"
            });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);

        var updatedProfile = await updateResponse.Content.ReadFromJsonAsync<UserResponse>();
        Assert.NotNull(updatedProfile);
        Assert.Equal("Updated Staff", updatedProfile.FullName);
        Assert.Equal("updated-staff@example.test", updatedProfile.Email);
        Assert.Equal("0901234567", updatedProfile.PhoneNumber);
        Assert.Equal(new[] { "Staff" }, updatedProfile.Roles);

        using var verifyScope = factory.Services.CreateScope();
        var verifyDbContext = verifyScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var unchangedUser = await verifyDbContext.Users.FindAsync(otherUserId);
        Assert.NotNull(unchangedUser);
        Assert.Equal("Other User", unchangedUser.FullName);
        Assert.Equal("other@example.test", unchangedUser.Email);
    }

    [Fact]
    public async Task CustomerCannotUseStaffOwnProfileEndpoints()
    {
        using var factory = new ApiTestFactory();
        using var customerClient = factory.CreateClientAs(Guid.NewGuid(), "Customer");

        var getResponse = await customerClient.GetAsync("/api/users/me");
        var updateResponse = await customerClient.PutAsJsonAsync(
            "/api/users/me",
            new UpdateOwnProfileRequest
            {
                FullName = "Customer",
                Email = "customer@example.test"
            });

        Assert.Equal(HttpStatusCode.Forbidden, getResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, updateResponse.StatusCode);
    }

    private static ApplicationUser CreateUser(Guid id, string fullName, string email)
    {
        return new ApplicationUser
        {
            Id = id,
            UserName = email,
            NormalizedUserName = email.ToUpperInvariant(),
            Email = email,
            NormalizedEmail = email.ToUpperInvariant(),
            FullName = fullName,
            IsActive = true
        };
    }
}
