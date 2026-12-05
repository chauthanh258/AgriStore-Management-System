using System.Security.Claims;
using AgriStore.Api.DTOs.Notifications;
using AgriStore.Api.Realtime;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(
    INotificationService notificationService,
    IRealtimeNotifier realtimeNotifier) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(NotificationListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationListResponse>> GetMine(
        [FromQuery] NotificationListQuery query,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        return Ok(await notificationService.GetForUserAsync(userId, query, cancellationToken));
    }

    [HttpGet("admin")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(NotificationListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<NotificationListResponse>> GetAll(
        [FromQuery] NotificationListQuery query,
        CancellationToken cancellationToken) =>
        Ok(await notificationService.GetForAdminAsync(query, cancellationToken));

    [HttpPost("admin")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(NotificationResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<NotificationResponse>> Create(
        [FromBody] CreateNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var notification = await notificationService.CreateAsync(request, cancellationToken);
        if (notification is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Không tìm thấy người nhận thông báo."
            });
        }

        await realtimeNotifier.SendToUserAsync(
            notification.UserId,
            "NotificationReceived",
            notification,
            cancellationToken);
        await realtimeNotifier.SendToOperationsAsync(
            "NotificationsChanged",
            new { notification.Id, notification.UserId },
            cancellationToken);
        return CreatedAtAction(nameof(GetMine), null, notification);
    }

    [HttpPut("admin/{id:guid}")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(NotificationResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<NotificationResponse>> Update(
        Guid id,
        [FromBody] UpdateNotificationRequest request,
        CancellationToken cancellationToken)
    {
        var updateResult = await notificationService.UpdateAsync(id, request, cancellationToken);
        if (updateResult is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Không tìm thấy Notification hoặc người nhận."
            });
        }

        var (notification, previousUserId) = updateResult.Value;
        await realtimeNotifier.SendToUserAsync(
            notification.UserId,
            "NotificationsChanged",
            new { notification.Id, notification.UserId },
            cancellationToken);
        if (previousUserId.HasValue && previousUserId.Value != notification.UserId)
        {
            await realtimeNotifier.SendToUserAsync(
                previousUserId.Value,
                "NotificationsChanged",
                new { notification.Id, UserId = previousUserId.Value },
                cancellationToken);
        }
        await realtimeNotifier.SendToOperationsAsync(
            "NotificationsChanged",
            new { notification.Id, notification.UserId },
            cancellationToken);
        return Ok(notification);
    }

    [HttpPatch("{id:guid}/read")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> SetRead(
        Guid id,
        [FromBody] NotificationReadRequest request,
        CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var notificationOwnerId = await notificationService.SetReadAsync(
            id,
            userId,
            User.IsInRole(SystemRoles.Admin),
            request.IsRead,
            cancellationToken);
        if (!notificationOwnerId.HasValue)
        {
            return NotFound();
        }

        await PublishChangedAsync(notificationOwnerId.Value, id, cancellationToken);
        return NoContent();
    }

    [HttpPatch("read-all")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> MarkAllRead(CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var updatedCount = await notificationService.MarkAllReadAsync(userId, cancellationToken);
        if (updatedCount > 0)
        {
            await realtimeNotifier.SendToUserAsync(
                userId,
                "NotificationsChanged",
                new { UserId = userId },
                cancellationToken);
            await realtimeNotifier.SendToOperationsAsync(
                "NotificationsChanged",
                new { UserId = userId },
                cancellationToken);
        }
        return Ok(new { updatedCount });
    }

    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken cancellationToken)
    {
        if (!TryGetCurrentUserId(out var userId))
        {
            return Unauthorized();
        }

        var notificationOwnerId = await notificationService.DeleteAsync(
            id,
            userId,
            User.IsInRole(SystemRoles.Admin),
            cancellationToken);
        if (!notificationOwnerId.HasValue)
        {
            return NotFound();
        }

        await PublishChangedAsync(notificationOwnerId.Value, id, cancellationToken);
        return NoContent();
    }

    [HttpDelete("admin/{id:guid}")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteForAdmin(Guid id, CancellationToken cancellationToken)
    {
        var notificationOwnerId = await notificationService.DeleteAsync(
            id,
            Guid.Empty,
            isAdmin: true,
            cancellationToken: cancellationToken);
        if (!notificationOwnerId.HasValue)
        {
            return NotFound();
        }

        await PublishChangedAsync(notificationOwnerId.Value, id, cancellationToken);
        return NoContent();
    }

    private async Task PublishChangedAsync(
        Guid userId,
        Guid notificationId,
        CancellationToken cancellationToken)
    {
        var payload = new { NotificationId = notificationId, UserId = userId };
        await realtimeNotifier.SendToUserAsync(
            userId,
            "NotificationsChanged",
            payload,
            cancellationToken);
        await realtimeNotifier.SendToOperationsAsync(
            "NotificationsChanged",
            payload,
            cancellationToken);
    }

    private bool TryGetCurrentUserId(out Guid userId)
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub");
        return Guid.TryParse(value, out userId);
    }
}
