Danh sách 26 bảng chính

Chi tiết các bảng quan trọng (cột chính)
1. Roles

    Id (PK)
    Name (Admin, Manager, Staff, Customer)
    Description
    CreatedAt

2. Permissions

    Code (PK, mã ổn định theo module.action)
    Name, Description
    Module, Action

3. RolePermissions

    RoleId (FK → Roles.Id)
    PermissionCode (FK → Permissions.Code)
    Primary Key composite (RoleId + PermissionCode)

    Danh mục permission được khai báo/seed từ code; Admin có toàn quyền.

4. Users

    Id (PK, Guid hoặc int)
    UserName, Email, PasswordHash
    FullName, PhoneNumber
    Avatar, IsActive
    CreatedAt, UpdatedAt
    (Có thể liên kết với Employees hoặc Customers)

5. UserRoles

    UserId (FK)
    RoleId (FK)
    Primary Key composite

6. Categories

    Id, Name, Description
    ParentId (tự tham chiếu – danh mục con)
    Image, IsActive, SortOrder

7. Units

    Id, Name (Kg, Gram, Bó, Thùng, Gói, Lít…)
    Symbol, Description

8. Products

    Id, Code (SKU), Name
    CategoryId (FK), UnitId (FK)
    Description, ShortDescription
    CostPrice, SellingPrice
    MinStockAlert (cảnh báo tồn thấp)
    ExpiryDays (hạn sử dụng ước tính)
    IsActive, IsFeatured
    CreatedAt, UpdatedAt

9. ProductImages

    Id, ProductId (FK)
    ImageUrl, IsMain, SortOrder

10. Suppliers

    Id, Code, Name
    ContactPerson, Phone, Email, Address
    TaxCode, IsActive, Notes

11. Warehouses

    Id, Name, Address, Phone
    IsDefault, IsActive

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

15. PurchaseOrderDetails

    Id, PurchaseOrderId (FK), ProductId (FK)
    Quantity, UnitPrice, TotalPrice
    ReceivedQuantity

16. Customers

    Id, UserId (FK nullable – nếu khách có tài khoản)
    FullName, Phone, Email
    Gender, DateOfBirth, LoyaltyPoints
    Notes

17. Addresses

    Id, CustomerId (FK) hoặc UserId
    ReceiverName, Phone
    Province, District, Ward, DetailAddress
    IsDefault

18. Orders

    Id, Code, CustomerId (FK nullable)
    WarehouseId (FK nullable – kho xuất)
    UserId (nhân viên tạo đơn – nếu bán tại quầy)
    OrderDate, Status (Pending, Confirmed, Shipping, Completed, Cancelled)
    ShippingAddressId (FK)
    ShippingMethodId (FK)
    SubTotal, DiscountAmount, ShippingFee, TotalAmount
    Note, CouponId (FK nullable)

19. OrderDetails

    Id, OrderId (FK), ProductId (FK)
    Quantity, UnitPrice, Discount, TotalPrice

20. Payments

    Id, OrderId (FK)
    PaymentMethod (Cash, BankTransfer, Momo, VNPay…)
    Amount, Status, TransactionCode
    PaidAt, Notes

21. ShippingMethods

    Id, Name, Description, Fee, EstimatedDays
    IsActive

22. Deliveries

    Id, OrderId (FK)
    TrackingCode, ShipperName, ShipperPhone
    Status, ShippedAt, DeliveredAt, Notes

23. Coupons

    Id, Code, Description
    DiscountType (Percent / Fixed), DiscountValue
    MinOrderAmount, MaxDiscount
    StartDate, EndDate, UsageLimit, UsedCount
    IsActive

24. ProductReviews

    Id, ProductId (FK), CustomerId (FK)
    Rating (1-5), Comment, IsApproved
    CreatedAt

25. Notifications

    Id, UserId (FK)
    Title, Content, Type
    IsRead, CreatedAt

26. AuditLogs

    Id, UserId, Action, TableName, RecordId
    OldValue, NewValue, IpAddress, CreatedAt


Quan hệ chính (tóm tắt)

    Users ↔ Roles (nhiều-nhiều qua UserRoles)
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