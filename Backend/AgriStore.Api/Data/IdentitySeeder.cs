using AgriStore.Api.Domain.Entities;
using AgriStore.Api.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Data;

public static class IdentitySeeder
{
    private const string SamplePassword = "AgriStore123";

    private static readonly IReadOnlyCollection<(string Name, string Description)> Roles =
    [
        ("Admin", "Quản trị viên hệ thống"),
        ("Manager", "Quản lý cửa hàng"),
        ("Staff", "Nhân viên bán hàng hoặc kho"),
        ("Customer", "Khách hàng")
    ];

    public static async Task SeedRolesAsync(IServiceProvider services)
    {
        var roleManager = services.GetRequiredService<RoleManager<ApplicationRole>>();
        var userManager = services.GetRequiredService<UserManager<ApplicationUser>>();
        var dbContext = services.GetRequiredService<ApplicationDbContext>();
        var createdRoles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var permission in PermissionCatalog.All)
        {
            var existingPermission = await dbContext.Permissions.FindAsync([permission.Code]);
            if (existingPermission is null)
            {
                dbContext.Permissions.Add(permission);
            }
            else
            {
                existingPermission.Name = permission.Name;
                existingPermission.Description = permission.Description;
                existingPermission.Module = permission.Module;
                existingPermission.Action = permission.Action;
            }
        }

        await dbContext.SaveChangesAsync();

        foreach (var (name, description) in Roles)
        {
            if (await roleManager.RoleExistsAsync(name))
            {
                continue;
            }

            var result = await roleManager.CreateAsync(new ApplicationRole
            {
                Name = name,
                NormalizedName = name.ToUpperInvariant(),
                Description = description
            });

            if (!result.Succeeded)
            {
                var errors = string.Join(", ", result.Errors.Select(error => error.Description));
                throw new InvalidOperationException($"Không thể tạo role '{name}': {errors}");
            }

            createdRoles.Add(name);
        }

        foreach (var roleName in createdRoles)
        {
            if (!PermissionCatalog.DefaultRolePermissions.TryGetValue(roleName, out var permissionCodes))
            {
                continue;
            }

            var role = await roleManager.FindByNameAsync(roleName)
                ?? throw new InvalidOperationException($"Không tìm thấy role '{roleName}' sau khi tạo.");
            dbContext.RolePermissions.AddRange(permissionCodes.Select(permissionCode =>
                new RolePermission { RoleId = role.Id, PermissionCode = permissionCode }));
        }
        await dbContext.SaveChangesAsync();

        var sampleUsers = new[]
        {
            (Id: new Guid("11000000-0000-0000-0000-000000000001"), UserName: "admin", Email: "admin@agristore.local", FullName: "AgriStore Admin", Role: "Admin"),
            (Id: new Guid("11000000-0000-0000-0000-000000000002"), UserName: "manager", Email: "manager@agristore.local", FullName: "AgriStore Manager", Role: "Manager"),
            (Id: new Guid("11000000-0000-0000-0000-000000000003"), UserName: "staff", Email: "staff@agristore.local", FullName: "AgriStore Staff", Role: "Staff"),
            (Id: new Guid("11000000-0000-0000-0000-000000000004"), UserName: "customer", Email: "customer@agristore.local", FullName: "AgriStore Customer", Role: "Customer")
        };

        foreach (var sampleUser in sampleUsers)
        {
            var user = await userManager.FindByEmailAsync(sampleUser.Email);
            if (user is null)
            {
                user = new ApplicationUser
                {
                    Id = sampleUser.Id,
                    UserName = sampleUser.UserName,
                    NormalizedUserName = sampleUser.UserName.ToUpperInvariant(),
                    Email = sampleUser.Email,
                    NormalizedEmail = sampleUser.Email.ToUpperInvariant(),
                    EmailConfirmed = true,
                    FullName = sampleUser.FullName,
                    IsActive = true,
                    SecurityStamp = $"seed-{sampleUser.UserName}",
                    ConcurrencyStamp = $"seed-{sampleUser.UserName}",
                    CreatedAt = DateTime.UtcNow
                };

                var createResult = await userManager.CreateAsync(user, SamplePassword);
                if (!createResult.Succeeded)
                {
                    var errors = string.Join(", ", createResult.Errors.Select(error => error.Description));
                    throw new InvalidOperationException($"Không thể tạo user mẫu '{sampleUser.Email}': {errors}");
                }
            }

            if (!await userManager.IsInRoleAsync(user, sampleUser.Role))
            {
                var roleResult = await userManager.AddToRoleAsync(user, sampleUser.Role);
                if (!roleResult.Succeeded)
                {
                    var errors = string.Join(", ", roleResult.Errors.Select(error => error.Description));
                    throw new InvalidOperationException($"Không thể gán role '{sampleUser.Role}' cho '{sampleUser.Email}': {errors}");
                }
            }
        }

        var defaultWarehouseId = await dbContext.Warehouses
            .AsNoTracking()
            .Where(warehouse => warehouse.IsActive)
            .OrderByDescending(warehouse => warehouse.IsDefault)
            .ThenBy(warehouse => warehouse.Name)
            .ThenBy(warehouse => warehouse.Id)
            .Select(warehouse => (Guid?)warehouse.Id)
            .FirstOrDefaultAsync();
        if (defaultWarehouseId.HasValue)
        {
            var staffIds = sampleUsers
                .Where(user => user.Role is "Manager" or "Staff")
                .Select(user => user.Id)
                .ToArray();
            var staffUsers = await dbContext.Users
                .Where(user => staffIds.Contains(user.Id) && user.WarehouseId == null)
                .ToListAsync();
            foreach (var staffUser in staffUsers)
            {
                staffUser.WarehouseId = defaultWarehouseId;
            }
            await dbContext.SaveChangesAsync();
        }

        var customerUser = await userManager.FindByEmailAsync("customer@agristore.local");
        var sampleCustomer = await dbContext.Customers.SingleOrDefaultAsync(customer => customer.Phone == "0900000003");
        if (customerUser is not null && sampleCustomer is not null && sampleCustomer.UserId != customerUser.Id)
        {
            sampleCustomer.UserId = customerUser.Id;
        }

        if (customerUser is not null &&
            !await dbContext.Notifications.AnyAsync(notification => notification.Id == new Guid("f0000000-0000-0000-0000-000000000002")))
        {
            dbContext.Notifications.Add(new Notification
            {
                Id = new Guid("f0000000-0000-0000-0000-000000000002"),
                UserId = customerUser.Id,
                Title = "Chào mừng đến với AgriStore",
                Content = "Cảm ơn bạn đã sử dụng AgriStore.",
                Type = "Welcome",
                CreatedAt = DateTime.UtcNow
            });
        }

        await dbContext.SaveChangesAsync();
    }
}
