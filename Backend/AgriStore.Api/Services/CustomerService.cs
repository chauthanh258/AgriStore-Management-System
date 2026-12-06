using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Customers;
using Microsoft.EntityFrameworkCore;
using System.Data;

namespace AgriStore.Api.Services;

public sealed class CustomerService(ApplicationDbContext dbContext) : ICustomerService
{
    private const int MaxPageSize = 100;

    public async Task<CustomerListResponse> GetPagedAsync(
        CustomerListQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var customersQuery = dbContext.Customers.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();

            customersQuery = customersQuery.Where(customer =>
                customer.FullName.Contains(search) ||
                customer.Phone.Contains(search) ||
                (customer.Email != null && customer.Email.Contains(search)));
        }

        var totalCount = await customersQuery.CountAsync(cancellationToken);

        var customers = await customersQuery
            .OrderBy(customer => customer.FullName)
            .ThenBy(customer => customer.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);

        var customerIds = customers.Select(customer => customer.Id).ToList();

        var addresses = await dbContext.Addresses
            .AsNoTracking()
            .Where(address => customerIds.Contains(address.CustomerId))
            .OrderByDescending(address => address.IsDefault)
            .ThenBy(address => address.Id)
            .ToListAsync(cancellationToken);

        var addressGroups = addresses
            .GroupBy(address => address.CustomerId)
            .ToDictionary(
                group => group.Key,
                group => (IReadOnlyCollection<AddressResponse>)
                    group.Select(MapAddress).ToList());

        var items = customers
            .Select(customer => MapCustomer(
                customer,
                addressGroups.GetValueOrDefault(customer.Id, [])))
            .ToList();

        var totalPages = Math.Max(1, (int)Math.Ceiling(totalCount / (double)pageSize));

        return new CustomerListResponse(
            items,
            page,
            pageSize,
            totalCount,
            totalPages);
    }

    public async Task<CustomerResponse?> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken)
    {
        var customer = await dbContext.Customers
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (customer is null)
        {
            return null;
        }

        var addresses = await GetAddressesAsync(id, cancellationToken);
        return MapCustomer(customer, addresses);
    }

    public Task<Guid?> GetIdByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        return dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.UserId == userId)
            .Select(customer => (Guid?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<CustomerResponse?> GetByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var customerId = await GetIdByUserIdAsync(userId, cancellationToken);
        return customerId.HasValue
            ? await GetByIdAsync(customerId.Value, cancellationToken)
            : null;
    }

    public async Task<CustomerResponse?> UpdateAccountProfileAsync(
        Guid userId,
        UpdateAccountProfileRequest request,
        CancellationToken cancellationToken)
    {
        var customer = await dbContext.Customers
            .SingleOrDefaultAsync(item => item.UserId == userId, cancellationToken);
        var user = await dbContext.Users
            .SingleOrDefaultAsync(item => item.Id == userId, cancellationToken);

        if (customer is null || user is null)
        {
            return null;
        }

        var phone = request.Phone.Trim();
        var phoneUsedByAnotherCustomer = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(item => item.Id != customer.Id && item.Phone == phone, cancellationToken);

        if (phoneUsedByAnotherCustomer)
        {
            throw new InvalidOperationException("Số điện thoại đã tồn tại.");
        }

        var fullName = request.FullName.Trim();
        if (!string.Equals(customer.FullName, fullName, StringComparison.Ordinal))
        {
            var defaultAddress = await dbContext.Addresses
                .FirstOrDefaultAsync(
                    address => address.CustomerId == customer.Id && address.IsDefault,
                    cancellationToken);

            if (defaultAddress is not null)
            {
                defaultAddress.ReceiverName = fullName;
            }
        }

        if (!string.Equals(user.PhoneNumber, phone, StringComparison.Ordinal))
        {
            user.PhoneNumberConfirmed = false;
        }

        customer.FullName = fullName;
        customer.Phone = phone;
        customer.Gender = CleanText(request.Gender);
        customer.DateOfBirth = request.DateOfBirth?.ToUniversalTime();
        customer.Notes = CleanText(request.Notes);
        user.FullName = fullName;
        user.PhoneNumber = phone;
        user.UpdatedAt = DateTime.UtcNow;

        await dbContext.SaveChangesAsync(cancellationToken);

        return await GetByIdAsync(customer.Id, cancellationToken);
    }

    public async Task<CustomerResponse> CreateAsync(
        CreateCustomerRequest request,
        CancellationToken cancellationToken)
    {
        var phone = request.Phone.Trim();

        var phoneExists = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(customer => customer.Phone == phone, cancellationToken);

        if (phoneExists)
        {
            throw new InvalidOperationException("Số điện thoại đã tồn tại.");
        }

        var customer = new Customer
        {
            Id = Guid.NewGuid(),
            FullName = request.FullName.Trim(),
            Phone = phone,
            Email = CleanText(request.Email),
            Gender = CleanText(request.Gender),
            DateOfBirth = request.DateOfBirth?.ToUniversalTime(),
            Notes = CleanText(request.Notes),
            Segment = CleanText(request.Segment),
            LoyaltyPoints = 0
        };

        dbContext.Customers.Add(customer);
        await dbContext.SaveChangesAsync(cancellationToken);

        return MapCustomer(customer, []);
    }

    public async Task<CustomerResponse?> UpdateAsync(
        Guid id,
        UpdateCustomerRequest request,
        CancellationToken cancellationToken)
    {
        var customer = await dbContext.Customers
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (customer is null)
        {
            return null;
        }

        var phone = request.Phone.Trim();

        var phoneUsedByAnotherCustomer = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(item => item.Id != id && item.Phone == phone, cancellationToken);

        if (phoneUsedByAnotherCustomer)
        {
            throw new InvalidOperationException("Số điện thoại đã tồn tại.");
        }

        var fullName = request.FullName.Trim();
        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(cancellationToken);

        if (!string.Equals(customer.FullName, fullName, StringComparison.Ordinal))
        {
            var defaultAddress = await dbContext.Addresses
                .FirstOrDefaultAsync(
                    address => address.CustomerId == id && address.IsDefault,
                    cancellationToken);

            if (defaultAddress is not null)
            {
                defaultAddress.ReceiverName = fullName;
            }
        }

        customer.FullName = fullName;
        customer.Phone = phone;
        customer.Email = CleanText(request.Email);
        customer.Gender = CleanText(request.Gender);
        customer.DateOfBirth = request.DateOfBirth?.ToUniversalTime();
        customer.Notes = CleanText(request.Notes);
        customer.Segment = CleanText(request.Segment);

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        var addresses = await GetAddressesAsync(id, cancellationToken);
        return MapCustomer(customer, addresses);
    }

    public async Task<LoyaltyPointTransactionListResponse?> GetLoyaltyPointTransactionsAsync(
        Guid customerId,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var customerExists = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(customer => customer.Id == customerId, cancellationToken);

        if (!customerExists)
        {
            return null;
        }

        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);
        var transactions = dbContext.LoyaltyPointTransactions
            .AsNoTracking()
            .Where(item => item.CustomerId == customerId);
        var totalCount = await transactions.CountAsync(cancellationToken);
        var items = await transactions
            .OrderByDescending(item => item.CreatedAt)
            .ThenByDescending(item => item.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(item => new LoyaltyPointTransactionResponse(
                item.Id,
                item.ChangePoints,
                item.BalanceAfter,
                item.Reason,
                new DateTimeOffset(DateTime.SpecifyKind(item.CreatedAt, DateTimeKind.Utc)),
                item.CreatedBy))
            .ToListAsync(cancellationToken);

        return new LoyaltyPointTransactionListResponse(
            items,
            page,
            pageSize,
            totalCount,
            Math.Max(1, (int)Math.Ceiling(totalCount / (double)pageSize)));
    }

    public async Task<LoyaltyPointTransactionResponse?> GetLoyaltyPointTransactionAsync(
        Guid customerId,
        Guid transactionId,
        CancellationToken cancellationToken)
    {
        var item = await dbContext.LoyaltyPointTransactions
            .AsNoTracking()
            .SingleOrDefaultAsync(
                transaction => transaction.Id == transactionId &&
                               transaction.CustomerId == customerId,
                cancellationToken);

        return item is null
            ? null
            : new LoyaltyPointTransactionResponse(
                item.Id,
                item.ChangePoints,
                item.BalanceAfter,
                item.Reason,
                new DateTimeOffset(DateTime.SpecifyKind(item.CreatedAt, DateTimeKind.Utc)),
                item.CreatedBy);
    }

    public async Task<LoyaltyPointTransactionResponse?> AdjustLoyaltyPointsAsync(
        Guid customerId,
        AdjustLoyaltyPointsRequest request,
        Guid? createdBy,
        CancellationToken cancellationToken)
    {
        var reason = request.Reason.Trim();
        if (request.ChangePoints == 0)
        {
            throw new ArgumentException("Số điểm điều chỉnh phải khác 0.");
        }

        if (reason.Length < 3 || reason.Length > 500)
        {
            throw new ArgumentException("Lý do điều chỉnh phải từ 3 đến 500 ký tự.");
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var customer = await dbContext.Customers
            .SingleOrDefaultAsync(item => item.Id == customerId, cancellationToken);

        if (customer is null)
        {
            return null;
        }

        var balanceAfter = (long)customer.LoyaltyPoints + request.ChangePoints;
        if (balanceAfter < 0)
        {
            throw new InvalidOperationException("Số dư điểm không thể nhỏ hơn 0.");
        }

        if (balanceAfter > int.MaxValue)
        {
            throw new ArgumentException("Số dư điểm vượt quá giới hạn cho phép.");
        }

        customer.LoyaltyPoints = (int)balanceAfter;
        var pointTransaction = new LoyaltyPointTransaction
        {
            Id = Guid.NewGuid(),
            CustomerId = customerId,
            ChangePoints = request.ChangePoints,
            BalanceAfter = customer.LoyaltyPoints,
            Reason = reason,
            CreatedBy = createdBy,
            CreatedAt = DateTime.UtcNow
        };
        dbContext.LoyaltyPointTransactions.Add(pointTransaction);

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return new LoyaltyPointTransactionResponse(
            pointTransaction.Id,
            pointTransaction.ChangePoints,
            pointTransaction.BalanceAfter,
            pointTransaction.Reason,
            new DateTimeOffset(DateTime.SpecifyKind(pointTransaction.CreatedAt, DateTimeKind.Utc)),
            pointTransaction.CreatedBy);
    }

    public async Task<bool> DeleteAsync(
        Guid id,
        CancellationToken cancellationToken)
    {
        var customer = await dbContext.Customers
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (customer is null)
        {
            return false;
        }

        var hasOrders = await dbContext.Orders
            .AsNoTracking()
            .AnyAsync(order => order.CustomerId == id, cancellationToken);

        if (hasOrders)
        {
            throw new InvalidOperationException(
                "Không thể xóa khách hàng đã có đơn hàng.");
        }

        var hasPointHistory = await dbContext.LoyaltyPointTransactions
            .AsNoTracking()
            .AnyAsync(item => item.CustomerId == id, cancellationToken);

        if (hasPointHistory)
        {
            throw new InvalidOperationException(
                "Không thể xóa khách hàng đã có lịch sử điểm.");
        }

        dbContext.Customers.Remove(customer);
        await dbContext.SaveChangesAsync(cancellationToken);

        return true;
    }

    public async Task<IReadOnlyCollection<AddressResponse>> GetAddressesAsync(
        Guid customerId,
        CancellationToken cancellationToken)
    {
        return await dbContext.Addresses
            .AsNoTracking()
            .Where(address => address.CustomerId == customerId)
            .OrderByDescending(address => address.IsDefault)
            .ThenBy(address => address.Id)
            .Select(address => new AddressResponse(
                address.Id,
                address.ReceiverName,
                address.Phone,
                address.Province,
                address.District,
                address.Ward,
                address.DetailAddress,
                address.IsDefault))
            .ToListAsync(cancellationToken);
    }

    public async Task<AddressBookResponse> GetAddressBookAsync(
        AddressBookQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);
        var addressesQuery =
            from address in dbContext.Addresses.AsNoTracking()
            join customer in dbContext.Customers.AsNoTracking()
                on address.CustomerId equals customer.Id
            select new { Address = address, Customer = customer };

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            addressesQuery = addressesQuery.Where(item =>
                item.Customer.FullName.Contains(search) ||
                item.Address.ReceiverName.Contains(search) ||
                item.Address.Phone.Contains(search) ||
                item.Address.Province.Contains(search) ||
                item.Address.District.Contains(search) ||
                item.Address.Ward.Contains(search) ||
                item.Address.DetailAddress.Contains(search));
        }

        var totalCount = await addressesQuery.CountAsync(cancellationToken);
        var items = await addressesQuery
            .OrderByDescending(item => item.Address.IsDefault)
            .ThenBy(item => item.Customer.FullName)
            .ThenBy(item => item.Address.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(item => new AddressBookItemResponse(
                item.Address.Id,
                item.Customer.Id,
                item.Customer.FullName,
                item.Address.ReceiverName,
                item.Address.Phone,
                item.Address.Province,
                item.Address.District,
                item.Address.Ward,
                item.Address.DetailAddress,
                item.Address.IsDefault))
            .ToListAsync(cancellationToken);

        return new AddressBookResponse(
            items,
            page,
            pageSize,
            totalCount,
            (int)Math.Ceiling(totalCount / (double)pageSize));
    }

    public async Task<AddressResponse?> CreateAddressAsync(
        Guid customerId,
        CreateAddressRequest request,
        CancellationToken cancellationToken)
    {
        var customerExists = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(customer => customer.Id == customerId, cancellationToken);

        if (!customerExists)
        {
            return null;
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(cancellationToken);

        var addresses = await dbContext.Addresses
            .Where(address => address.CustomerId == customerId)
            .ToListAsync(cancellationToken);

        // Địa chỉ đầu tiên hoặc địa chỉ người dùng chọn sẽ là mặc định.
        var isDefault = request.IsDefault || addresses.Count == 0;

        if (isDefault)
        {
            foreach (var existingAddress in addresses)
            {
                existingAddress.IsDefault = false;
            }
        }

        var address = new Address
        {
            Id = Guid.NewGuid(),
            CustomerId = customerId,
            ReceiverName = request.ReceiverName.Trim(),
            Phone = request.Phone.Trim(),
            Province = request.Province.Trim(),
            District = request.District.Trim(),
            Ward = request.Ward.Trim(),
            DetailAddress = request.DetailAddress.Trim(),
            IsDefault = isDefault
        };

        dbContext.Addresses.Add(address);

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return MapAddress(address);
    }

    public async Task<AddressResponse?> UpdateAddressAsync(
        Guid customerId,
        Guid addressId,
        UpdateAddressRequest request,
        CancellationToken cancellationToken)
    {
        var address = await dbContext.Addresses
            .SingleOrDefaultAsync(
                item => item.Id == addressId && item.CustomerId == customerId,
                cancellationToken);

        if (address is null)
        {
            return null;
        }

        address.ReceiverName = request.ReceiverName.Trim();
        address.Phone = request.Phone.Trim();
        address.Province = request.Province.Trim();
        address.District = request.District.Trim();
        address.Ward = request.Ward.Trim();
        address.DetailAddress = request.DetailAddress.Trim();

        await dbContext.SaveChangesAsync(cancellationToken);

        return MapAddress(address);
    }

    public async Task<bool> SetDefaultAddressAsync(
        Guid customerId,
        Guid addressId,
        CancellationToken cancellationToken)
    {
        var address = await dbContext.Addresses
            .SingleOrDefaultAsync(
                item => item.Id == addressId && item.CustomerId == customerId,
                cancellationToken);

        if (address is null)
        {
            return false;
        }

        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(cancellationToken);

        var addresses = await dbContext.Addresses
            .Where(item => item.CustomerId == customerId)
            .ToListAsync(cancellationToken);

        foreach (var item in addresses)
        {
            item.IsDefault = item.Id == addressId;
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return true;
    }

    public async Task<bool> DeleteAddressAsync(
        Guid customerId,
        Guid addressId,
        CancellationToken cancellationToken)
    {
        var address = await dbContext.Addresses
            .SingleOrDefaultAsync(
                item => item.Id == addressId && item.CustomerId == customerId,
                cancellationToken);

        if (address is null)
        {
            return false;
        }

        if (address.IsDefault)
        {
            var remainingAddresses = await dbContext.Addresses
                .Where(item => item.CustomerId == customerId && item.Id != addressId)
                .OrderBy(item => item.Id)
                .ToListAsync(cancellationToken);

            for (var index = 0; index < remainingAddresses.Count; index++)
            {
                remainingAddresses[index].IsDefault = index == 0;
            }
        }

        dbContext.Addresses.Remove(address);
        await dbContext.SaveChangesAsync(cancellationToken);

        return true;
    }

    private static CustomerResponse MapCustomer(
        Customer customer,
        IReadOnlyCollection<AddressResponse> addresses)
    {
        return new CustomerResponse(
            customer.Id,
            customer.FullName,
            customer.Phone,
            customer.Email,
            customer.Gender,
            customer.DateOfBirth,
            customer.LoyaltyPoints,
            customer.Notes,
            customer.Segment,
            addresses);
    }

    private static AddressResponse MapAddress(Address address)
    {
        return new AddressResponse(
            address.Id,
            address.ReceiverName,
            address.Phone,
            address.Province,
            address.District,
            address.Ward,
            address.DetailAddress,
            address.IsDefault);
    }

    private static string? CleanText(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}