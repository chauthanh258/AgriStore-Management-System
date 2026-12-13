using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Auth;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;

namespace AgriStore.Api.Services;

public sealed class AuthService(
    IConfiguration configuration,
    ApplicationDbContext dbContext,
    UserManager<ApplicationUser> userManager,
    RoleManager<ApplicationRole> roleManager,
    SignInManager<ApplicationUser> signInManager) : IAuthService
{
    private const string CustomerRole = "Customer";
    private const string TokenTypeClaim = "token_type";
    private const string PortalClaim = "auth_portal";
    private const string AccessTokenType = "access";
    private const string RefreshTokenType = "refresh";

    public async Task<AuthServiceResult<RegisterResponse>> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var email = request.Email.Trim();
        var existingUser = await userManager.FindByEmailAsync(email);
        if (existingUser is not null)
        {
            return AuthServiceResult<RegisterResponse>.Failure(
                StatusCodes.Status409Conflict,
                "Email đã được sử dụng.");
        }

        if (!await roleManager.RoleExistsAsync(CustomerRole))
        {
            return AuthServiceResult<RegisterResponse>.Failure(
                StatusCodes.Status500InternalServerError,
                "Role Customer chưa được khởi tạo.");
        }

        var phone = request.PhoneNumber.Trim();
        var phoneExists = await dbContext.Customers
            .AnyAsync(customer => customer.Phone == phone, cancellationToken);
        if (phoneExists)
        {
            return AuthServiceResult<RegisterResponse>.Failure(
                StatusCodes.Status409Conflict,
                "Số điện thoại đã được sử dụng.");
        }

        var user = new ApplicationUser
        {
            UserName = email,
            Email = email,
            FullName = request.FullName.Trim(),
            PhoneNumber = phone,
            IsActive = true
        };

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);
        try
        {
            var createResult = await userManager.CreateAsync(user, request.Password);
            if (!createResult.Succeeded)
            {
                await transaction.RollbackAsync(cancellationToken);
                return AuthServiceResult<RegisterResponse>.Failure(
                    StatusCodes.Status400BadRequest,
                    createResult.Errors.Select(error => error.Description).ToArray());
            }

            var roleResult = await userManager.AddToRoleAsync(user, CustomerRole);
            if (!roleResult.Succeeded)
            {
                await transaction.RollbackAsync(cancellationToken);
                return AuthServiceResult<RegisterResponse>.Failure(
                    StatusCodes.Status500InternalServerError,
                    roleResult.Errors.Select(error => error.Description).ToArray());
            }

            dbContext.Customers.Add(new Customer
            {
                Id = Guid.NewGuid(),
                UserId = user.Id,
                FullName = user.FullName,
                Phone = phone,
                Email = email
            });
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (
            exception.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation
            })
        {
            await transaction.RollbackAsync(cancellationToken);
            return AuthServiceResult<RegisterResponse>.Failure(
                StatusCodes.Status409Conflict,
                "Email hoặc số điện thoại đã được sử dụng.");
        }

        return AuthServiceResult<RegisterResponse>.Created(new RegisterResponse(
            user.Id,
            user.Email!,
            user.FullName,
            [CustomerRole]));
    }

    public async Task<AuthServiceResult<AuthResponse>> LoginAsync(
        LoginRequest request,
        AuthPortal portal,
        CancellationToken cancellationToken)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive)
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Email hoặc mật khẩu không chính xác.");
        }

        var signInResult = await signInManager.CheckPasswordSignInAsync(user, request.Password, lockoutOnFailure: true);
        if (!signInResult.Succeeded)
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Email hoặc mật khẩu không chính xác.");
        }

        var roles = await userManager.GetRolesAsync(user);
        if (!IsAllowedInPortal(roles, portal))
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Email hoặc mật khẩu không chính xác.");
        }

        return await CreateTokenResultAsync(user, GetPortalRoles(roles, portal), portal);
    }

    public async Task<AuthServiceResult<PasswordResetResponse>> ChangePasswordAsync(
        Guid userId,
        ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null || !user.IsActive)
        {
            return AuthServiceResult<PasswordResetResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Tài khoản không tồn tại hoặc đã bị khóa.");
        }

        if (user.MustChangePassword &&
            string.Equals(request.CurrentPassword, request.NewPassword, StringComparison.Ordinal))
        {
            return AuthServiceResult<PasswordResetResponse>.Failure(
                StatusCodes.Status400BadRequest,
                "Mật khẩu mới phải khác mật khẩu tạm.");
        }

        var result = await userManager.ChangePasswordAsync(user, request.CurrentPassword, request.NewPassword);
        if (!result.Succeeded)
        {
            return AuthServiceResult<PasswordResetResponse>.Failure(
                StatusCodes.Status400BadRequest,
                result.Errors.Select(error => error.Description).ToArray());
        }

        if (user.MustChangePassword)
        {
            user.MustChangePassword = false;
            var updateResult = await userManager.UpdateAsync(user);
            if (!updateResult.Succeeded)
            {
                return AuthServiceResult<PasswordResetResponse>.Failure(
                    StatusCodes.Status500InternalServerError,
                    updateResult.Errors.Select(error => error.Description).ToArray());
            }
        }

        return AuthServiceResult<PasswordResetResponse>.Success(
            new PasswordResetResponse("Đổi mật khẩu thành công."));
    }

    public async Task<AuthServiceResult<PasswordResetResponse>> ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var response = new PasswordResetResponse(
            "Nếu email tồn tại, hệ thống đã tạo yêu cầu đặt lại mật khẩu.");
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive)
        {
            return AuthServiceResult<PasswordResetResponse>.Success(response);
        }

        var token = await userManager.GeneratePasswordResetTokenAsync(user);
        return AuthServiceResult<PasswordResetResponse>.Success(
            response with { ResetToken = token });
    }

    public async Task<AuthServiceResult<PasswordResetResponse>> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var user = await userManager.FindByEmailAsync(request.Email.Trim());
        if (user is null || !user.IsActive)
        {
            return AuthServiceResult<PasswordResetResponse>.Failure(
                StatusCodes.Status400BadRequest,
                "Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }

        var result = await userManager.ResetPasswordAsync(user, request.Token, request.NewPassword);
        if (!result.Succeeded)
        {
            return AuthServiceResult<PasswordResetResponse>.Failure(
                StatusCodes.Status400BadRequest,
                result.Errors.Select(error => error.Description).ToArray());
        }

        return AuthServiceResult<PasswordResetResponse>.Success(
            new PasswordResetResponse("Đặt lại mật khẩu thành công."));
    }

    public async Task<AuthServiceResult<AuthResponse>> RefreshAsync(
        string? refreshToken,
        AuthPortal portal,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        ClaimsPrincipal principal;
        try
        {
            principal = new JwtSecurityTokenHandler().ValidateToken(
                refreshToken,
                GetValidationParameters(),
                out _);
        }
        catch (Exception exception) when (
            exception is SecurityTokenException or ArgumentException)
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        if (principal.FindFirstValue(TokenTypeClaim) != RefreshTokenType ||
            principal.FindFirstValue(PortalClaim) != GetPortalName(portal) ||
            !Guid.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? principal.FindFirstValue(JwtRegisteredClaimNames.Sub), out var userId))
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        var user = await userManager.FindByIdAsync(userId.ToString());
        if (user is null || !user.IsActive)
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        var roles = await userManager.GetRolesAsync(user);
        if (!IsAllowedInPortal(roles, portal))
        {
            return AuthServiceResult<AuthResponse>.Failure(
                StatusCodes.Status401Unauthorized,
                "Refresh token không hợp lệ hoặc đã hết hạn.");
        }

        return await CreateTokenResultAsync(user, GetPortalRoles(roles, portal), portal);
    }

    private async Task<AuthServiceResult<AuthResponse>> CreateTokenResultAsync(
        ApplicationUser user,
        IList<string> roles,
        AuthPortal portal)
    {
        var now = DateTime.UtcNow;
        var accessLifetime = GetAccessTokenLifetime();
        var accessExpiresAt = now.Add(accessLifetime);
        var accessToken = CreateToken(user, roles, AccessTokenType, portal, accessExpiresAt);
        var refreshExpiresAt = now.Add(GetRefreshTokenLifetime());
        var refreshToken = CreateToken(user, roles, RefreshTokenType, portal, refreshExpiresAt);
        var warehouseName = user.WarehouseId.HasValue
            ? await dbContext.Warehouses
                .AsNoTracking()
                .Where(warehouse => warehouse.Id == user.WarehouseId.Value)
                .Select(warehouse => warehouse.Name)
                .SingleOrDefaultAsync()
            : null;

        return AuthServiceResult<AuthResponse>.Success(
            new AuthResponse(
                accessToken,
                new DateTimeOffset(accessExpiresAt, TimeSpan.Zero),
                user.Id,
                user.Email!,
                user.FullName,
                roles.ToArray(),
                user.MustChangePassword,
                user.WarehouseId,
                warehouseName),
            refreshToken);
    }

    private string CreateToken(
        ApplicationUser user,
        IEnumerable<string> roles,
        string tokenType,
        AuthPortal portal,
        DateTime expiresAt)
    {
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email!),
            new(ClaimTypes.Email, user.Email!),
            new(TokenTypeClaim, tokenType),
            new(PortalClaim, GetPortalName(portal)),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };
        claims.AddRange(roles.Select(role => new Claim(ClaimTypes.Role, role)));

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(GetJwtKey())),
            SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            issuer: configuration["Jwt:Issuer"],
            audience: configuration["Jwt:Audience"],
            claims: claims,
            notBefore: DateTime.UtcNow,
            expires: expiresAt,
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private static bool IsAllowedInPortal(IEnumerable<string> roles, AuthPortal portal) =>
        roles.Any(role => IsRoleAllowedInPortal(role, portal));

    private static string[] GetPortalRoles(IEnumerable<string> roles, AuthPortal portal) =>
        roles.Where(role => IsRoleAllowedInPortal(role, portal)).ToArray();

    private static bool IsRoleAllowedInPortal(string role, AuthPortal portal) =>
        portal switch
        {
            AuthPortal.User => role.Equals(CustomerRole, StringComparison.OrdinalIgnoreCase),
            AuthPortal.Admin => role.Equals("Admin", StringComparison.OrdinalIgnoreCase) ||
                                role.Equals("Manager", StringComparison.OrdinalIgnoreCase) ||
                                role.Equals("Staff", StringComparison.OrdinalIgnoreCase),
            _ => false
        };

    private static string GetPortalName(AuthPortal portal) =>
        portal == AuthPortal.Admin ? "admin" : "user";

    private TokenValidationParameters GetValidationParameters() => new()
    {
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(GetJwtKey())),
        ValidateIssuer = true,
        ValidIssuer = configuration["Jwt:Issuer"],
        ValidateAudience = true,
        ValidAudience = configuration["Jwt:Audience"],
        ValidateLifetime = true,
        ClockSkew = TimeSpan.Zero
    };

    private string GetJwtKey() => configuration["Jwt:Key"]
        ?? throw new InvalidOperationException("Jwt:Key chưa được cấu hình.");

    private TimeSpan GetAccessTokenLifetime() =>
        TimeSpan.FromMinutes(configuration.GetValue("Jwt:AccessTokenMinutes", 15));

    private TimeSpan GetRefreshTokenLifetime() =>
        TimeSpan.FromDays(configuration.GetValue("Jwt:RefreshTokenDays", 7));
}