using AgriStore.Api.DTOs.Customers;

namespace AgriStore.Api.Services;

public interface ICustomerService
{
    Task<CustomerListResponse> GetPagedAsync(
        CustomerListQuery query,
        CancellationToken cancellationToken
    );
    
    Task<CustomerResponse?> GetByIdAsync(
        Guid Id,
        CancellationToken cancellationToken
    );

    Task<Guid?> GetIdByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken
    );

    Task<CustomerResponse?> GetByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken
    );

    Task<CustomerResponse?> UpdateAccountProfileAsync(
        Guid userId,
        UpdateAccountProfileRequest request,
        CancellationToken cancellationToken
    );

    Task<CustomerResponse> CreateAsync(
        CreateCustomerRequest request,
        CancellationToken cancellationToken
    );

    Task<CustomerResponse?> UpdateAsync(
        Guid Id,
        UpdateCustomerRequest request,
        CancellationToken cancellationToken
    );

    Task<LoyaltyPointTransactionListResponse?> GetLoyaltyPointTransactionsAsync(
        Guid customerId,
        int page,
        int pageSize,
        CancellationToken cancellationToken);

    Task<LoyaltyPointTransactionResponse?> GetLoyaltyPointTransactionAsync(
        Guid customerId,
        Guid transactionId,
        CancellationToken cancellationToken);

    Task<LoyaltyPointTransactionResponse?> AdjustLoyaltyPointsAsync(
        Guid customerId,
        AdjustLoyaltyPointsRequest request,
        Guid? createdBy,
        CancellationToken cancellationToken);

    Task<bool> DeleteAsync(
        Guid Id,
        CancellationToken cancellationToken
    );

    Task<IReadOnlyCollection<AddressResponse>> GetAddressesAsync(
        Guid customerId,
        CancellationToken cancellationToken
    );

    Task<AddressBookResponse> GetAddressBookAsync(
        AddressBookQuery query,
        CancellationToken cancellationToken);

    Task<AddressResponse?> CreateAddressAsync(
        Guid customerId,
        CreateAddressRequest request,
        CancellationToken cancellationToken
    );

    Task<AddressResponse?> UpdateAddressAsync(
    Guid customerId,
    Guid addressId,
    UpdateAddressRequest request,
    CancellationToken cancellationToken);

    Task<bool> SetDefaultAddressAsync(
        Guid customerId,
        Guid addressId,
        CancellationToken cancellationToken
    );

    Task<bool> DeleteAddressAsync(
        Guid customerId,
        Guid addressId,
        CancellationToken cancellationToken
    );
}