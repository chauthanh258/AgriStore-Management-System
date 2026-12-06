using System.Data;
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
        int page,
        int pageSize,
        CancellationToken cancellationToken,
        Guid? orderId = null)
    {
        page = Math.Max(page, 1);
        pageSize = Math.Clamp(pageSize, 1, MaxPageSize);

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
        if (orderId.HasValue)
        {
            ordersQuery = ordersQuery.Where(order => order.Id == orderId.Value);
        }

        return await BuildOrderListResponseAsync(
            ordersQuery,
            page,
            pageSize,
            cancellationToken);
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
        if (request.ShippingAddressId == Guid.Empty ||
            request.ShippingMethodId == Guid.Empty)
        {
            throw new ArgumentException(
                "Đơn online phải có khách hàng, địa chỉ và phương thức giao hàng.");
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

        return await CreateAsync(
            customerId.Value,
            request.WarehouseId,
            request.ShippingAddressId,
            request.ShippingMethodId,
            request.Note,
            request.Items,
            "Pending",
            createdByUserId,
            cancellationToken);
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

            order.CustomerId = request.CustomerId;
            order.WarehouseId = await ResolveWarehouseIdAsync(request.WarehouseId, cancellationToken);
            order.ShippingAddressId = request.ShippingAddressId;
            order.ShippingMethodId = request.ShippingMethodId;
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

        var code = request.Code.Trim();
        var coupon = await dbContext.Coupons
            .SingleOrDefaultAsync(
                item => item.Code.ToUpper() == code.ToUpper(),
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

        if (coupon.MinOrderAmount.HasValue && order.SubTotal < coupon.MinOrderAmount.Value)
        {
            throw new ArgumentException(
                $"Đơn hàng chưa đạt giá trị tối thiểu {coupon.MinOrderAmount.Value:0.##}.");
        }

        var discountAmount = coupon.DiscountType.ToUpperInvariant() switch
        {
            "PERCENT" => order.SubTotal * coupon.DiscountValue / 100m,
            "FIXED" => coupon.DiscountValue,
            _ => throw new ArgumentException("Loại giảm giá của mã không được hỗ trợ.")
        };

        if (coupon.MaxDiscount.HasValue)
        {
            discountAmount = Math.Min(discountAmount, coupon.MaxDiscount.Value);
        }

        discountAmount = Math.Clamp(discountAmount, 0m, order.SubTotal);

        if (coupon.UsageLimit.HasValue && coupon.UsedCount >= coupon.UsageLimit.Value)
        {
            throw new ArgumentException("Mã giảm giá đã hết lượt sử dụng.");
        }

        coupon.UsedCount++;
        order.CouponId = coupon.Id;
        order.DiscountAmount = discountAmount;
        order.TotalAmount = order.SubTotal - discountAmount + order.ShippingFee;

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return await MapOrderAsync(order, cancellationToken);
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
        CancellationToken cancellationToken)
    {
        await ValidateCustomerAsync(customerId, cancellationToken);

        var shippingFee = 0m;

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
            Note = CleanText(note),
            DiscountAmount = 0,
            ShippingFee = shippingFee
        };

        var details = await BuildOrderDetailsAsync(
            order.Id,
            items,
            cancellationToken);

        order.SubTotal = details.Sum(item => item.TotalPrice);
        order.TotalAmount = order.SubTotal + order.ShippingFee;

        await using var transaction = await dbContext.Database.BeginTransactionAsync(
            IsolationLevel.Serializable,
            cancellationToken);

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

        return MapOrder(order, details);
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
        var responses = orders
            .Select(order => MapOrder(
                order,
                detailsByOrder.GetValueOrDefault(order.Id) ?? Array.Empty<OrderDetailResponse>()))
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
        IReadOnlyCollection<OrderDetailResponse> details)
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
            details);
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