using AgriStore.Api.DTOs.AuditLogs;
using AgriStore.Api.Security;
using AgriStore.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace AgriStore.Api.Controllers;

[ApiController]
[Authorize(Roles = SystemRoles.Admin)]
[Route("api/audit-logs")]
public sealed class AuditLogsController(IAuditLogService auditLogService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(AuditLogListResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status400BadRequest)]
    public async Task<ActionResult<AuditLogListResponse>> GetPaged(
        [FromQuery] AuditLogQuery query,
        CancellationToken cancellationToken)
    {
        if (query.Page < 1 ||
            query.PageSize < 1 ||
            query.PageSize > 100 ||
            (query.FromDate.HasValue &&
             query.ToDate.HasValue &&
             query.FromDate.Value > query.ToDate.Value))
        {
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Tham số lọc AuditLog không hợp lệ."
            });
        }

        return Ok(await auditLogService.GetPagedAsync(query, cancellationToken));
    }
}
