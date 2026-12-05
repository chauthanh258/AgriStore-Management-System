using System.Net;
using System.Net.Http.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.AuditLogs;
using AgriStore.Api.DTOs.Notifications;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace AgriStore.Api.Tests;

public sealed class NotificationAuditApiTests
{
    [Fact]
    public async Task OperationsRolesCanReadOwnNotificationsButCannotManageGlobalNotifications()
    {
        using var factory = new ApiTestFactory();
        using var adminClient = factory.CreateClient();

        foreach (var role in new[] { "Manager", "Staff" })
        {
            var userId = Guid.NewGuid();
            await SeedUserAsync(factory, userId);
            using var operationsClient = factory.CreateClientAs(userId, role);
            var createResponse = await adminClient.PostAsJsonAsync(
                "/api/notifications/admin",
                new CreateNotificationRequest
                {
                    UserId = userId,
                    Title = "Operational alert",
                    Content = "Review the pending operation.",
                    Type = "system"
                });
            Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
            var notification = await createResponse.Content.ReadFromJsonAsync<NotificationResponse>();
            Assert.NotNull(notification);

            var ownNotifications = await operationsClient.GetFromJsonAsync<NotificationListResponse>(
                "/api/notifications");
            Assert.NotNull(ownNotifications);
            Assert.Equal(notification.Id, Assert.Single(ownNotifications.Items).Id);

            var globalListResponse = await operationsClient.GetAsync("/api/notifications/admin");
            Assert.Equal(HttpStatusCode.Forbidden, globalListResponse.StatusCode);

            var readResponse = await operationsClient.PatchAsJsonAsync(
                $"/api/notifications/{notification.Id}/read",
                new NotificationReadRequest { IsRead = true });
            Assert.Equal(HttpStatusCode.NoContent, readResponse.StatusCode);
        }
    }

    [Fact]
    public async Task NotificationsAreScopedToOwner_AndAdminCanManageThem()
    {
        using var factory = new ApiTestFactory();
        var ownerId = Guid.NewGuid();
        var otherUserId = Guid.NewGuid();
        await SeedUserAsync(factory, ownerId);
        await SeedUserAsync(factory, otherUserId);
        using var adminClient = factory.CreateClient();
        using var ownerClient = factory.CreateClientAs(ownerId, "Customer");
        using var otherClient = factory.CreateClientAs(otherUserId, "Customer");

        var createResponse = await adminClient.PostAsJsonAsync(
            "/api/notifications/admin",
            new CreateNotificationRequest
            {
                UserId = ownerId,
                Title = "Order update",
                Content = "Your order is being prepared.",
                Type = "order_status"
            });

        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);
        var notification = await createResponse.Content.ReadFromJsonAsync<NotificationResponse>();
        Assert.NotNull(notification);
        Assert.Equal(ownerId, notification.UserId);

        var ownerList = await ownerClient.GetFromJsonAsync<NotificationListResponse>("/api/notifications");
        var otherList = await otherClient.GetFromJsonAsync<NotificationListResponse>("/api/notifications");
        Assert.NotNull(ownerList);
        Assert.NotNull(otherList);
        Assert.Equal(notification.Id, Assert.Single(ownerList.Items).Id);
        Assert.Empty(otherList.Items);

        var crossUserRead = await otherClient.PatchAsJsonAsync(
            $"/api/notifications/{notification.Id}/read",
            new NotificationReadRequest { IsRead = true });
        Assert.Equal(HttpStatusCode.NotFound, crossUserRead.StatusCode);

        var adminList = await adminClient.GetFromJsonAsync<NotificationListResponse>(
            $"/api/notifications/admin?userId={ownerId}");
        Assert.NotNull(adminList);
        Assert.Equal(notification.Id, Assert.Single(adminList.Items).Id);

        var auditLogsBeforeCustomerRead = await adminClient.GetFromJsonAsync<AuditLogListResponse>(
            "/api/audit-logs?tableName=Notifications");
        var ownerRead = await ownerClient.PatchAsJsonAsync(
            $"/api/notifications/{notification.Id}/read",
            new NotificationReadRequest { IsRead = true });
        var auditLogsAfterCustomerRead = await adminClient.GetFromJsonAsync<AuditLogListResponse>(
            "/api/audit-logs?tableName=Notifications");
        Assert.Equal(HttpStatusCode.NoContent, ownerRead.StatusCode);
        Assert.NotNull(auditLogsBeforeCustomerRead);
        Assert.NotNull(auditLogsAfterCustomerRead);
        Assert.Equal(auditLogsBeforeCustomerRead.TotalCount, auditLogsAfterCustomerRead.TotalCount);

        var updateResponse = await adminClient.PutAsJsonAsync(
            $"/api/notifications/admin/{notification.Id}",
            new UpdateNotificationRequest
            {
                UserId = otherUserId,
                Title = "Updated order update",
                Content = "Your order has shipped.",
                Type = "order_status",
                IsRead = false
            });
        Assert.Equal(HttpStatusCode.OK, updateResponse.StatusCode);

        ownerList = await ownerClient.GetFromJsonAsync<NotificationListResponse>("/api/notifications");
        otherList = await otherClient.GetFromJsonAsync<NotificationListResponse>("/api/notifications");
        Assert.NotNull(ownerList);
        Assert.NotNull(otherList);
        Assert.Empty(ownerList.Items);
        Assert.Equal(notification.Id, Assert.Single(otherList.Items).Id);

        var deleteResponse = await otherClient.DeleteAsync($"/api/notifications/{notification.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResponse.StatusCode);
    }

    [Fact]
    public async Task AuditLogsAreQueryableByAdmin_AndNotWritableThroughApi()
    {
        using var factory = new ApiTestFactory();
        var recipientId = Guid.NewGuid();
        await SeedUserAsync(factory, recipientId);
        using var adminClient = factory.CreateClient();
        using var staffClient = factory.CreateClientAs(Guid.NewGuid(), "Staff");

        var createResponse = await adminClient.PostAsJsonAsync(
            "/api/notifications/admin",
            new CreateNotificationRequest
            {
                UserId = recipientId,
                Title = "Audit target",
                Content = "This creates an audit entry.",
                Type = "system"
            });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);

        var logs = await adminClient.GetFromJsonAsync<AuditLogListResponse>(
            "/api/audit-logs?tableName=Notifications&action=Create");
        Assert.NotNull(logs);
        var log = Assert.Single(logs.Items);
        Assert.Equal("Notifications", log.TableName);
        Assert.Equal("Create", log.Action);
        Assert.Equal("API Test Admin", log.UserName);
        Assert.NotNull(log.NewValue);
        Assert.DoesNotContain("Password", log.NewValue, StringComparison.OrdinalIgnoreCase);

        var forbiddenResponse = await staffClient.GetAsync("/api/audit-logs");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenResponse.StatusCode);

        var writeResponse = await adminClient.DeleteAsync($"/api/audit-logs/{log.Id}");
        Assert.Equal(HttpStatusCode.NotFound, writeResponse.StatusCode);
    }

    private static async Task SeedUserAsync(ApiTestFactory factory, Guid userId)
    {
        using var scope = factory.Services.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        dbContext.Users.Add(new ApplicationUser
        {
            Id = userId,
            UserName = $"notify-{userId:N}",
            NormalizedUserName = $"NOTIFY-{userId:N}",
            Email = $"{userId:N}@example.test",
            NormalizedEmail = $"{userId:N}@EXAMPLE.TEST",
            FullName = "Notification Test User"
        });
        await dbContext.SaveChangesAsync();
    }
}
