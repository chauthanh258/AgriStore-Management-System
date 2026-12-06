Danh sách 27 bảng chính

`ShippingMethods`, `Notifications` và `AuditLogs` đã có API tương ứng.
`AuditLogs` chỉ hỗ trợ tra cứu; Notification được giới hạn theo chủ sở hữu
ngoại trừ các API quản trị. Các thông báo và sự kiện đơn hàng/tồn kho được
đẩy realtime qua SignalR tại `/hubs/live-events`.

Chi tiết các bảng quan trọng (cột chính)
1. Roles

    Id (PK, Guid), Name, NormalizedName
    Description
    CreatedAt, ConcurrencyStamp

2. Permissions

    Code (PK, mã ổn định theo module.action; tối đa 100 ký tự)
    Name, Description
    Module, Action

3. RolePermissions

    RoleId (FK → Roles.Id)
    PermissionCode (FK → Permissions.Code)
    Primary Key composite (RoleId + PermissionCode)

    Danh mục permission được khai báo/seed từ code; Admin có toàn quyền.
    Xóa Role sẽ xóa các liên kết RolePermissions; Permission đang được dùng
    không thể xóa do FK Restrict.

4. Users

    Id (PK, Guid), UserName, NormalizedUserName, Email, NormalizedEmail
    PasswordHash, EmailConfirmed, PhoneNumber, PhoneNumberConfirmed
    FullName, Avatar, IsActive, MustChangePassword
    CreatedAt, UpdatedAt, SecurityStamp, ConcurrencyStamp
    Email là duy nhất; tài khoản Customer có thể liên kết với Customers.UserId.

5. UserRoles

    UserId (FK)
    RoleId (FK)
    Primary Key composite

6. Categories

    Id, Name, Description
    ParentId (tự tham chiếu – danh mục con)
    Image, IsActive, SortOrder
    Name duy nhất; xóa danh mục cha bị chặn khi còn danh mục con.

7. Units

    Id, Name (Kg, Gram, Bó, Thùng, Gói, Lít…)
    Symbol, Description
    Name duy nhất.

8. Products

    Id, Code (SKU), Name
    CategoryId (FK), UnitId (FK)
    Description, ShortDescription
    CostPrice, SellingPrice
    MinStockAlert (cảnh báo tồn thấp)
    ExpiryDays (hạn sử dụng ước tính)
    IsActive, IsFeatured
    CreatedAt, UpdatedAt
    Code duy nhất; giá vốn và tồn cảnh báo không âm, giá bán phải dương;
    ExpiryDays nếu có phải lớn hơn 0.

9. ProductImages

    Id, ProductId (FK)
    ImageUrl, IsMain, SortOrder
    Mỗi sản phẩm tối đa một ảnh chính; xóa Product sẽ xóa ảnh.

10. Suppliers

    Id, Code, Name
    ContactPerson, Phone, Email, Address
    TaxCode, IsActive, Notes
    Code duy nhất.

11. Warehouses

    Id, Name, Address, Phone
    IsDefault, IsActive
    Name duy nhất.

12. Inventories

    Id, ProductId (FK), WarehouseId (FK)
    Quantity (số lượng hiện tại)
    ReservedQuantity (đang giữ cho đơn hàng)
    Unique (ProductId + WarehouseId)

13. StockTransactions

    Id, BatchId, ProductId, WarehouseId
    TransactionType (Import, Export, Count, Adjust)
    Quantity (delta), QuantityBefore, QuantityAfter, CountedQuantity
    ReferenceType, ReferenceId (liên kết đơn nhập/đơn bán)
    Notes, CreatedBy, CreatedAt

    Các dòng có cùng BatchId thuộc cùng một phiếu giao dịch kho.

14. PurchaseOrders

    Id, Code, SupplierId (FK)
    WarehouseId (FK)
    OrderDate, ExpectedDate, Status (Draft, Ordered, Received, Cancelled)
    TotalAmount, Notes, CreatedBy
    Code duy nhất; xóa Supplier hoặc Warehouse đang được tham chiếu bị chặn.

15. PurchaseOrderDetails

    Id, PurchaseOrderId (FK), ProductId (FK)
    Quantity, UnitPrice, TotalPrice
    ReceivedQuantity
    Xóa PurchaseOrder sẽ xóa các detail; Product đang được tham chiếu không
    thể xóa vật lý.

16. Customers

    Id, UserId (FK nullable – nếu khách có tài khoản)
    FullName, Phone, Email
    Gender, DateOfBirth, LoyaltyPoints, Segment (nhãn thủ công, tối đa 100 ký tự)
    Notes
    Phone duy nhất; xóa User đặt UserId thành null.

17. LoyaltyPointTransactions

    Id, CustomerId (FK → Customers.Id), CreatedBy (FK nullable → Users.Id)
    ChangePoints (số thay đổi có dấu), BalanceAfter, Reason, CreatedAt
    Không cho phép số điểm bằng 0 hoặc số dư sau điều chỉnh âm.
    Số dư dương đã có được ghi nhận một lần là số dư mở đầu khi nâng cấp schema.
    Lịch sử không cho xóa Customer đã có giao dịch điểm.

18. Addresses

    Id, CustomerId (FK → Customers.Id)
    ReceiverName, Phone
    Province, District, Ward, DetailAddress
    IsDefault
    Địa chỉ luôn thuộc một Customer; xóa Customer sẽ xóa địa chỉ.

19. Orders

    Id, Code, CustomerId (FK nullable), UserId (FK nullable)
    WarehouseId (nullable; hiện là cột không cấu hình FK trong model)
    OrderDate, Status (Pending, Confirmed, Shipping, Completed, Cancelled)
    ShippingAddressId (FK)
    ShippingMethodId (FK)
    SubTotal, DiscountAmount, ShippingFee, TotalAmount
    Note, CouponId (FK nullable)
    Code duy nhất; xóa Customer/User/Address/ShippingMethod/Coupon đặt FK
    tương ứng thành null.

20. OrderDetails

    Id, OrderId (FK), ProductId (FK)
    Quantity, UnitPrice, UnitCostSnapshot (nullable), Discount, TotalPrice
    Snapshot giá vốn được ghi nhận cho đơn mới; đơn cũ không backfill giá vốn
    hiện tại vì không phản ánh chính xác dữ liệu lịch sử.
    Xóa Order sẽ xóa detail; Product đang được tham chiếu không thể xóa vật lý.

21. Payments

    Id, OrderId (FK)
    PaymentMethod (string; API hiện nhận Cash, BankTransfer, CashOnDelivery)
    Amount, Status, TransactionCode
    PaidAt, Notes
    Mỗi Order tối đa một Payment; xóa Order sẽ xóa Payment.

22. ShippingMethods

    Id, Name, Description, Fee, EstimatedDays
    IsActive
    Name duy nhất.

23. Deliveries

    Id, OrderId (FK)
    TrackingCode, ShipperName, ShipperPhone
    Status, ShippedAt, DeliveredAt, Notes
    Mỗi Order tối đa một Delivery; xóa Order sẽ xóa Delivery.

24. Coupons

    Id, Code, Description
    DiscountType (Percent / Fixed), DiscountValue
    MinOrderAmount, MaxDiscount
    StartDate, EndDate, UsageLimit, UsedCount
    IsActive
    Code duy nhất.

25. ProductReviews

    Id, ProductId (FK), CustomerId (FK)
    Rating (1-5), Comment, IsApproved
    CreatedAt
    Mỗi customer chỉ có một review cho mỗi product; Rating giới hạn 1–5;
    xóa Product hoặc Customer sẽ xóa review.

26. Notifications

    Id, UserId (FK)
    Title, Content, Type, ActionUrl (đường dẫn nội bộ tùy chọn)
    IsRead, CreatedAt
    Xóa User sẽ xóa notification.

27. AuditLogs

    Id, UserId, Action, TableName, RecordId
    OldValue, NewValue, IpAddress, CreatedAt
    Xóa User đặt UserId thành null.


Quan hệ chính (tóm tắt)

    Users ↔ Roles (nhiều-nhiều qua UserRoles)
    Roles ↔ Permissions (nhiều-nhiều qua RolePermissions)
    Products → Categories, Units
    Products ↔ ProductImages (1-n)
    Inventories → Products + Warehouses
    StockTransactions → Products + Warehouses
    PurchaseOrders → Suppliers + Warehouses
    PurchaseOrderDetails → PurchaseOrders + Products
    Orders → Customers + Users + Addresses + ShippingMethods + Coupons
    OrderDetails → Orders + Products
    Payments → Orders
    Deliveries → Orders
    ProductReviews → Products + Customers