using AgriStore.Api.DTOs.Auth;
using System.Security.Claims;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Route("api/auth")]
public sealed class AuthController(
    IAuthService authService,
    IConfiguration configuration) : ControllerBase
{
    [HttpPost("register")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(RegisterResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<RegisterResponse>> Register(
        RegisterRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.RegisterAsync(request, cancellationToken);
        return result.Succeeded ? StatusCode(result.StatusCode, result.Value) : Problem(result);
    }

    [HttpPost("user/login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public Task<ActionResult<AuthResponse>> LoginUser(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        return LoginAsync(request, AuthPortal.User, cancellationToken);
    }

    [HttpPost("admin/login")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public Task<ActionResult<AuthResponse>> LoginAdmin(
        LoginRequest request,
        CancellationToken cancellationToken)
    {
        return LoginAsync(request, AuthPortal.Admin, cancellationToken);
    }

    [HttpPost("user/refresh")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public Task<ActionResult<AuthResponse>> RefreshUser(CancellationToken cancellationToken) =>
        RefreshAsync(AuthPortal.User, cancellationToken);

    [HttpPost("admin/refresh")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(AuthResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public Task<ActionResult<AuthResponse>> RefreshAdmin(CancellationToken cancellationToken) =>
        RefreshAsync(AuthPortal.Admin, cancellationToken);

    [HttpPost("user/logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult LogoutUser() => Logout(AuthPortal.User);

    [HttpPost("admin/logout")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public IActionResult LogoutAdmin() => Logout(AuthPortal.Admin);

    private async Task<ActionResult<AuthResponse>> LoginAsync(
        LoginRequest request,
        AuthPortal portal,
        CancellationToken cancellationToken)
    {
        var result = await authService.LoginAsync(request, portal, cancellationToken);
        if (!result.Succeeded)
        {
            return Problem(result);
        }

        SetRefreshCookie(result.RefreshToken!, portal);
        return Ok(result.Value);
    }

    private async Task<ActionResult<AuthResponse>> RefreshAsync(
        AuthPortal portal,
        CancellationToken cancellationToken)
    {
        Request.Cookies.TryGetValue(GetRefreshCookieName(portal), out var refreshToken);
        var result = await authService.RefreshAsync(refreshToken, portal, cancellationToken);
        if (!result.Succeeded)
        {
            return Problem(result);
        }

        SetRefreshCookie(result.RefreshToken!, portal);
        return Ok(result.Value);
    }

    private IActionResult Logout(AuthPortal portal)
    {
        Response.Cookies.Delete(
            GetRefreshCookieName(portal),
            GetCookieOptions(GetCookiePath(portal)));
        return NoContent();
    }

    [HttpPost("change-password")]
    [Authorize]
    [ProducesResponseType(typeof(PasswordResetResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PasswordResetResponse>> ChangePassword(
        ChangePasswordRequest request,
        CancellationToken cancellationToken)
    {
        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        if (!Guid.TryParse(userIdValue, out var userId))
        {
            return Unauthorized();
        }

        var result = await authService.ChangePasswordAsync(userId, request, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    [HttpPost("forgot-password")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PasswordResetResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<PasswordResetResponse>> ForgotPassword(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.ForgotPasswordAsync(request, cancellationToken);
        return Ok(result.Value);
    }

    [HttpPost("reset-password")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PasswordResetResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<PasswordResetResponse>> ResetPassword(
        ResetPasswordRequest request,
        CancellationToken cancellationToken)
    {
        var result = await authService.ResetPasswordAsync(request, cancellationToken);
        return result.Succeeded ? Ok(result.Value) : Problem(result);
    }

    private void SetRefreshCookie(string refreshToken, AuthPortal portal)
    {
        Response.Cookies.Append(
            GetRefreshCookieName(portal),
            refreshToken,
            GetCookieOptions(GetCookiePath(portal)));
    }

    private string GetRefreshCookieName(AuthPortal portal) => portal == AuthPortal.Admin
        ? configuration["Jwt:AdminRefreshCookieName"] ?? "agristore_admin_refresh_token"
        : configuration["Jwt:UserRefreshCookieName"] ?? "agristore_user_refresh_token";

    private static string GetCookiePath(AuthPortal portal) =>
        portal == AuthPortal.Admin ? "/api/auth/admin" : "/api/auth/user";

    private CookieOptions GetCookieOptions(string path) => new()
    {
        HttpOnly = true,
        Secure = configuration.GetValue("Jwt:RefreshCookieSecure", true),
        SameSite = Enum.TryParse<SameSiteMode>(
            configuration["Jwt:RefreshCookieSameSite"],
            true,
            out var sameSite) ? sameSite : SameSiteMode.Lax,
        Path = path,
        MaxAge = TimeSpan.FromDays(configuration.GetValue("Jwt:RefreshTokenDays", 7))
    };

    private ObjectResult Problem<T>(AuthServiceResult<T> result)
    {
        var details = new ProblemDetails
        {
            Status = result.StatusCode,
            Title = "Không thể xác thực tài khoản.",
            Detail = string.Join(" ", result.Errors),
            Instance = HttpContext.Request.Path
        };

        return StatusCode(result.StatusCode, details);
    }
}