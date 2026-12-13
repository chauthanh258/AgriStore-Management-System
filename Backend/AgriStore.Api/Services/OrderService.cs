using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AgriStore.Api.Data;
using AgriStore.Api.Domain.Entities;
using AgriStore.Api.DTOs.Inventories;
using AgriStore.Api.DTOs.Orders;
using AgriStore.Api.Realtime;
using Microsoft.EntityFrameworkCore;

namespace AgriStore.Api.Services;

public sealed class OrderService(
    ApplicationDbContext dbContext,
    IStockTransactionService stockTransactionService,
    INotificationService notificationService,
    RealtimeEventQueue realtimeEventQueue,
    LowStockNotificationPublisher lowStockNotificationPublisher) : IOrderService
{
    private const int MaxPageSize = 100;

    public async Task<OrderListResponse> GetPagedAsync(
        OrderListQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var ordersQuery = dbContext.Orders.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            ordersQuery = ordersQuery.Where(order => order.Code.Contains(search));
        }

        if (!string.IsNullOrWhiteSpace(query.Status))
        {
            var status = query.Status.Trim();
            ordersQuery = ordersQuery.Where(order => order.Status == status);
        }

        if (query.CustomerId.HasValue)
        {
            ordersQuery = ordersQuery.Where(
                order => order.CustomerId == query.CustomerId.Value);
        }

        if (query.WarehouseId.HasValue)
        {
            ordersQuery = ordersQuery.Where(order => order.WarehouseId == query.WarehouseId.Value);
        }

        if (query.FromDate.HasValue)
        {
            var fromDate = AsUtc(query.FromDate.Value);
            ordersQuery = ordersQuery.Where(order => order.OrderDate >= fromDate);
        }

        if (query.ToDate.HasValue)
        {
            var toDate = AsUtc(query.ToDate.Value.Date.AddDays(1));
            ordersQuery = ordersQuery.Where(order => order.OrderDate < toDate);
        }

        return await BuildOrderListResponseAsync(
            ordersQuery,
            page,
            pageSize,
            cancellationToken);
    }

    public async Task<OrderListResponse> GetCustomerOrdersAsync(
        Guid userId,
        AccountOrderListQuery query,
        CancellationToken cancellationToken)
    {
        var page = Math.Max(query.Page, 1);
        var pageSize = Math.Clamp(query.PageSize, 1, MaxPageSize);

        var customerId = await dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.UserId == userId)
            .Select(customer => (Guid?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);

        var ordersQuery = dbContext.Orders
            .AsNoTracking()
            .Where(order =>
                order.UserId == userId ||
                (customerId.HasValue && order.CustomerId == customerId.Value));

        if (query.OrderId.HasValue)
        {
            ordersQuery = ordersQuery.Where(order => order.Id == query.OrderId.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var search = query.Search.Trim();
            ordersQuery = ordersQuery.Where(order =>
                order.Code.Contains(search) ||
                dbContext.OrderDetails.Any(detail =>
                    detail.OrderId == order.Id &&
                    dbContext.Products.Any(product =>
                        product.Id == detail.ProductId &&
                        product.Name.Contains(search))));
        }

        if (!string.IsNullOrWhiteSpace(query.Status))
        {
            var status = query.Status.Trim();
            ordersQuery = ordersQuery.Where(order => order.Status == status);
        }

        return await BuildOrderListResponseAsync(
            ordersQuery,
            page,
            pageSize,
            cancellationToken);
    }

    public async Task<CustomerOrderDetailResponse?> GetCustomerOrderDetailsAsync(
        Guid userId,
        Guid orderId,
        CancellationToken cancellationToken)
    {
        var customerId = await dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.UserId == userId)
            .Select(customer => (Guid?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);

        var order = await dbContext.Orders
            .AsNoTracking()
            .SingleOrDefaultAsync(
                item => item.Id == orderId &&
                        (item.UserId == userId ||
                         (customerId.HasValue && item.CustomerId == customerId.Value)),
                cancellationToken);
        if (order is null)
        {
            return null;
        }

        var shippingAddress = order.ShippingReceiverName is null
            ? null
            : new CustomerOrderShippingAddressResponse(
                order.ShippingReceiverName,
                order.ShippingPhone ?? string.Empty,
                order.ShippingProvince ?? string.Empty,
                order.ShippingDistrict ?? string.Empty,
                order.ShippingWard ?? string.Empty,
                order.ShippingDetailAddress ?? string.Empty);
        var shippingMethodName = order.ShippingMethodId.HasValue
            ? await dbContext.ShippingMethods
                .AsNoTracking()
                .Where(method => method.Id == order.ShippingMethodId.Value)
                .Select(method => method.Name)
                .SingleOrDefaultAsync(cancellationToken)
            : null;
        var payment = await dbContext.Payments
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.OrderId == order.Id, cancellationToken);
        var delivery = await dbContext.Deliveries
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.OrderId == order.Id, cancellationToken);

        return new CustomerOrderDetailResponse(
            await MapOrderAsync(order, cancellationToken),
            shippingAddress,
            shippingMethodName,
            payment is null
                ? null
                : new CustomerOrderPaymentResponse(
                    payment.PaymentMethod,
                    payment.Amount,
                    payment.Status,
                    payment.PaidAt.HasValue
                        ? new DateTimeOffset(DateTime.SpecifyKind(payment.PaidAt.Value, DateTimeKind.Utc))
                        : null),
            delivery is null
                ? null
                : new CustomerOrderDeliveryResponse(
                    delivery.TrackingCode,
                    delivery.ShipperName,
                    delivery.ShipperPhone,
                    delivery.Status,
                    delivery.ShippedAt.HasValue
                        ? new DateTimeOffset(DateTime.SpecifyKind(delivery.ShippedAt.Value, DateTimeKind.Utc))
                        : null,
                    delivery.DeliveredAt.HasValue
                        ? new DateTimeOffset(DateTime.SpecifyKind(delivery.DeliveredAt.Value, DateTimeKind.Utc))
                        : null));
    }

    public async Task<CheckoutQuoteResponse> GetCheckoutQuoteAsync(
        Guid userId,
        CheckoutQuoteRequest request,
        CancellationToken cancellationToken)
    {
        var customerId = await dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.UserId == userId)
            .Select(customer => (Guid?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);
        if (!customerId.HasValue)
        {
            throw new ArgumentException("Tài khoản chưa có hồ sơ khách hàng.");
        }

        var warehouseId = await ResolveWarehouseIdAsync(null, cancellationToken);
        var shippingFee = await ValidateOnlineInformationAsync(
            customerId.Value,
            request.ShippingAddressId,
            request.ShippingMethodId,
            cancellationToken);
        var details = await BuildOrderDetailsAsync(Guid.Empty, request.Items, cancellationToken);
        await EnsureAvailableStockAsync(warehouseId, details, cancellationToken);

        var subTotal = details.Sum(item => item.TotalPrice);
        var availableCoupons = await GetEligibleCouponOptionsAsync(
            subTotal,
            cancellationToken);
        var (coupon, discountAmount) = await ResolveCouponDiscountAsync(
            request.CouponCode,
            request.AutoApplyBest,
            availableCoupons,
            subTotal,
            cancellationToken);
        var productIds = details.Select(item => item.ProductId).ToArray();
        var products = await dbContext.Products
            .AsNoTracking()
            .Where(product => productIds.Contains(product.Id))
            .ToDictionaryAsync(product => product.Id, cancellationToken);

        return new CheckoutQuoteResponse(
            details.Select(item =>
            {
                var product = products[item.ProductId];
                return new CheckoutQuoteItemResponse(
                    product.Id,
                    product.Code,
                    product.Name,
                    item.Quantity,
                    item.UnitPrice,
                    item.TotalPrice);
            }).ToArray(),
            subTotal,
            coupon?.Id,
            coupon?.Code,
            discountAmount,
            shippingFee,
            subTotal - discountAmount + shippingFee,
            availableCoupons);
    }

    public async Task<CouponPreviewResponse> GetPosCouponPreviewAsync(
        PosCouponPreviewRequest request,
        CancellationToken cancellationToken)
    {
        var warehouseId = await ResolveWarehouseIdAsync(
            request.WarehouseId,
            cancellationToken);
        var details = await BuildOrderDetailsAsync(
            Guid.Empty,
            request.Items,
            cancellationToken);
        await EnsureAvailableStockAsync(warehouseId, details, cancellationToken);

        var subTotal = details.Sum(item => item.TotalPrice);
        var availableCoupons = await GetEligibleCouponOptionsAsync(
            subTotal,
            cancellationToken);
        var (coupon, discountAmount) = await ResolveCouponDiscountAsync(
            request.CouponCode,
            request.AutoApplyBest,
            availableCoupons,
            subTotal,
            cancellationToken);

        return new CouponPreviewResponse(
            subTotal,
            coupon?.Code,
            discountAmount,
            subTotal - discountAmount,
            availableCoupons);
    }

    public async Task<OrderResponse?> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken)
    {
        var order = await dbContext.Orders
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        return order is null
            ? null
            : await MapOrderAsync(order, cancellationToken);
    }

    public Task<OrderResponse> CreatePosAsync(
        CreatePosOrderRequest request,
        Guid? createdByUserId,
        CancellationToken cancellationToken)
    {
        return CreateAsync(
            request.CustomerId,
            request.WarehouseId,
            null,
            null,
            request.Note,
            request.Items,
            "Confirmed",
            createdByUserId,
            cancellationToken);
    }

    public async Task<OrderResponse> CreateOnlineAsync(
        CreateOnlineOrderRequest request,
        Guid? createdByUserId,
        CancellationToken cancellationToken)
    {
        if (request.CheckoutRequestId == Guid.Empty)
        {
            throw new ArgumentException("Mã yêu cầu đặt hàng không hợp lệ.");
        }

        if (request.ShippingAddressId == Guid.Empty ||
            request.ShippingMethodId == Guid.Empty)
        {
            throw new ArgumentException(
                "Đơn online phải có khách hàng, địa chỉ và phương thức giao hàng.");
        }

        if (!string.Equals(
                request.PaymentMethod,
                "CashOnDelivery",
                StringComparison.OrdinalIgnoreCase))
        {
            throw new ArgumentException("Hiện chỉ hỗ trợ thanh toán khi nhận hàng (COD).");
        }

        if (!createdByUserId.HasValue)
        {
            throw new ArgumentException("Đơn online yêu cầu tài khoản khách hàng.");
        }

        var customerId = await dbContext.Customers
            .AsNoTracking()
            .Where(customer => customer.UserId == createdByUserId.Value)
            .Select(customer => (Guid?)customer.Id)
            .SingleOrDefaultAsync(cancellationToken);

        if (!customerId.HasValue)
        {
            throw new ArgumentException("Tài khoản chưa có hồ sơ khách hàng.");
        }

        var checkoutRequestHash = CalculateCheckoutRequestHash(
            createdByUserId.Value,
            request);
        var existingOrder = await dbContext.Orders
            .AsNoTracking()
            .SingleOrDefaultAsync(
                order => order.UserId == createdByUserId.Value &&
                         order.CheckoutRequestId == request.CheckoutRequestId,
                cancellationToken);
        if (existingOrder is not null)
        {
            return await MapIdempotentOrderAsync(
                existingOrder,
                checkoutRequestHash,
                cancellationToken);
        }

        try
        {
            return await CreateAsync(
                customerId.Value,
                request.WarehouseId,
                request.ShippingAddressId,
                request.ShippingMethodId,
                request.Note,
                request.Items,
                "Pending",
                createdByUserId,
                cancellationToken,
                request.CouponCode,
                createCodPayment: true,
                checkoutRequestId: request.CheckoutRequestId,
                checkoutRequestHash: checkoutRequestHash);
        }
        catch (DbUpdateException)
        {
            var concurrentOrder = await dbContext.Orders
                .AsNoTracking()
                .SingleOrDefaultAsync(
                    order => order.UserId == createdByUserId.Value &&
                             order.CheckoutRequestId == request.CheckoutRequestId,
                    cancellationToken);
            if (concurrentOrder is null)
            {
                throw;
            }

            return await MapIdempotentOrderAsync(
                concurrentOrder,
                checkoutRequestHash,
                cancellationToken);
        }
    }

    public async Task<OrderResponse?> UpdateAsync(
        Guid id,
        UpdateOrderRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var order = await dbContext.Orders
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return null;
        }

        if (!string.Equals(order.Status, "Pending", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Chỉ được sửa đơn hàng đang ở trạng thái Pending.");
        }

        var oldWarehouseId = order.WarehouseId;
        var oldDetails = await dbContext.OrderDetails
            .Where(item => item.OrderId == order.Id)
            .ToListAsync(cancellationToken);
        var existingCostSnapshots = oldDetails.ToDictionary(
            item => item.ProductId,
            item => item.UnitCostSnapshot);

        var isOnlineOrder = order.ShippingAddressId.HasValue ||
                            order.ShippingMethodId.HasValue;

        decimal shippingFee = 0;
        if (isOnlineOrder)
        {
            if (!request.CustomerId.HasValue ||
                !request.ShippingAddressId.HasValue ||
                !request.ShippingMethodId.HasValue)
            {
                throw new ArgumentException(
                    "Đơn online phải có khách hàng, địa chỉ và phương thức giao hàng.");
            }

            shippingFee = await ValidateOnlineInformationAsync(
                request.CustomerId.Value,
                request.ShippingAddressId.Value,
                request.ShippingMethodId.Value,
                cancellationToken);
            var shippingAddress = await dbContext.Addresses
                .AsNoTracking()
                .SingleAsync(
                    address => address.Id == request.ShippingAddressId.Value &&
                               address.CustomerId == request.CustomerId.Value,
                    cancellationToken);

            order.CustomerId = request.CustomerId;
            order.WarehouseId = await ResolveWarehouseIdAsync(request.WarehouseId, cancellationToken);
            order.ShippingAddressId = request.ShippingAddressId;
            order.ShippingMethodId = request.ShippingMethodId;
            order.ShippingReceiverName = shippingAddress.ReceiverName;
            order.ShippingPhone = shippingAddress.Phone;
            order.ShippingProvince = shippingAddress.Province;
            order.ShippingDistrict = shippingAddress.District;
            order.ShippingWard = shippingAddress.Ward;
            order.ShippingDetailAddress = shippingAddress.DetailAddress;
        }
        else
        {
            if (request.ShippingAddressId.HasValue ||
                request.ShippingMethodId.HasValue)
            {
                throw new ArgumentException(
                    "Không thể thêm thông tin giao hàng cho đơn POS.");
            }

            await ValidateCustomerAsync(request.CustomerId, cancellationToken);

            order.CustomerId = request.CustomerId;
            order.WarehouseId = await ResolveWarehouseIdAsync(request.WarehouseId, cancellationToken);
            order.ShippingAddressId = null;
            order.ShippingMethodId = null;
            order.ShippingReceiverName = null;
            order.ShippingPhone = null;
            order.ShippingProvince = null;
            order.ShippingDistrict = null;
            order.ShippingWard = null;
            order.ShippingDetailAddress = null;
        }

        var details = await BuildOrderDetailsAsync(
            order.Id,
            request.Items,
            cancellationToken,
            existingCostSnapshots);

        await ApplyReservationChangesAsync(
            oldWarehouseId,
            oldDetails,
            order.WarehouseId,
            details,
            cancellationToken);

        if (order.CouponId.HasValue)
        {
            var appliedCouponId = order.CouponId.Value;
            var appliedCoupon = await dbContext.Coupons
                .SingleOrDefaultAsync(
                    coupon => coupon.Id == appliedCouponId && coupon.UsedCount > 0,
                    cancellationToken);
            if (appliedCoupon is not null)
            {
                appliedCoupon.UsedCount--;
            }
        }

        dbContext.OrderDetails.RemoveRange(oldDetails);
        dbContext.OrderDetails.AddRange(details);

        var subTotal = details.Sum(item => item.TotalPrice);

        order.Note = CleanText(request.Note);
        order.SubTotal = subTotal;
        order.CouponId = null;
        order.DiscountAmount = 0;
        order.ShippingFee = shippingFee;
        order.TotalAmount = subTotal + shippingFee;

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await realtimeEventQueue.DispatchAsync(cancellationToken);

        return await MapOrderAsync(order, cancellationToken);
    }

    public async Task<OrderResponse?> UpdateStatusAsync(
        Guid id,
        UpdateOrderStatusRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            IsolationLevel.Serializable,
            cancellationToken);

        var order = await dbContext.Orders
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return null;
        }

        var nextStatus = request.Status.Trim();

        if (!CanChangeStatus(order.Status, nextStatus))
        {
            throw new ArgumentException(
                $"Không thể chuyển trạng thái từ {order.Status} sang {nextStatus}.");
        }

        if (nextStatus == "Cancelled")
        {
            var payment = await dbContext.Payments
                .SingleOrDefaultAsync(item => item.OrderId == order.Id, cancellationToken);

            if (payment?.Status == "Paid")
            {
                throw new InvalidOperationException(
                    "Cần hoàn tiền cho giao dịch trước khi hủy đơn hàng đã thanh toán.");
            }

            if (payment?.Status == "Pending")
            {
                payment.Status = "Failed";
                payment.Notes = string.IsNullOrWhiteSpace(payment.Notes)
                    ? "Đơn hàng đã bị hủy."
                    : $"{payment.Notes} | Đơn hàng đã bị hủy.";
            }
        }

        if (order.Status == "Pending" && nextStatus == "Confirmed")
        {
            var details = await dbContext.OrderDetails
                .AsNoTracking()
                .Where(item => item.OrderId == order.Id)
                .ToListAsync(cancellationToken);

            await ApplyReservationChangesAsync(
                order.WarehouseId,
                details,
                null,
                [],
                cancellationToken);

            await CreateOrderStockTransactionAsync(
                order,
                details,
                StockTransactionTypes.Export,
                $"Xuất kho cho đơn hàng {order.Code}",
                order.UserId,
                cancellationToken);
        }
        else if (order.Status == "Pending" && nextStatus == "Cancelled")
        {
            var details = await dbContext.OrderDetails
                .AsNoTracking()
                .Where(item => item.OrderId == order.Id)
                .ToListAsync(cancellationToken);

            await ApplyReservationChangesAsync(
                order.WarehouseId,
                details,
                null,
                [],
                cancellationToken);
        }
        else if (order.Status == "Confirmed" && nextStatus == "Cancelled")
        {
            var details = await dbContext.OrderDetails
                .AsNoTracking()
                .Where(item => item.OrderId == order.Id)
                .ToListAsync(cancellationToken);

            await CreateOrderStockTransactionAsync(
                order,
                details,
                StockTransactionTypes.Import,
                $"Hoàn nhập kho do hủy đơn hàng {order.Code}",
                order.UserId,
                cancellationToken);
        }

        order.Status = nextStatus;
        var customerUserId = order.CustomerId.HasValue
            ? await dbContext.Customers
                .AsNoTracking()
                .Where(customer => customer.Id == order.CustomerId.Value)
                .Select(customer => customer.UserId)
                .SingleOrDefaultAsync(cancellationToken)
            : null;
        if (customerUserId.HasValue)
        {
            var statusEvent = new OrderStatusRealtimeEvent(
                order.Id,
                order.Code,
                order.Status,
                DateTimeOffset.UtcNow);
            var notification = await notificationService.CreateForUserAsync(
                customerUserId.Value,
                $"Cập nhật đơn hàng {order.Code}",
                $"Đơn hàng của bạn chuyển sang trạng thái {order.Status}.",
                "order_status",
                cancellationToken,
                actionUrl: $"/tai-khoan?orderId={order.Id:D}#don-hang");
            if (notification is not null)
            {
                realtimeEventQueue.AddToUser(
                    customerUserId.Value,
                    "NotificationReceived",
                    notification);
            }

            realtimeEventQueue.AddToUser(customerUserId.Value, "OrderStatusChanged", statusEvent);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        await realtimeEventQueue.DispatchAsync(cancellationToken);

        return await MapOrderAsync(order, cancellationToken);
    }

    public async Task<OrderResponse?> ApplyCouponAsync(
        Guid id,
        ApplyCouponRequest request,
        CancellationToken cancellationToken)
    {
        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            IsolationLevel.Serializable,
            cancellationToken);

        var order = await dbContext.Orders
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);

        if (order is null)
        {
            return null;
        }

        if (!string.Equals(order.Status, "Pending", StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(order.Status, "Confirmed", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Chỉ được áp dụng mã giảm giá cho đơn hàng đang ở trạng thái Pending hoặc Confirmed.");
        }

        if (order.CouponId.HasValue)
        {
            throw new InvalidOperationException(
                "Đơn hàng đã áp dụng mã giảm giá.");
        }

        if (await dbContext.Payments.AnyAsync(
                item => item.OrderId == order.Id,
                cancellationToken))
        {
            throw new InvalidOperationException(
                "Không thể áp dụng mã giảm giá sau khi đã tạo giao dịch thanh toán.");
        }

        var (coupon, discountAmount) = await CalculateCouponDiscountAsync(
            request.Code,
            order.SubTotal,
            cancellationToken);
        if (coupon is null)
        {
            throw new ArgumentException("Mã giảm giá không hợp lệ.");
        }

        coupon.UsedCount++;
        order.CouponId = coupon.Id;
        order.DiscountAmount = discountAmount;
        order.TotalAmount = order.SubTotal - discountAmount + order.ShippingFee;

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await MapOrderAsync(order, cancellationToken);
    }

    private async Task<OrderResponse> MapIdempotentOrderAsync(
        Order order,
        string requestHash,
        CancellationToken cancellationToken)
    {
        if (!string.Equals(
                order.CheckoutRequestHash,
                requestHash,
                StringComparison.Ordinal))
        {
            throw new InvalidOperationException(
                "Mã yêu cầu này đã được sử dụng cho nội dung đơn hàng khác.");
        }

        return await MapOrderAsync(order, cancellationToken);
    }

    private static string CalculateCheckoutRequestHash(
        Guid userId,
        CreateOnlineOrderRequest request)
    {
        var payload = JsonSerializer.Serialize(new
        {
            UserId = userId,
            request.ShippingAddressId,
            request.ShippingMethodId,
            request.WarehouseId,
            Note = CleanText(request.Note),
            CouponCode = request.CouponCode?.Trim().ToUpperInvariant(),
            PaymentMethod = "CashOnDelivery",
            Items = request.Items
                .OrderBy(item => item.ProductId)
                .ThenBy(item => item.Quantity)
                .Select(item => new { item.ProductId, item.Quantity })
                .ToArray()
        });

        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(payload)));
    }

    private async Task<OrderResponse> CreateAsync(
        Guid? customerId,
        Guid? warehouseId,
        Guid? shippingAddressId,
        Guid? shippingMethodId,
        string? note,
        IReadOnlyCollection<OrderItemRequest> items,
        string status,
        Guid? createdByUserId,
        CancellationToken cancellationToken,
        string? couponCode = null,
        bool createCodPayment = false,
        Guid? checkoutRequestId = null,
        string? checkoutRequestHash = null)
    {
        await using var transaction = await dbContext.Database
            .BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);

        await ValidateCustomerAsync(customerId, cancellationToken);

        var shippingFee = 0m;
        Address? shippingAddress = null;

        if (shippingAddressId.HasValue || shippingMethodId.HasValue)
        {
            if (!customerId.HasValue ||
                !shippingAddressId.HasValue ||
                !shippingMethodId.HasValue)
            {
                throw new ArgumentException(
                    "Thông tin giao hàng của đơn online chưa đầy đủ.");
            }

            shippingFee = await ValidateOnlineInformationAsync(
                customerId.Value,
                shippingAddressId.Value,
                shippingMethodId.Value,
                cancellationToken);
            shippingAddress = await dbContext.Addresses
                .AsNoTracking()
                .SingleAsync(
                    address => address.Id == shippingAddressId.Value &&
                               address.CustomerId == customerId.Value,
                    cancellationToken);
        }

        var order = new Order
        {
            Id = Guid.NewGuid(),
            Code = GenerateOrderCode(),
            WarehouseId = await ResolveWarehouseIdAsync(warehouseId, cancellationToken),
            CustomerId = customerId,
            UserId = createdByUserId,
            OrderDate = DateTime.UtcNow,
            Status = status,
            ShippingAddressId = shippingAddressId,
            ShippingMethodId = shippingMethodId,
            CheckoutRequestId = checkoutRequestId,
            CheckoutRequestHash = checkoutRequestHash,
            ShippingReceiverName = shippingAddress?.ReceiverName,
            ShippingPhone = shippingAddress?.Phone,
            ShippingProvince = shippingAddress?.Province,
            ShippingDistrict = shippingAddress?.District,
            ShippingWard = shippingAddress?.Ward,
            ShippingDetailAddress = shippingAddress?.DetailAddress,
            Note = CleanText(note),
            DiscountAmount = 0,
            ShippingFee = shippingFee
        };

        var details = await BuildOrderDetailsAsync(
            order.Id,
            items,
            cancellationToken);

        order.SubTotal = details.Sum(item => item.TotalPrice);
        if (!string.IsNullOrWhiteSpace(couponCode))
        {
            var (coupon, discountAmount) = await CalculateCouponDiscountAsync(
                couponCode,
                order.SubTotal,
                cancellationToken);
            if (coupon is not null)
            {
                coupon.UsedCount++;
                order.CouponId = coupon.Id;
                order.DiscountAmount = discountAmount;
            }
        }

        order.TotalAmount = order.SubTotal - order.DiscountAmount + order.ShippingFee;

        if (status == "Pending")
        {
            await ApplyReservationChangesAsync(
                null,
                [],
                order.WarehouseId,
                details,
                cancellationToken);
        }

        dbContext.Orders.Add(order);
        dbContext.OrderDetails.AddRange(details);
        if (createCodPayment)
        {
            dbContext.Payments.Add(new Payment
            {
                Id = Guid.NewGuid(),
                OrderId = order.Id,
                PaymentMethod = "CashOnDelivery",
                Amount = order.TotalAmount,
                Status = "Pending",
                Notes = null
            });
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        if (status == "Confirmed")
        {
            await CreateOrderStockTransactionAsync(
                order,
                details,
                StockTransactionTypes.Export,
                $"Xuất kho cho đơn hàng {order.Code}",
                createdByUserId,
                cancellationToken);
        }

        var orderNotifications = await notificationService.CreateForOperationsAsync(
            $"Đơn hàng mới {order.Code}",
            $"Có đơn hàng mới {order.Code} cần xử lý.",
            "new_order",
            cancellationToken,
            actionUrl: $"/admin/orders?orderId={order.Id:D}");
        foreach (var notification in orderNotifications)
        {
            realtimeEventQueue.AddToUser(notification.UserId, "NotificationReceived", notification);
        }

        realtimeEventQueue.AddToOperations(
            "NewOrder",
            new NewOrderRealtimeEvent(
                order.Id,
                order.Code,
                order.Status,
                new DateTimeOffset(order.OrderDate, TimeSpan.Zero)));

        await transaction.CommitAsync(cancellationToken);
        await realtimeEventQueue.DispatchAsync(cancellationToken);

        return await MapOrderAsync(order, cancellationToken);
    }

    private async Task CreateOrderStockTransactionAsync(
        Order order,
        IReadOnlyCollection<OrderDetail> details,
        string transactionType,
        string notes,
        Guid? createdByUserId,
        CancellationToken cancellationToken)
    {
        var result = await stockTransactionService.CreateAsync(
            new CreateStockTransactionRequest
            {
                WarehouseId = await ResolveWarehouseIdAsync(order.WarehouseId, cancellationToken),
                TransactionType = transactionType,
                ReferenceType = "Order",
                ReferenceId = order.Id,
                Notes = notes,
                Lines = details.Select(item => new CreateStockTransactionLineRequest
                {
                    ProductId = item.ProductId,
                    Quantity = item.Quantity
                }).ToArray()
            },
            createdByUserId,
            cancellationToken);

        if (!result.Succeeded)
        {
            throw new InvalidOperationException(string.Join(" ", result.Errors));
        }
    }

    private async Task ApplyReservationChangesAsync(
        Guid? oldWarehouseId,
        IReadOnlyCollection<OrderDetail> oldDetails,
        Guid? newWarehouseId,
        IReadOnlyCollection<OrderDetail> newDetails,
        CancellationToken cancellationToken)
    {
        if (oldDetails.Count == 0 && newDetails.Count == 0)
        {
            return;
        }

        var changes = new Dictionary<(Guid WarehouseId, Guid ProductId), decimal>();

        if (oldDetails.Count > 0)
        {
            var warehouseId = await ResolveWarehouseIdAsync(oldWarehouseId, cancellationToken);
            foreach (var detail in oldDetails)
            {
                var key = (warehouseId, detail.ProductId);
                changes[key] = changes.GetValueOrDefault(key) - detail.Quantity;
            }
        }

        if (newDetails.Count > 0)
        {
            var warehouseId = await ResolveWarehouseIdAsync(newWarehouseId, cancellationToken);
            foreach (var detail in newDetails)
            {
                var key = (warehouseId, detail.ProductId);
                changes[key] = changes.GetValueOrDefault(key) + detail.Quantity;
            }
        }

        var warehouseIds = changes.Keys.Select(key => key.WarehouseId).Distinct().ToArray();
        var productIds = changes.Keys.Select(key => key.ProductId).Distinct().ToArray();
        var inventories = await dbContext.Inventories
            .Where(item => warehouseIds.Contains(item.WarehouseId) &&
                           productIds.Contains(item.ProductId))
            .ToListAsync(cancellationToken);
        var inventoryByKey = inventories.ToDictionary(
            item => (item.WarehouseId, item.ProductId));
        var productThresholds = await dbContext.Products
            .AsNoTracking()
            .Where(item => productIds.Contains(item.Id))
            .Select(item => new { item.Id, item.Code, item.Name, item.MinStockAlert })
            .ToDictionaryAsync(item => item.Id, cancellationToken);
        var warehouseNames = await dbContext.Warehouses
            .AsNoTracking()
            .Where(item => warehouseIds.Contains(item.Id))
            .ToDictionaryAsync(item => item.Id, item => item.Name, cancellationToken);
        var updatedReservations = new List<(Inventory Inventory, decimal ReservedQuantity)>();
        var lowStockAlerts = new List<LowStockRealtimeEvent>();

        foreach (var (key, change) in changes)
        {
            if (change == 0)
            {
                continue;
            }

            if (!inventoryByKey.TryGetValue(key, out var inventory))
            {
                throw new InvalidOperationException(
                    $"Sản phẩm {key.ProductId} chưa có tồn kho tại kho được chọn.");
            }

            var reservedQuantity = inventory.ReservedQuantity + change;
            if (reservedQuantity < 0)
            {
                throw new InvalidOperationException(
                    $"Số lượng giữ chỗ của sản phẩm {key.ProductId} không hợp lệ.");
            }

            if (reservedQuantity > inventory.Quantity)
            {
                throw new InvalidOperationException(
                    $"Sản phẩm {key.ProductId} không đủ tồn khả dụng trong kho.");
            }

            updatedReservations.Add((inventory, reservedQuantity));
            var availableBefore = inventory.Quantity - inventory.ReservedQuantity;
            var availableAfter = inventory.Quantity - reservedQuantity;
            var product = productThresholds[key.ProductId];
            if (availableBefore > product.MinStockAlert &&
                availableAfter <= product.MinStockAlert)
            {
                lowStockAlerts.Add(new LowStockRealtimeEvent(
                    product.Id,
                    product.Code,
                    product.Name,
                    key.WarehouseId,
                    warehouseNames[key.WarehouseId],
                    availableAfter,
                    product.MinStockAlert));
            }
        }

        foreach (var (inventory, reservedQuantity) in updatedReservations)
        {
            inventory.ReservedQuantity = reservedQuantity;
        }

        await lowStockNotificationPublisher.EnqueueAsync(lowStockAlerts, cancellationToken);
    }

    private async Task<List<OrderDetail>> BuildOrderDetailsAsync(
        Guid orderId,
        IReadOnlyCollection<OrderItemRequest> items,
        CancellationToken cancellationToken,
        IReadOnlyDictionary<Guid, decimal?>? existingCostSnapshots = null)
    {
        if (items.Count == 0)
        {
            throw new ArgumentException("Đơn hàng phải có ít nhất một sản phẩm.");
        }

        if (items.Any(item => item.ProductId == Guid.Empty || item.Quantity <= 0))
        {
            throw new ArgumentException(
                "Sản phẩm và số lượng trong đơn hàng không hợp lệ.");
        }

        var productIds = items.Select(item => item.ProductId).ToList();

        if (productIds.Distinct().Count() != productIds.Count)
        {
            throw new ArgumentException(
                "Một sản phẩm chỉ được xuất hiện một lần trong đơn hàng.");
        }

        var products = await dbContext.Products
            .AsNoTracking()
            .Where(product => productIds.Contains(product.Id))
            .ToListAsync(cancellationToken);

        if (products.Count != productIds.Count)
        {
            throw new ArgumentException("Có sản phẩm không tồn tại.");
        }

        if (products.Any(product => !product.IsActive))
        {
            throw new ArgumentException(
                "Không thể thêm sản phẩm đang ngừng kinh doanh vào đơn hàng.");
        }

        var productById = products.ToDictionary(product => product.Id);

        return items.Select(item =>
        {
            var product = productById[item.ProductId];
            var totalPrice = product.SellingPrice * item.Quantity;

            return new OrderDetail
            {
                Id = Guid.NewGuid(),
                OrderId = orderId,
                ProductId = product.Id,
                Quantity = item.Quantity,
                UnitPrice = product.SellingPrice,
                UnitCostSnapshot = existingCostSnapshots is not null &&
                                   existingCostSnapshots.TryGetValue(product.Id, out var existingCost) &&
                                   existingCost.HasValue
                    ? existingCost
                    : product.CostPrice,
                Discount = 0,
                TotalPrice = totalPrice
            };
        }).ToList();
    }

    private async Task ValidateCustomerAsync(
        Guid? customerId,
        CancellationToken cancellationToken)
    {
        if (!customerId.HasValue)
        {
            return;
        }

        var customerExists = await dbContext.Customers
            .AsNoTracking()
            .AnyAsync(customer => customer.Id == customerId.Value, cancellationToken);

        if (!customerExists)
        {
            throw new ArgumentException("Khách hàng không tồn tại.");
        }
    }

    private async Task EnsureAvailableStockAsync(
        Guid warehouseId,
        IReadOnlyCollection<OrderDetail> details,
        CancellationToken cancellationToken)
    {
        var productIds = details.Select(item => item.ProductId).ToArray();
        var productNames = await dbContext.Products
            .AsNoTracking()
            .Where(product => productIds.Contains(product.Id))
            .ToDictionaryAsync(product => product.Id, product => product.Name, cancellationToken);
        var inventories = await dbContext.Inventories
            .AsNoTracking()
            .Where(item => item.WarehouseId == warehouseId &&
                           productIds.Contains(item.ProductId))
            .ToDictionaryAsync(item => item.ProductId, cancellationToken);

        foreach (var detail in details)
        {
            if (!inventories.TryGetValue(detail.ProductId, out var inventory) ||
                inventory.Quantity - inventory.ReservedQuantity < detail.Quantity)
            {
                throw new InvalidOperationException(
                    $"Sản phẩm {productNames.GetValueOrDefault(detail.ProductId, detail.ProductId.ToString())} không đủ tồn khả dụng trong kho.");
            }
        }
    }

    private async Task<(Coupon? Coupon, decimal DiscountAmount)> CalculateCouponDiscountAsync(
        string? code,
        decimal subTotal,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            return (null, 0m);
        }

        var normalizedCode = code.Trim().ToUpperInvariant();
        var coupon = await dbContext.Coupons
            .SingleOrDefaultAsync(
                item => item.Code.ToUpper() == normalizedCode,
                cancellationToken);
        if (coupon is null || !coupon.IsActive)
        {
            throw new ArgumentException("Mã giảm giá không tồn tại hoặc đã bị vô hiệu hóa.");
        }

        var now = DateTime.UtcNow;
        if (now < coupon.StartDate || now > coupon.EndDate)
        {
            throw new ArgumentException("Mã giảm giá chưa có hiệu lực hoặc đã hết hạn.");
        }

        if (coupon.MinOrderAmount.HasValue && subTotal < coupon.MinOrderAmount.Value)
        {
            throw new ArgumentException(
                $"Đơn hàng chưa đạt giá trị tối thiểu {coupon.MinOrderAmount.Value:0.##}.");
        }

        if (coupon.UsageLimit.HasValue && coupon.UsedCount >= coupon.UsageLimit.Value)
        {
            throw new ArgumentException("Mã giảm giá đã hết lượt sử dụng.");
        }

        return (coupon, CalculateCouponDiscountAmount(coupon, subTotal));
    }

    private async Task<(Coupon? Coupon, decimal DiscountAmount)> ResolveCouponDiscountAsync(
        string? couponCode,
        bool autoApplyBest,
        IReadOnlyCollection<CouponOptionResponse> availableCoupons,
        decimal subTotal,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(couponCode))
        {
            return await CalculateCouponDiscountAsync(
                couponCode,
                subTotal,
                cancellationToken);
        }

        if (!autoApplyBest)
        {
            return (null, 0m);
        }

        var bestCoupon = availableCoupons.FirstOrDefault();
        return bestCoupon is null
            ? (null, 0m)
            : await CalculateCouponDiscountAsync(
                bestCoupon.Code,
                subTotal,
                cancellationToken);
    }

    private async Task<IReadOnlyCollection<CouponOptionResponse>>
        GetEligibleCouponOptionsAsync(
            decimal subTotal,
            CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        var coupons = await dbContext.Coupons
            .AsNoTracking()
            .Where(coupon =>
                coupon.IsActive &&
                coupon.StartDate <= now &&
                coupon.EndDate >= now &&
                (!coupon.UsageLimit.HasValue ||
                 coupon.UsedCount < coupon.UsageLimit.Value) &&
                (!coupon.MinOrderAmount.HasValue ||
                 subTotal >= coupon.MinOrderAmount.Value))
            .ToListAsync(cancellationToken);

        return coupons
            .Select(coupon => new CouponOptionResponse(
                coupon.Code,
                coupon.Description,
                coupon.DiscountType,
                coupon.DiscountValue,
                coupon.MinOrderAmount,
                coupon.MaxDiscount,
                CalculateCouponDiscountAmount(coupon, subTotal)))
            .OrderByDescending(coupon => coupon.DiscountAmount)
            .ThenBy(coupon => coupon.Code)
            .ToArray();
    }

    private static decimal CalculateCouponDiscountAmount(
        Coupon coupon,
        decimal subTotal)
    {
        var discountAmount = coupon.DiscountType.ToUpperInvariant() switch
        {
            "PERCENT" => subTotal * coupon.DiscountValue / 100m,
            "FIXED" => coupon.DiscountValue,
            _ => throw new ArgumentException("Loại giảm giá của mã không được hỗ trợ.")
        };
        if (coupon.MaxDiscount.HasValue)
        {
            discountAmount = Math.Min(discountAmount, coupon.MaxDiscount.Value);
        }

        return Math.Clamp(discountAmount, 0m, subTotal);
    }

    private async Task<decimal> ValidateOnlineInformationAsync(
        Guid customerId,
        Guid shippingAddressId,
        Guid shippingMethodId,
        CancellationToken cancellationToken)
    {
        var addressExists = await dbContext.Addresses
            .AsNoTracking()
            .AnyAsync(
                address => address.Id == shippingAddressId &&
                           address.CustomerId == customerId,
                cancellationToken);

        if (!addressExists)
        {
            throw new ArgumentException(
                "Địa chỉ giao hàng không thuộc khách hàng đã chọn.");
        }

        var shippingMethod = await dbContext.ShippingMethods
            .AsNoTracking()
            .SingleOrDefaultAsync(
                method => method.Id == shippingMethodId && method.IsActive,
                cancellationToken);

        if (shippingMethod is null)
        {
            throw new ArgumentException(
                "Phương thức giao hàng không tồn tại hoặc đã ngừng hoạt động.");
        }

        return shippingMethod.Fee;
    }

    private async Task<OrderResponse> MapOrderAsync(
        Order order,
        CancellationToken cancellationToken)
    {
        var details = await (
            from detail in dbContext.OrderDetails.AsNoTracking()
            join product in dbContext.Products.AsNoTracking()
                on detail.ProductId equals product.Id
            where detail.OrderId == order.Id
            orderby detail.Id
            select new OrderDetailResponse(
                detail.Id,
                product.Id,
                product.Code,
                product.Name,
                detail.Quantity,
                detail.UnitPrice,
                detail.Discount,
                detail.TotalPrice))
            .ToListAsync(cancellationToken);
        var payment = await dbContext.Payments
            .AsNoTracking()
            .SingleOrDefaultAsync(item => item.OrderId == order.Id, cancellationToken);

        return MapOrder(order, details, payment);
    }

    private async Task<OrderListResponse> BuildOrderListResponseAsync(
        IQueryable<Order> ordersQuery,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var totalCount = await ordersQuery.CountAsync(cancellationToken);
        var skip = ((long)page - 1) * pageSize;
        var orders = skip > int.MaxValue
            ? new List<Order>()
            : await ordersQuery
                .OrderByDescending(order => order.OrderDate)
                .ThenByDescending(order => order.Id)
                .Skip((int)skip)
                .Take(pageSize)
                .ToListAsync(cancellationToken);

        var orderIds = orders.Select(order => order.Id).ToArray();
        var details = await (
            from detail in dbContext.OrderDetails.AsNoTracking()
            join product in dbContext.Products.AsNoTracking()
                on detail.ProductId equals product.Id
            where orderIds.Contains(detail.OrderId)
            orderby detail.OrderId, detail.Id
            select new
            {
                detail.OrderId,
                Response = new OrderDetailResponse(
                    detail.Id,
                    product.Id,
                    product.Code,
                    product.Name,
                    detail.Quantity,
                    detail.UnitPrice,
                    detail.Discount,
                    detail.TotalPrice)
            })
            .ToListAsync(cancellationToken);
        var detailsByOrder = details
            .GroupBy(item => item.OrderId)
            .ToDictionary(
                group => group.Key,
                group => (IReadOnlyCollection<OrderDetailResponse>)group
                    .Select(item => item.Response)
                    .ToArray());
        var paymentsByOrder = await dbContext.Payments
            .AsNoTracking()
            .Where(payment => orderIds.Contains(payment.OrderId))
            .ToDictionaryAsync(payment => payment.OrderId, cancellationToken);
        var responses = orders
            .Select(order => MapOrder(
                order,
                detailsByOrder.GetValueOrDefault(order.Id) ?? Array.Empty<OrderDetailResponse>(),
                paymentsByOrder.GetValueOrDefault(order.Id)))
            .ToArray();

        return new OrderListResponse(
            responses,
            page,
            pageSize,
            totalCount,
            (int)Math.Ceiling(totalCount / (double)pageSize));
    }

    private static OrderResponse MapOrder(
        Order order,
        IReadOnlyCollection<OrderDetailResponse> details,
        Payment? payment = null)
    {
        return new OrderResponse(
            order.Id,
            order.Code,
            order.WarehouseId,
            order.CustomerId,
            order.UserId,
            order.OrderDate,
            order.Status,
            order.ShippingAddressId,
            order.ShippingMethodId,
            order.SubTotal,
            order.DiscountAmount,
            order.ShippingFee,
            order.TotalAmount,
            order.Note,
            order.CouponId,
            details,
            payment?.PaymentMethod,
            payment?.Status);
    }

    private static bool CanChangeStatus(string currentStatus, string nextStatus)
    {
        return (currentStatus, nextStatus) switch
        {
            ("Pending", "Confirmed") => true,
            ("Pending", "Cancelled") => true,
            ("Confirmed", "Cancelled") => true,
            _ => false
        };
    }

    private async Task<Guid> ResolveWarehouseIdAsync(
        Guid? warehouseId,
        CancellationToken cancellationToken)
    {
        var warehouse = await dbContext.Warehouses
            .AsNoTracking()
            .Where(item => item.IsActive &&
                           (warehouseId.HasValue
                               ? item.Id == warehouseId.Value
                               : item.IsDefault))
            .Select(item => item.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (warehouse == Guid.Empty)
        {
            throw new ArgumentException("Kho xuất không tồn tại hoặc chưa có kho mặc định đang hoạt động.");
        }

        return warehouse;
    }

    private static string GenerateOrderCode()
    {
        var suffix = Guid.NewGuid().ToString("N")[..6].ToUpperInvariant();
        return $"ORD-{DateTime.UtcNow:yyyyMMdd}-{suffix}";
    }

    private static string? CleanText(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static DateTime AsUtc(DateTime value) =>
        value.Kind == DateTimeKind.Unspecified
            ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
            : value.ToUniversalTime();
}