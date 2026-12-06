namespace AgriStore.Api.DTOs.Customers;

public sealed record AddressResponse(
    Guid Id,
    string ReceiverName,
    string Phone,
    string Province,
    string District,
    string Ward,
    string DetailAddress,
    bool IsDefault);

public sealed record CustomerResponse(
    Guid Id,
    string FullName,
    string Phone,
    string? Email,
    string? Gender,
    DateTime? DateOfBirth,
    int LoyaltyPoints,
    string? Notes,
    string? Segment,
    IReadOnlyCollection<AddressResponse> Addresses);

/// <summary>A single immutable loyalty-point balance adjustment.</summary>
public sealed record LoyaltyPointTransactionResponse(
    Guid Id,
    int ChangePoints,
    int BalanceAfter,
    string Reason,
    DateTimeOffset CreatedAt,
    Guid? CreatedBy);

/// <summary>A page of a customer's loyalty-point history.</summary>
public sealed record LoyaltyPointTransactionListResponse(
    IReadOnlyCollection<LoyaltyPointTransactionResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages);

public sealed record CustomerListResponse(
    IReadOnlyCollection<CustomerResponse> Items,
    int page,
    int PageSize,
    int TotalCount,
    int TotalPages);