using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Auth;
using AgriStore.Api.DTOs.Users;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class AuthPortalApiTests
{
    [Fact]
    public async Task LoginEndpointsAcceptOnlyTheirPortalRoles_AndRefreshCookiesAreIsolated()
    {
        using var factory = new ApiTestFactory(useTestAuthentication: false);
        using var client = factory.CreateClient();
        var warehouseId = await factory.SeedWarehouseAsync();

        var userLoginWithAdmin = await client.PostAsJsonAsync(
            "/api/auth/user/login",
            new LoginRequest { Email = "admin@agristore.local", Password = "AgriStore123" });
        Assert.Equal(HttpStatusCode.Unauthorized, userLoginWithAdmin.StatusCode);

        var adminLoginWithCustomer = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "customer@agristore.local", Password = "AgriStore123" });
        Assert.Equal(HttpStatusCode.Unauthorized, adminLoginWithCustomer.StatusCode);

        var userLogin = await client.PostAsJsonAsync(
            "/api/auth/user/login",
            new LoginRequest { Email = "customer@agristore.local", Password = "AgriStore123" });
        Assert.Equal(HttpStatusCode.OK, userLogin.StatusCode);

        var adminLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "admin@agristore.local", Password = "AgriStore123" });
        Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/auth/user/refresh", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/auth/admin/refresh", null)).StatusCode);

        var userRefreshCookie = userLogin.Headers.GetValues("Set-Cookie").Single().Split(';')[0];
        using var crossPortalRefresh = new HttpRequestMessage(HttpMethod.Post, "/api/auth/admin/refresh");
        crossPortalRefresh.Headers.TryAddWithoutValidation("Cookie", userRefreshCookie);
        using var isolatedClient = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await isolatedClient.SendAsync(crossPortalRefresh)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/auth/admin/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/auth/admin/refresh", null)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/auth/user/refresh", null)).StatusCode);

        using var scope = factory.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var customer = await userManager.FindByEmailAsync("customer@agristore.local");
        Assert.NotNull(customer);
        Assert.True((await userManager.AddToRoleAsync(customer, "Staff")).Succeeded);

        var customerPortalLogin = await client.PostAsJsonAsync(
            "/api/auth/user/login",
            new LoginRequest { Email = "customer@agristore.local", Password = "AgriStore123" });
        var customerPortalSession = await customerPortalLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(customerPortalSession);
        Assert.Equal(new[] { "Customer" }, customerPortalSession.Roles);

        var adminPortalLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "customer@agristore.local", Password = "AgriStore123" });
        var adminPortalSession = await adminPortalLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(adminPortalSession);
        Assert.Equal(new[] { "Staff" }, adminPortalSession.Roles);
    }

    [Fact]
    public async Task CreatedStaffMustChangeTemporaryPasswordBeforeUsingOtherApis()
    {
        using var factory = new ApiTestFactory(useTestAuthentication: false);
        using var client = factory.CreateClient();
        var warehouseId = await factory.SeedWarehouseAsync();
        var adminLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "admin@agristore.local", Password = "AgriStore123" });
        var adminSession = await adminLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(adminSession);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", adminSession.AccessToken);

        var createdResponse = await client.PostAsJsonAsync(
            "/api/users/staff",
            new CreateStaffAccountRequest
            {
                FullName = "Test Staff",
                Email = $"staff-{Guid.NewGuid():N}@example.test",
                WarehouseId = warehouseId,
                Role = "Staff"
            });
        Assert.Equal(HttpStatusCode.Created, createdResponse.StatusCode);
        var created = await createdResponse.Content.ReadFromJsonAsync<StaffAccountCreatedResponse>();
        Assert.NotNull(created);
        Assert.NotEmpty(created.TemporaryPassword);
        Assert.Equal(warehouseId, created.User.WarehouseId);

        var managerAccountResponse = await client.PostAsJsonAsync(
            "/api/users/staff",
            new CreateStaffAccountRequest
            {
                FullName = "Test Manager",
                Email = $"manager-{Guid.NewGuid():N}@example.test",
                WarehouseId = warehouseId,
                Role = "Manager"
            });
        Assert.Equal(HttpStatusCode.Created, managerAccountResponse.StatusCode);

        client.DefaultRequestHeaders.Authorization = null;
        var staffLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest
            {
                Email = created.User.Email!,
                Password = created.TemporaryPassword
            });
        Assert.Equal(HttpStatusCode.OK, staffLogin.StatusCode);
        var staffSession = await staffLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(staffSession);
        Assert.True(staffSession.MustChangePassword);
        Assert.Equal(warehouseId, staffSession.WarehouseId);

        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", staffSession.AccessToken);
        var blockedRequest = await client.GetAsync("/api/users?page=1&pageSize=10");
        Assert.Equal(HttpStatusCode.Unauthorized, blockedRequest.StatusCode);

        var rejectedTemporaryPasswordReuse = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new ChangePasswordRequest
            {
                CurrentPassword = created.TemporaryPassword,
                NewPassword = created.TemporaryPassword
            });
        Assert.Equal(HttpStatusCode.BadRequest, rejectedTemporaryPasswordReuse.StatusCode);

        var passwordChange = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new ChangePasswordRequest
            {
                CurrentPassword = created.TemporaryPassword,
                NewPassword = "ChangedSecurePassword123"
            });
        Assert.Equal(HttpStatusCode.OK, passwordChange.StatusCode);

        var subsequentPasswordChange = await client.PostAsJsonAsync(
            "/api/auth/change-password",
            new ChangePasswordRequest
            {
                CurrentPassword = "ChangedSecurePassword123",
                NewPassword = "ChangedAgainSecure123"
            });
        Assert.Equal(HttpStatusCode.OK, subsequentPasswordChange.StatusCode);
    }

    [Fact]
    public async Task AdminCannotCreateStaffForInactiveOrMissingWarehouse()
    {
        using var factory = new ApiTestFactory(useTestAuthentication: false);
        using var client = factory.CreateClient();
        var adminLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "admin@agristore.local", Password = "AgriStore123" });
        var adminSession = await adminLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(adminSession);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", adminSession.AccessToken);

        var response = await client.PostAsJsonAsync(
            "/api/users/staff",
            new CreateStaffAccountRequest
            {
                FullName = "Invalid Warehouse Staff",
                Email = $"invalid-warehouse-{Guid.NewGuid():N}@example.test",
                WarehouseId = Guid.NewGuid(),
                Role = "Staff"
            });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task ManagerCannotCreateAnotherManagerAccount()
    {
        using var factory = new ApiTestFactory(useTestAuthentication: false);
        using var client = factory.CreateClient();
        var managerLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "manager@agristore.local", Password = "AgriStore123" });
        var managerSession = await managerLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(managerSession);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", managerSession.AccessToken);

        var response = await client.PostAsJsonAsync(
            "/api/users/staff",
            new CreateStaffAccountRequest
            {
                FullName = "Elevated Staff",
                Email = $"manager-{Guid.NewGuid():N}@example.test",
                WarehouseId = Guid.Empty,
                Role = "Manager"
            });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task ManagerCannotUpdateOrDeleteAdminAccount()
    {
        using var factory = new ApiTestFactory(useTestAuthentication: false);
        using var client = factory.CreateClient();
        var managerLogin = await client.PostAsJsonAsync(
            "/api/auth/admin/login",
            new LoginRequest { Email = "manager@agristore.local", Password = "AgriStore123" });
        var managerSession = await managerLogin.Content.ReadFromJsonAsync<AuthResponse>();
        Assert.NotNull(managerSession);
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", managerSession.AccessToken);

        ApplicationUser? admin;
        using (var scope = factory.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            admin = await userManager.FindByEmailAsync("admin@agristore.local");
        }

        Assert.NotNull(admin);
        var updateResponse = await client.PutAsJsonAsync(
            $"/api/users/{admin.Id}",
            new UpdateUserRequest
            {
                FullName = "Changed by manager",
                Email = admin.Email!
            });
        var deleteResponse = await client.DeleteAsync($"/api/users/{admin.Id}");

        Assert.Equal(HttpStatusCode.Forbidden, updateResponse.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, deleteResponse.StatusCode);

        using var verifyScope = factory.Services.CreateScope();
        var verifyUserManager = verifyScope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var unchangedAdmin = await verifyUserManager.FindByIdAsync(admin.Id.ToString());
        Assert.NotNull(unchangedAdmin);
        Assert.Equal(admin.FullName, unchangedAdmin.FullName);
    }

    [Fact]
    public async Task StaffCannotCreateStaffAccounts()
    {
        using var factory = new ApiTestFactory();
        using var staffClient = factory.CreateClientAs(
            Guid.Parse(TestAuthHandler.StaffUserId),
            "Staff");

        var response = await staffClient.PostAsJsonAsync(
            "/api/users/staff",
            new CreateStaffAccountRequest
            {
                FullName = "Unauthorized Staff",
                Email = $"unauthorized-{Guid.NewGuid():N}@example.test",
                WarehouseId = Guid.Empty,
                Role = "Staff"
            });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task AdminCanDeleteAnotherUserAccount()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();
        var userId = Guid.NewGuid();

        using (var scope = factory.Services.CreateScope())
        {
            var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
            var createResult = await userManager.CreateAsync(new ApplicationUser
            {
                Id = userId,
                UserName = $"delete-{userId:N}@example.test",
                Email = $"delete-{userId:N}@example.test",
                FullName = "User to delete"
            }, "ValidPassword123!");
            Assert.True(createResult.Succeeded);
        }

        var response = await client.DeleteAsync($"/api/users/{userId}");

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        using var verifyScope = factory.Services.CreateScope();
        var verifyUserManager = verifyScope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        Assert.Null(await verifyUserManager.FindByIdAsync(userId.ToString()));
    }

    [Fact]
    public async Task UserCannotDeleteTheirOwnAccount()
    {
        using var factory = new ApiTestFactory();
        using var client = factory.CreateClient();

        var response = await client.DeleteAsync($"/api/users/{ApiTestFactory.TestAdminUserId}");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        using var scope = factory.Services.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        Assert.NotNull(await userManager.FindByIdAsync(ApiTestFactory.TestAdminUserId.ToString()));
    }
}
