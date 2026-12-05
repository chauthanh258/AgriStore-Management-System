using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.ShippingMethods;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace AgriStore.Api.Services;

public sealed class ShippingMethodService(ApplicationDbContext dbContext) : IShippingMethodService
{
    private const int MaxPageSize = 100;
    private const decimal MaximumFee = 9999999999999999.99m;

    public async Task<ShippingMethodListResponse> GetPagedAsync(
        ShippingMethodListQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);
        var methodsQuery = dbContext.ShippingMethods.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            methodsQuery = methodsQuery.Where(method =>
                method.Name.Contains(search) ||
                (method.Description != null && method.Description.Contains(search)));
        }

        if (query.IsActive.HasValue)
        {
            methodsQuery = methodsQuery.Where(method => method.IsActive == query.IsActive.Value);
        }

        var totalCount = await methodsQuery.CountAsync(cancellationToken);
        var methods = await methodsQuery
            .OrderBy(method => method.Name)
            .ThenBy(method => method.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        var items = methods.Select(Map).ToArray();

        return new ShippingMethodListResponse(
            items,
            page,
            pageSize,
            totalCount,
            (int)Math.Ceiling(totalCount / (double)pageSize));
    }

    public async Task<ShippingMethodResponse?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
    {
        var method = await dbContext.ShippingMethods
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        return method is null ? null : Map(method);
    }

    public async Task<ShippingMethodServiceResult<ShippingMethodResponse>> CreateAsync(
        CreateShippingMethodRequest request,
        CancellationToken cancellationToken)
    {
        var validationError = Validate(request.Name, request.Fee, request.EstimatedDays);
        if (validationError is not null)
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(400, validationError);
        }

        var name = request.Name.Trim();
        if (await NameExistsAsync(name, null, cancellationToken))
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(409, "Tên phương thức vận chuyển đã tồn tại.");
        }

        var method = new ShippingMethod
        {
            Id = Guid.NewGuid(),
            Name = name,
            Description = NormalizeOptional(request.Description),
            Fee = request.Fee,
            EstimatedDays = request.EstimatedDays,
            IsActive = request.IsActive
        };
        dbContext.ShippingMethods.Add(method);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (IsUniqueNameViolation(exception))
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(
                409, "Tên phương thức vận chuyển đã tồn tại.");
        }

        return ShippingMethodServiceResult<ShippingMethodResponse>.Success(Map(method));
    }

    public async Task<ShippingMethodServiceResult<ShippingMethodResponse>> UpdateAsync(
        Guid id,
        UpdateShippingMethodRequest request,
        CancellationToken cancellationToken)
    {
        var method = await dbContext.ShippingMethods
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (method is null)
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(
                404, "Không tìm thấy phương thức vận chuyển.");
        }

        var validationError = Validate(request.Name, request.Fee, request.EstimatedDays);
        if (validationError is not null)
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(400, validationError);
        }

        var name = request.Name.Trim();
        if (await NameExistsAsync(name, id, cancellationToken))
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(
                409, "Tên phương thức vận chuyển đã được sử dụng.");
        }

        method.Name = name;
        method.Description = NormalizeOptional(request.Description);
        method.Fee = request.Fee;
        method.EstimatedDays = request.EstimatedDays;
        method.IsActive = request.IsActive;

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (IsUniqueNameViolation(exception))
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(
                409, "Tên phương thức vận chuyển đã được sử dụng.");
        }

        return ShippingMethodServiceResult<ShippingMethodResponse>.Success(Map(method));
    }

    public async Task<ShippingMethodServiceResult<ShippingMethodResponse>> DeleteAsync(
        Guid id,
        CancellationToken cancellationToken)
    {
        var method = await dbContext.ShippingMethods
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (method is null)
        {
            return ShippingMethodServiceResult<ShippingMethodResponse>.Failure(
                404, "Không tìm thấy phương thức vận chuyển.");
        }

        // The existing Order.ShippingMethodId relationship is SetNull on delete;
        // leaving it untouched preserves that established FK behavior.
        dbContext.ShippingMethods.Remove(method);
        await dbContext.SaveChangesAsync(cancellationToken);
        return ShippingMethodServiceResult<ShippingMethodResponse>.Success(Map(method));
    }

    private Task<bool> NameExistsAsync(string name, Guid? excludedId, CancellationToken cancellationToken)
    {
        return dbContext.ShippingMethods
            .AsNoTracking()
            .AnyAsync(method =>
                method.Name == name &&
                (!excludedId.HasValue || method.Id != excludedId.Value),
                cancellationToken);
    }

    private static string? Validate(string? name, decimal fee, int estimatedDays)
    {
        if (string.IsNullOrWhiteSpace(name) || name.Trim().Length > 100)
        {
            return "Tên phương thức vận chuyển là bắt buộc và không được vượt quá 100 ký tự.";
        }

        if (fee < 0 || fee > MaximumFee)
        {
            return "Phí vận chuyển phải nằm trong phạm vi từ 0 đến 9999999999999999.99.";
        }

        if (estimatedDays < 1)
        {
            return "Số ngày giao hàng dự kiến phải lớn hơn 0.";
        }

        return null;
    }

    private static bool IsUniqueNameViolation(DbUpdateException exception) =>
        exception.InnerException is PostgresException postgresException &&
        postgresException.SqlState == PostgresErrorCodes.UniqueViolation;

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static ShippingMethodResponse Map(ShippingMethod method) =>
        new(method.Id, method.Name, method.Description, method.Fee, method.EstimatedDays, method.IsActive);
}
