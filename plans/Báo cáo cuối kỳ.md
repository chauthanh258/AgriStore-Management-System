TRƯỜNG ĐẠI HỌC SÀI GÒN
KHOA CÔNG NGHỆ THÔNG TIN
HỌC PHẦN: CÔNG NGHỆ .NET

BÁO CÁO ĐỒ ÁN 
TÊN ĐỀ TÀI: Hệ thống Quản trị & Bán hàng Nông sản Sạch AgriStore (AgriStore Management System)

Giảng viên hướng dẫn: ……………………………………
Nhóm: ……
Thành viên (MSSV – Họ tên – Lớp):
- …………………………………………………………………………
- …………………………………………………………………………
- …………………………………………………………………………
- …………………………………………………………………………
- …………………………………………………………………………
- …………………………………………………………………………
- …………………………………………………………………………

TP. Hồ Chí Minh, tháng 12 năm 2026
NHẬN XÉT CỦA GIẢNG VIÊN 
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
		
MỤC LỤC 

CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI & CÔNG NGHỆ.
1.1 Bối cảnh và lý do chọn đề tài
Trình bày ngắn gọn bối cảnh, nhu cầu và lý do chọn đề tài.
1.2 Mục tiêu
Mục tiêu cho người mua (end-user): xem sản phẩm, tìm kiếm, giỏ hàng, đặt hàng, lịch sử mua hàng…
Mục tiêu cho quản trị (admin): quản lý sản phẩm/loại, nhập hàng theo lô, quản lý đơn hàng, tồn kho, báo cáo…
1.3 Phạm vi thực hiện
Nêu rõ phạm vi chức năng nhóm thực hiện và các phần không thực hiện (nếu có).
1.4 Công nghệ sử dụng
Ngôn ngữ: C# (Backend), TypeScript (Frontend)
Framework Backend: ASP.NET Core 10 Web API, Entity Framework Core 10
Framework Frontend: Next.js 16 (App Router), React 19
Cơ sở dữ liệu: PostgreSQL (Npgsql provider)
Authentication: ASP.NET Core Identity + JWT (Access token 15 phút, Refresh token 7 ngày trong HttpOnly cookie)
Styling: Tailwind CSS 4
UI Components: shadcn/ui pattern, Lucide React icons
Charts: Recharts
State Management: TanStack Query (React Query), React Context
Validation: FluentValidation (Backend), Zod/Client-side (Frontend)
Image Storage: Cloudinary
Testing: xUnit, WebApplicationFactory (Integration tests)
API Documentation: Swagger/OpenAPI
Triển khai: Local development (Backend: http://localhost:5274, Frontend: http://localhost:3000), Cloud-ready
1.5 Kế hoạch thực hiện và phân công
Bảng phân công (có thể điều chỉnh theo nhóm):
STT	Thành viên	Nhiệm vụ	% đóng góp
1	[Thành viên 1]	Backend: Auth, Identity, RBAC, Product Service	20%
2	[Thành viên 2]	Backend: Order, Inventory, Purchase Order, Reports	20%
3	[Thành viên 3]	Frontend: User pages (Home, Product, Cart, Checkout, Account)	20%
4	[Thành viên 4]	Frontend: Admin Dashboard, Products, Orders, Inventory, Reports	20%
5	[Thành viên 5]	Database design, Migration, Seeding, Testing, CI/CD	20%

CHƯƠNG 2. PHÂN TÍCH & THIẾT KẾ.
2.1. PHÂN TÍCH HỆ THỐNG.
2.1.1 Đối tượng sử dụng
Khách (guest): xem danh sách sản phẩm, xem chi tiết, tìm kiếm, lọc theo danh mục/giá…
Khách hàng (customer): đăng ký/đăng nhập, giỏ hàng, đặt hàng, xem lịch sử đơn hàng, cập nhật hồ sơ, đổi mật khẩu
Quản trị viên (admin): quản trị người dùng/phân quyền (RBAC), sản phẩm/loại/đơn vị, nhập hàng theo lô (Purchase Order), xử lý đơn hàng, giao hàng, thanh toán, tồn kho, báo cáo doanh thu/bán chạy/nhập-xuất-tồn
2.1.2 Danh sách chức năng
Tổng hợp chức năng theo 2 nhóm 
A. End-user (Storefront)
- Trang chủ: Hero banner, sản phẩm nổi bật, danh mục
- Danh sách sản phẩm: phân trang, tìm kiếm, lọc theo danh mục/đơn vị/giá/sản phẩm nổi bật, sắp xếp
- Chi tiết sản phẩm: gallery ảnh, panel mua hàng (chọn số lượng, thêm vào giỏ), mô tả, đánh giá
- Giỏ hàng: cập nhật số lượng, xóa, tính tổng, chuyển đến thanh toán
- Đặt hàng: chọn địa chỉ, phương thức giao hàng, phương thức thanh toán (COD, Chuyển khoản, Tiền mặt), áp dụng coupon
- Tài khoản: xem lịch sử đơn hàng, chi tiết đơn, cập nhật thông tin cá nhân, đổi mật khẩu
- Đăng ký/Đăng nhập: JWT với refresh token, portal riêng biệt (user/admin)

B. Admin (Dashboard & Management)
- Dashboard: KPI doanh thu, đơn hàng, cảnh báo tồn kho thấp, biểu đồ doanh thu theo ngày/tuần/tháng
- Quản lý sản phẩm: CRUD, upload ảnh (Cloudinary), kích hoạt/ẩn, sản phẩm nổi bật, thuộc tính nông nghiệp (xuất xứ, ngày thu hoạch, chứng nhận, nhiệt độ bảo quản, mùa vụ)
- Quản lý danh mục: CRUD, phân cấp (cha/con), sắp xếp, kích hoạt/ẩn
- Quản lý đơn vị tính: CRUD
- Quản lý đơn hàng: xem danh sách, lọc theo trạng thái, xem chi tiết, cập nhật trạng thái (Pending→Confirmed→Shipping→Completed/Cancelled)
- Quản lý nhập hàng (Purchase Order): tạo phiếu nhập từ nhà cung cấp, nhận hàng (cập nhật tồn kho theo FIFO), theo dõi số lượng đã nhận
- Quản lý tồn kho: xem tồn kho theo kho/sản phẩm, cảnh báo dưới ngưỡng, điều chỉnh tồn kho
- Quản lý khách hàng: xem danh sách, thông tin, sổ địa chỉ
- Quản lý nhân viên (Staff): tạo tài khoản, gán vai trò (Manager/Staff), khóa/mở, đặt lại mật khẩu
- Phân quyền (RBAC): Role, Permission, gán permission cho role, policy-based authorization
- Báo cáo: Doanh thu (theo ngày/tuần/tháng/năm, nhóm theo sản phẩm/danh mục), Sản phẩm bán chạy, Nhập - Xuất - Tồn
- Quản lý voucher/coupon: CRUD, loại giảm giá (phần trăm/cố định), điều kiện áp dụng
- Quản lý đánh giá sản phẩm: duyệt/ẩn đánh giá
- Thông báo: gửi/thông báo cho người dùng

2.1.3 Đặc tả luồng thao tác (dạng chữ)
Chọn những chức năng quan trọng để mô tả chi tiết (tối thiểu 10 chức năng)
Mẫu 1 chức năng sẽ phải trình bày
Tên chức năng: Đăng nhập người dùng (User Login)
Mục tiêu: Xác thực người dùng và cấp access/refresh token
Người thực hiện: Khách hàng (Customer)
Dữ liệu vào: Email, Mật khẩu
Dữ liệu ra: Access Token (JWT, 15 phút), Refresh Token (HttpOnly cookie, 7 ngày), Thông tin user (id, email, roles, permissions, portal)
Điều kiện trước: Tài khoản đã đăng ký, EmailConfirmed = true, IsActive = true
Luồng chính: 
1. Client POST /api/auth/user/login với email/password
2. Server xác thực qua UserManager.CheckPasswordAsync
3. Kiểm tra portal claim (auth_portal = "user") và role Customer
4. Tạo access token (JWT) chứa claims: sub, email, roles, permissions, auth_portal, token_type=access
5. Tạo refresh token (random base64), lưu hash vào DB (hoặc stateless), set HttpOnly cookie
6. Trả về AuthResponse cho client
Luồng lỗi/ngoại lệ: Sai mật khẩu → 401 "Thông tin đăng nhập không chính xác"; Tài khoản bị khóa → 401 "Tài khoản không tồn tại hoặc đã bị khóa"; Sai portal (user login vào admin) → 403; Chưa xác thực email → 400
Quy tắc/ràng buộc: Access token 15 phút; Refresh token 7 ngày; Chỉ đăng nhập đúng portal; Password tối thiểu 8 ký tự, có chữ hoa, số

Tên chức năng: Đăng ký tài khoản (User Register)
Mục tiêu: Tạo tài khoản khách hàng mới
Người thực hiện: Khách (Guest)
Dữ liệu vào: Email, Mật khẩu, Xác nhận mật khẩu, Họ tên, Số điện thoại
Dữ liệu ra: RegisterResponse (userId, email, message)
Điều kiện trước: Email chưa tồn tại, Password hợp lệ
Luồng chính: 
1. Client POST /api/auth/register
2. Server validate FluentValidation
3. Tạo ApplicationUser, hash password, gán role "Customer"
4. Tạo bản ghi Customer liên kết UserId
5. Trả về thành công
Luồng lỗi/ngoại lệ: Email trùng → 409; Password yếu → 400; Validation error → 400

Tên chức năng: Xem danh sách sản phẩm (Product Listing)
Mục tiêu: Hiển thị sản phẩm với tìm kiếm, lọc, phân trang
Người thực hiện: Khách/Khách hàng
Dữ liệu vào: Query params (page, pageSize, search, categoryId, unitId, minPrice, maxPrice, isFeatured, isActive, sortBy, sortDirection)
Dữ liệu ra: ProductListResponse (items[], page, pageSize, totalCount, totalPages)
Điều kiện trước: -
Luồng chính: 
1. Client GET /api/products với query
2. ProductService.GetPagedAsync áp dụng filter, sort, pagination
3. Join Category, Unit để lấy tên; subquery lấy MainImageUrl
4. Trả về DTO ProductListItemResponse (có Origin, HarvestDate, Certifications, StorageTemp, SeasonalMonths)
Luồng lỗi/ngoại lệ: PageSize > 100 → clamp; Invalid sortBy → default "name"

Tên chức năng: Thêm sản phẩm vào giỏ hàng (Add to Cart)
Mục tiêu: Quản lý giỏ hàng phía client (localStorage) và server (đồng bộ khi login)
Người thực hiện: Khách/Khách hàng
Dữ liệu vào: ProductId, Quantity
Dữ liệu ra: Cart state cập nhật
Điều kiện trước: Sản phẩm IsActive = true, SellingPrice > 0
Luồng chính: 
1. Client thêm vào CartContext (localStorage)
2. Nếu đã login: sync lên server qua API (chưa implement full)
3. Cập nhật UI real-time
Luồng lỗi/ngoại lệ: Số lượng <= 0 → bỏ qua; Sản phẩm không tồn tại → toast error

Tên chức năng: Tạo đơn hàng (Create Order / Checkout)
Mục tiêu: Chuyển giỏ hàng thành đơn hàng, trừ tồn kho (ReservedQuantity)
Người thực hiện: Khách hàng (đã login)
Dữ liệu vào: ShippingAddressId, ShippingMethodId, PaymentMethod, CouponId (optional), Note
Dữ liệu ra: OrderResponse (orderId, code, totalAmount, status=Pending)
Điều kiện trước: Giỏ hàng không rỗng; Sản phẩm còn hàng (Quantity - ReservedQuantity >= cartQty); Địa chỉ hợp lệ
Luồng chính: 
1. Client POST /api/orders với OrderCreateRequest
2. OrderService.CreateAsync: validate stock, tính SubTotal/Discount/ShippingFee/TotalAmount
3. Tạo Order + OrderDetails; Cập nhật Inventory.ReservedQuantity += quantity
4. Tạo Payment record (status=Pending)
5. Xóa giỏ hàng sau khi đặt thành công
6. Trả về OrderResponse
Luồng lỗi/ngoại lệ: Hết hàng → 400 "Sản phẩm {name} chỉ còn {available}"; Coupon hết hạn/không áp dụng → 400; Validation → 400
Quy tắc/ràng buộc: Transaction DB; FIFO không áp dụng ở đây (chỉ reserve); Mã đơn tự sinh (ORD-{timestamp})

Tên chức năng: Nhập hàng theo lô - Purchase Order (Create & Receive)
Mục tiêu: Quản lý nhập kho từ nhà cung cấp, áp dụng FIFO cho xuất kho sau này
Người thực hiện: Admin/Manager/Staff
Dữ liệu vào (Create): SupplierId, WarehouseId, ExpectedDate, Details[{ProductId, Quantity, UnitPrice}]
Dữ liệu ra: PurchaseOrderResponse (code, status=Draft)
Luồng chính (Create): 
1. POST /api/purchase-orders → status=Draft
2. POST /api/purchase-orders/{id}/items → thêm chi tiết
3. PUT /api/purchase-orders/{id}/status → Ordered
Luồng chính (Receive): 
1. PUT /api/purchase-orders/{id}/receive với ReceivedDetails[{ProductId, ReceivedQuantity, BatchId?}]
2. Với mỗi dòng: tạo StockTransaction (TransactionType=Import, BatchId=giữ nguyên hoặc sinh mới)
3. Cập nhật Inventory.Quantity += ReceivedQuantity (FIFO: BatchId xác định thứ tự xuất sau)
4. Cập nhật PurchaseOrderDetail.ReceivedQuantity
5. Nếu tất cả detail ReceivedQuantity >= Quantity → status=Received
Luồng lỗi/ngoại lệ: ReceivedQuantity > Quantity còn thiếu → 400; Supplier/Warehouse không tồn tại → 400; Product không active → 400
Quy tắc/ràng buộc: BatchId nhóm các dòng cùng phiếu; FIFO ưu tiên BatchId cũ hơn khi xuất (StockTransaction.Export)

Tên chức năng: Xử lý đơn hàng - Cập nhật trạng thái (Order Processing)
Mục tiêu: Luồng duyệt/giao/hủy đơn hàng
Người thực hiện: Staff/Manager/Admin
Dữ liệu vào: OrderId, NewStatus (Confirmed/Shipping/Completed/Cancelled)
Dữ liệu ra: Order cập nhật
Luồng chính: 
1. PUT /api/orders/{id}/status
2. Validate transition: Pending→Confirmed, Confirmed→Shipping, Shipping→Completed, Any→Cancelled
3. Nếu Completed: Inventory.Quantity -= ReservedQuantity; Inventory.ReservedQuantity -= qty; Tạo StockTransaction Export (FIFO theo BatchId cũ nhất)
4. Nếu Cancelled: Inventory.ReservedQuantity -= qty; Hoàn tồn kho reserved
5. Tạo Delivery record khi Shipping; Tạo Payment khi Completed (nếu COD)
Luồng lỗi/ngoại lệ: Trạng thái không hợp lệ → 400; Hết hàng khi confirm → 400 (kiểm tra lại)
Quy tắc/ràng buộc: Chỉ Staff+ được quyền; Audit log ghi nhận thay đổi

Tên chức năng: Báo cáo doanh thu (Revenue Report)
Mục tiêu: Thống kê doanh thu theo thời gian, nhóm
Người thực hiện: Manager/Admin
Dữ liệu vào: fromDate, toDate, groupBy (day/week/month/year/product/category)
Dữ liệu ra: RevenueReportResponse (totalRevenue, paidOrderCount, items[{period, revenue, orderCount}])
Điều kiện trước: Có đơn hàng status=Completed/Paid
Luồng chính: 
1. GET /api/reports/revenue với query
2. ReportService.GetRevenueReportAsync: LINQ group by OrderDate, filter Status, sum TotalAmount
3. Trả về dữ liệu cho Recharts vẽ biểu đồ
Luồng lỗi/ngoại lệ: fromDate > toDate → 400; groupBy không hợp lệ → default day

Tên chức năng: Quản lý phân quyền RBAC (Role & Permission Management)
Mục tiêu: Phân quyền chi tiết theo module/action
Người thực hiện: Admin
Dữ liệu vào: RoleId, PermissionCodes[]
Dữ liệu ra: RolePermission mapping
Luồng chính: 
1. GET /api/permissions → danh sách PermissionCatalog (21 permissions, 5 modules: users, roles, products, catalog, operations, customers, reports)
2. POST /api/roles → tạo role mới
3. PUT /api/roles/{id}/permissions → gán permission
4. Middleware/Handler check Policy: [Authorize(Policy = "Permission:products.manage")]
5. AuthProvider frontend fetch permissions sau login, ẩn/hiện menu theo permission
Luồng lỗi/ngoại lệ: Permission không tồn tại → 400; Xóa role đang dùng → 409 (FK Restrict)
Quy tắc/ràng buộc: Admin có toàn quyền (bypass policy); DefaultRolePermissions seed cho Manager/Staff/Customer

Tên chức năng: Quản lý tồn kho & Cảnh báo (Inventory Management)
Mục tiêu: Theo dõi tồn kho real-time, cảnh báo sắp hết hàng
Người thực hiện: Manager/Staff/Admin
Dữ liệu vào: ProductId, WarehouseId (optional)
Dữ liệu ra: Inventory list với Quantity, ReservedQuantity, Available = Quantity - ReservedQuantity, IsLowStock (Available <= MinStockAlert)
Luồng chính: 
1. GET /api/inventories → join Product, Warehouse
2. Tính Available, so sánh MinStockAlert
3. Dashboard hiển thị KPI "Cảnh báo tồn kho thấp"
4. StockTransaction log mọi biến động (Import/Export/Count/Adjust)
Luồng lỗi/ngoại lệ: -
Quy tắc/ràng buộc: Unique (ProductId, WarehouseId); Quantity >= 0; ReservedQuantity <= Quantity

2.2. THIẾT KẾ GIAO DIỆN & LUỒNG MÀN HÌNH
2.2.1 Sơ đồ sitemap / screen-flow
Nhánh khách (public): / (Home), /san-pham (Product List), /san-pham/[id] (Product Detail), /dang-nhap, /dang-ky
Nhánh customer (sau khi đăng nhập): /gio-hang, /dat-hang, /dat-hang/thanh-cong, /tai-khoan (Profile, Orders, Change Password)
Nhánh admin (URL riêng /admin/*): /admin/login, /admin (Dashboard), /admin/products, /admin/products/[id], /admin/categories, /admin/units, /admin/orders, /admin/purchase-orders, /admin/inventory, /admin/customers, /admin/staff, /admin/roles, /admin/reports, /admin/vouchers, /admin/reviews, /admin/thong-tin-ca-nhan, /admin/doi-mat-khau

2.2.2 Danh sách màn hình
Mã màn hình	Tên màn hình	Đối tượng	Mô tả ngắn
USR-01	Trang chủ	Guest/Customer	Hero, sản phẩm nổi bật, danh mục
USR-02	Danh sách sản phẩm	Guest/Customer	Grid sản phẩm, filter sidebar, pagination
USR-03	Chi tiết sản phẩm	Guest/Customer	Gallery, purchase panel, mô tả, reviews
USR-04	Giỏ hàng	Customer	Danh sách item, cập nhật SL, tổng tiền
USR-05	Đặt hàng (Checkout)	Customer	Form địa chỉ, ship, payment, coupon
USR-06	Đặt hàng thành công	Customer	Thông tin đơn hàng, mã QR thanh toán (nếu có)
USR-07	Tài khoản - Hồ sơ	Customer	Cập nhật thông tin, đổi mật khẩu
USR-08	Tài khoản - Lịch sử đơn	Customer	Danh sách đơn, xem chi tiết, trạng thái
USR-09	Đăng nhập	Guest	Form login, quên mật khẩu
USR-10	Đăng ký	Guest	Form register
ADM-01	Admin Login	Admin/Staff	Form login portal admin
ADM-02	Dashboard	Admin/Manager/Staff	KPI cards, biểu đồ doanh thu, cảnh báo tồn kho
ADM-03	Quản lý sản phẩm	Admin/Manager	Table CRUD, modal form, upload ảnh Cloudinary
ADM-04	Chi tiết/Tạo/Sửa sản phẩm	Admin/Manager	Form đầy đủ: code, name, category, unit, price, stock alert, nông nghiệp attributes
ADM-05	Quản lý danh mục	Admin/Manager	Tree view, CRUD, drag-drop sort (UI)
ADM-06	Quản lý đơn vị tính	Admin/Manager	Table CRUD đơn giản
ADM-07	Quản lý đơn hàng	Admin/Manager/Staff	Table filter status, xem chi tiết, cập nhật trạng thái
ADM-08	Chi tiết đơn hàng	Admin/Manager/Staff	Timeline trạng thái, payment, delivery, items
ADM-09	Nhập hàng (Purchase Order)	Admin/Manager/Staff	Tạo PO, thêm chi tiết, nhận hàng (update stock)
ADM-10	Quản lý tồn kho	Admin/Manager/Staff	Table kho/sản phẩm, available, low stock badge
ADM-11	Quản lý khách hàng	Admin/Manager/Staff	Danh sách, xem địa chỉ
ADM-12	Quản lý nhân viên	Admin	Tạo staff, gán role Manager/Staff, khóa/mở, reset pass
ADM-13	Phân quyền (Roles)	Admin	CRUD Role, gán permission (checkbox matrix)
ADM-14	Báo cáo doanh thu	Admin/Manager	Date range, groupBy, chart Recharts, table
ADM-15	Báo cáo sản phẩm bán chạy	Admin/Manager	Top sản phẩm theo doanh thu/số lượng
ADM-16	Báo cáo nhập-xuất-tồn	Admin/Manager	Theo kho/sản phẩm, kỳ
ADM-17	Quản lý voucher	Admin/Manager	CRUD coupon, percent/fixed, điều kiện
ADM-18	Quản lý đánh giá	Admin/Manager	Duyệt/ẩn review, filter
ADM-19	Thông tin cá nhân admin	Admin/Staff	Cập nhật profile, đổi mật khẩu

2.2.3 Screenshot giao diện
Mỗi màn hình 1/2–1 trang: ảnh + mô tả input/nút/validate (tối thiểu 8–12 màn hình).
[Chèn ảnh screenshot tại đây khi báo cáo]

2.3. THIẾT KẾ CƠ SỞ DỮ LIỆU
2.3.1 Mô hình ERD
[Chèn hình ERD từ draw.io/dbdiagram.io - 27 bảng chính]
2.3.2 Lược đồ cơ sở dữ liệu RDM.
Các bảng chính (27 bảng):
1. Roles (Id PK Guid, Name, NormalizedName, Description, CreatedAt, ConcurrencyStamp)
2. Permissions (Code PK string, Name, Description, Module, Action)
3. RolePermissions (RoleId FK, PermissionCode FK, PK composite)
4. Users (Id PK Guid, UserName, Email, PasswordHash, FullName, Avatar, IsActive, MustChangePassword, CreatedAt, UpdatedAt, SecurityStamp, ConcurrencyStamp)
5. UserRoles (UserId FK, RoleId FK, PK composite)
6. Categories (Id PK Guid, Name, Description, ParentId FK self, Image, IsActive, SortOrder)
7. Units (Id PK Guid, Name, Symbol, Description)
8. Products (Id PK Guid, Code SKU unique, Name, CategoryId FK, UnitId FK, Description, ShortDescription, CostPrice, SellingPrice, MinStockAlert, ExpiryDays, IsActive, IsFeatured, CreatedAt, UpdatedAt, Origin, HarvestDate, Certifications, StorageTemp, SeasonalMonths) - Check constraints: Code format, Price > 0, StockAlert >= 0
9. ProductImages (Id PK Guid, ProductId FK, ImageUrl, IsMain, SortOrder)
10. Suppliers (Id PK Guid, Code unique, Name, ContactPerson, Phone, Email, Address, TaxCode, IsActive, Notes)
11. Warehouses (Id PK Guid, Name unique, Address, Phone, IsDefault, IsActive)
12. Inventories (Id PK Guid, ProductId FK, WarehouseId FK, Quantity, ReservedQuantity, Unique(ProductId, WarehouseId))
13. StockTransactions (Id PK Guid, BatchId, ProductId FK, WarehouseId FK, TransactionType enum, Quantity delta, QuantityBefore, QuantityAfter, CountedQuantity, ReferenceType, ReferenceId, Notes, CreatedBy, CreatedAt)
14. PurchaseOrders (Id PK Guid, Code unique, SupplierId FK, WarehouseId FK, OrderDate, ExpectedDate, Status, TotalAmount, Notes, CreatedBy)
15. PurchaseOrderDetails (Id PK Guid, PurchaseOrderId FK, ProductId FK, Quantity, UnitPrice, TotalPrice, ReceivedQuantity)
16. Customers (Id PK Guid, UserId FK nullable, FullName, Phone unique, Email, Gender, DateOfBirth, LoyaltyPoints, Segment, Notes)
17. LoyaltyPointTransactions (Id PK Guid, CustomerId FK, ChangePoints, BalanceAfter, Reason, CreatedBy FK nullable, CreatedAt)
18. Addresses (Id PK Guid, CustomerId FK, ReceiverName, Phone, Province, District, Ward, DetailAddress, IsDefault)
19. Orders (Id PK Guid, Code unique, CustomerId FK nullable, UserId FK nullable, WarehouseId FK nullable, OrderDate, Status, ShippingAddressId FK, ShippingMethodId FK, SubTotal, DiscountAmount, ShippingFee, TotalAmount, Note, CouponId FK)
20. OrderDetails (Id PK Guid, OrderId FK, ProductId FK, Quantity, UnitPrice, UnitCostSnapshot nullable, Discount, TotalPrice)
21. Payments (Id PK Guid, OrderId FK, PaymentMethod, Amount, Status, TransactionCode, PaidAt, Notes) - Unique OrderId
22. ShippingMethods (Id PK Guid, Name unique, Description, Fee, EstimatedDays, IsActive)
23. Deliveries (Id PK Guid, OrderId FK, TrackingCode, ShipperName, ShipperPhone, Status, ShippedAt, DeliveredAt, Notes) - Unique OrderId
24. Coupons (Id PK Guid, Code unique, Description, DiscountType, DiscountValue, MinOrderAmount, MaxDiscount, StartDate, EndDate, UsageLimit, UsedCount, IsActive)
25. ProductReviews (Id PK Guid, ProductId FK, CustomerId FK, Rating 1-5, Comment, IsApproved, CreatedAt) - Unique(ProductId, CustomerId)
26. Notifications (Id PK Guid, UserId FK, Title, Content, Type, IsRead, CreatedAt)
27. AuditLogs (Id PK Guid, UserId, Action, EntityType, EntityId, OldValues, NewValues, IpAddress, UserAgent, CreatedAt)

2.3.3 Data Dictionary (mô tả bảng)
[Xem chi tiết ở 2.3.2 - mỗi bảng đã mô tả cột, PK, FK, constraint, index, dữ liệu mẫu]
2.3.4 Quy tắc dữ liệu quan trọng
Quy tắc ẩn/xóa sản phẩm: IsActive = false (soft delete), không xóa vật lý vì FK từ OrderDetail, PurchaseOrderDetail, Review, Inventory
Quy tắc nhập hàng theo lô để áp dụng FIFO: Mỗi lần nhận hàng tạo BatchId; StockTransaction.Export ưu tiên BatchId cũ nhất (CreatedAt ASC) để xuất hàng nhập trước
Quy tắc tạo đơn hàng và chi tiết đơn: Transaction scope; Validate stock (Quantity - ReservedQuantity >= orderQty); Tạo Order + OrderDetails; Inventory.ReservedQuantity += qty; Payment record tạo kèm
Quy tắc thanh toán: Mỗi Order tối đa 1 Payment; PaymentMethod: Cash, BankTransfer, CashOnDelivery; Status: Pending/Paid/Failed/Refunded
Quy tắc giao hàng: Mỗi Order tối đa 1 Delivery; Status: Pending/Shipped/Delivered/Failed
Quy tắc voucher: DiscountType Percent/Fixed; Kiểm tra StartDate/EndDate, UsageLimit, MinOrderAmount; Áp dụng ở Checkout tính DiscountAmount
Quy tắc điểm khách hàng: mọi điều chỉnh có dấu phải có lý do; không cho số dư âm; ghi sổ điểm trong cùng transaction với cập nhật số dư
Quy tắc lợi nhuận: chỉ tính đơn đã thanh toán có snapshot giá vốn đầy đủ; đơn lịch sử thiếu snapshot bị loại và đếm riêng, không dùng giá vốn hiện tại để backfill
Quy tắc đánh giá: Mỗi Customer chỉ review 1 lần/product; Rating 1-5; IsApproved = false mặc định, Admin duyệt
Quy tắc phân quyền: Permission-based (21 permissions, 5 modules); Policy authorization trên Controller/Action; Frontend ẩn/hiện theo permission

2.3.5 Cài đặt CSDL.
PostgreSQL 15+ (local hoặc cloud với SSL); EF Core Migrations (dotnet ef migrations add, dotnet ef database update); Seed data: 4 Roles (Admin, Manager, Staff, Customer), 21 Permissions, DefaultRolePermissions, 1 Admin user (dev), 1 Manager user (dev)

2.4. THIẾT KẾ XỬ LÝ & CẤU TRÚC SOURCE 
2.4.1 Kiến trúc thư mục & quy ước code

Backend (Backend/AgriStore.Api/):
├── Controllers/          # 18 Controllers: Auth, Account, Users, Roles, Permissions, Categories, Units, Products, ProductReviews, Suppliers, Warehouses, Inventories, StockTransactions, PurchaseOrders, Customers, Orders, Payments, Deliveries, Reports
├── Data/                 # ApplicationDbContext, IdentitySeeder, Migrations
├── Domain/Entities/      # IdentityEntities (ApplicationUser, Role, UserRole, Permission, RolePermission), CommerceEntities (26 entity classes)
├── DTOs/                 # Theo module: Auth, Categories, Customers, Orders, Products, PurchaseOrders, Reports, Units, Warehouses, etc. (Request/Response records)
├── Security/             # AuthorizationPolicies, SystemRoles, PermissionCatalog, PermissionPolicies
├── Services/             # Interface + Implementation: IAuthService, IProductService, IOrderService, ICustomerService, IInventoryService, IPurchaseOrderService, IReportService, IRoleService, IUserService, ICategoryService, IUnitService, ISupplierService, IWarehouseService, IStockTransactionService, IDeliveryService, IPaymentService, IProductReviewService, IProductImageStorage (Cloudinary)
└── Program.cs            # DI, Middleware, CORS, JWT, Identity, Swagger, Policy registration

Frontend (Frontend/):
├── app/                    # Next.js App Router
│   ├── (user)/             # Layout group khách hàng: page.tsx, san-pham/, gio-hang/, dat-hang/, tai-khoan/
│   └── admin/              # Admin pages: dashboard, products, orders, inventory, reports, staff, roles, vouchers, reviews, login
├── components/
│   ├── (user)/             # ProductCard, ProductGallery, ProductPurchasePanel, ProductFilters, ProductGrid, ProductReviews, CartItem, CartSummary, SiteHeader, SiteFooter, AccountMenu
│   └── admin/              # AdminShell, AdminModal, DataTable, PageHeader, KpiGrid, RevenueChart, StatusBadge, ResourcePage, IconButton
├── providers/              # AuthProvider (React Context), CartProvider
├── services/               # API clients: auth, products, categories, units, customers, orders, deliveries, payments, reports, admin (orders, products, inventory)
├── types/                  # api.ts (TypeScript interfaces matching backend DTOs)
├── lib/                    # formatCurrency, fallbackImage, admin-permissions, axios client (apiClient with interceptors)
└── data/                   # mock.ts (mock data cho development)

2.4.2 Thiết kế module
Auth: Register, Login (User/Admin portal), Refresh token, Logout, Change Password, Forgot/Reset Password (email)
Catalog: Category (CRUD, tree), Unit (CRUD), Product (CRUD, Images, Agricultural extensions: Origin, HarvestDate, Certifications, StorageTemp, SeasonalMonths), ProductReview (CRUD, Approve)
Cart & Checkout: CartContext (localStorage + sync), Checkout flow (Address, Shipping, Payment, Coupon), Order creation
Orders: User order history, Admin order management (status transition: Pending→Confirmed→Shipping→Completed/Cancelled), Payment, Delivery
Inventory & Purchase: Warehouse, Inventory (Quantity, ReservedQuantity), StockTransaction (Import/Export/Count/Adjust, BatchId for FIFO), PurchaseOrder (Draft→Ordered→Received/Cancelled), Receive stock (update Inventory + StockTransaction)
Reports: Revenue (groupBy day/week/month/year/product/category), Top selling products, Inventory report (Nhập-Xuất-Tồn)
Admin & RBAC: User management, Role management, Permission assignment, Policy-based authorization, Staff management (create, assign role, lock/unlock, reset password)
Notifications: User notifications (CRUD, mark read)

2.4.3 Các truy vấn SQL/LINQ tiêu biểu
1. Phân trang danh sách sản phẩm có tìm kiếm, lọc:
   SELECT p.*, c.Name as CategoryName, u.Name as UnitName, pi.ImageUrl as MainImageUrl
   FROM Products p
   JOIN Categories c ON p.CategoryId = c.Id
   JOIN Units u ON p.UnitId = u.Id
   LEFT JOIN ProductImages pi ON pi.ProductId = p.Id AND pi.IsMain = true
   WHERE p.IsActive = true AND (p.Code ILIKE '%search%' OR p.Name ILIKE '%search%')
   ORDER BY p.Name ASC LIMIT 20 OFFSET 0

2. Tìm kiếm sản phẩm với nhiều điều kiện (CategoryId, UnitId, Price range, IsFeatured):
   [Tương tự query 1 thêm WHERE conditions]

3. Tạo đơn hàng + chi tiết (Transaction):
   BEGIN;
   INSERT INTO Orders ...;
   INSERT INTO OrderDetails ...;
   UPDATE Inventories SET ReservedQuantity = ReservedQuantity + @qty WHERE ProductId = @pid AND WarehouseId = @wid;
   INSERT INTO Payments ...;
   COMMIT;

4. Nhập hàng theo lô (FIFO - Receive Purchase Order):
   INSERT INTO StockTransactions (BatchId, ProductId, WarehouseId, TransactionType, Quantity, QuantityBefore, QuantityAfter, ReferenceType, ReferenceId)
   VALUES (@batchId, @pid, @wid, 'Import', @receivedQty, @qtyBefore, @qtyAfter, 'PurchaseOrder', @poId);
   UPDATE Inventories SET Quantity = Quantity + @receivedQty WHERE ProductId = @pid AND WarehouseId = @wid;
   UPDATE PurchaseOrderDetails SET ReceivedQuantity = ReceivedQuantity + @receivedQty WHERE Id = @podId;

5. Báo cáo nhập-xuất-tồn / Cảnh báo sắp hết hàng:
   SELECT p.Code, p.Name, w.Name as Warehouse, i.Quantity, i.ReservedQuantity, (i.Quantity - i.ReservedQuantity) as Available, p.MinStockAlert,
          CASE WHEN (i.Quantity - i.ReservedQuantity) <= p.MinStockAlert THEN 1 ELSE 0 END as IsLowStock
   FROM Inventories i
   JOIN Products p ON i.ProductId = p.Id
   JOIN Warehouses w ON i.WarehouseId = w.Id
   WHERE p.IsActive = true AND w.IsActive = true
   ORDER BY IsLowStock DESC, Available ASC;

6. Báo cáo doanh thu theo ngày:
   SELECT DATE(OrderDate) as Period, COUNT(*) as OrderCount, SUM(TotalAmount) as Revenue
   FROM Orders WHERE Status IN ('Completed','Paid') AND OrderDate BETWEEN @from AND @to
   GROUP BY DATE(OrderDate) ORDER BY Period;

7. Sản phẩm bán chạy (Top 10 theo số lượng):
   SELECT p.Code, p.Name, SUM(od.Quantity) as TotalQty, SUM(od.TotalPrice) as TotalRevenue
   FROM OrderDetails od
   JOIN Orders o ON od.OrderId = o.Id
   JOIN Products p ON od.ProductId = p.Id
   WHERE o.Status IN ('Completed','Paid') AND o.OrderDate BETWEEN @from AND @to
   GROUP BY p.Id, p.Code, p.Name ORDER BY TotalQty DESC LIMIT 10;

8. Xuất kho FIFO (giảm tồn kho theo BatchId cũ nhất):
   WITH fifo AS (
     SELECT Id, Quantity, QuantityAfter, BatchId
     FROM StockTransactions
     WHERE ProductId = @pid AND WarehouseId = @wid AND TransactionType = 'Import' AND QuantityAfter > 0
     ORDER BY CreatedAt ASC
   )
   -- Loop trừ QuantityFromBatch cho đến khi đủ orderQty

9. Lấy đơn hàng chi tiết cho Admin (kèm items, payment, delivery):
   SELECT o.*, c.FullName as CustomerName, c.Phone as CustomerPhone, a.* as ShippingAddress,
          sm.Name as ShippingMethod, sm.Fee as ShippingFee,
          p.*, d.*, od.*, pr.Name as ProductName, pr.Code as ProductCode
   FROM Orders o
   LEFT JOIN Customers c ON o.CustomerId = c.Id
   LEFT JOIN Addresses a ON o.ShippingAddressId = a.Id
   LEFT JOIN ShippingMethods sm ON o.ShippingMethodId = sm.Id
   LEFT JOIN Payments p ON o.Id = p.OrderId
   LEFT JOIN Deliveries d ON o.Id = d.OrderId
   LEFT JOIN OrderDetails od ON o.Id = od.OrderId
   LEFT JOIN Products pr ON od.ProductId = pr.Id
   WHERE o.Id = @orderId;

10. Kiểm tra quyền người dùng (Permission check):
    SELECT DISTINCT p.Code
    FROM Permissions p
    JOIN RolePermissions rp ON p.Code = rp.PermissionCode
    JOIN UserRoles ur ON rp.RoleId = ur.RoleId
    WHERE ur.UserId = @userId;

CHƯƠNG 3. CÀI ĐẶT – TRIỂN KHAI – KIỂM THỬ
3.1 Môi trường phát triển & triển khai
Local: Windows 11, .NET 10 SDK, Node.js 20+, PostgreSQL 15+ (local hoặc Docker), Visual Studio Code
Backend chạy: dotnet run --project Backend/AgriStore.Api (port 5274, Swagger: /swagger)
Frontend chạy: npm run dev trong thư mục Frontend (port 3000)
CORS: Backend cho phép http://localhost:3000 với credentials
User Secrets: ConnectionStrings:DefaultConnection, Jwt:Key (32+ chars), Jwt:Issuer, Jwt:Audience
Server thật: Có thể deploy lên Azure/AWS/GCP (App Service, Container, VM), PostgreSQL managed service, CDN cho static assets

3.2 Hướng dẫn cài đặt/chạy để chấm điểm
Link website (Frontend): http://localhost:3000
Link admin (URL riêng): http://localhost:3000/admin
Tài khoản test admin: admin@agristore.local / AgriStore123 (role Admin)
Tài khoản test manager: manager@agristore.local / AgriStore123 (role Manager)
Tài khoản test staff: staff@agristore.local / AgriStore123 (role Staff)
Tài khoản test customer: customer@agristore.local / AgriStore123 (role Customer)
Cách import database: 
1. Cài PostgreSQL, tạo database agristore
2. Cấu hình User Secrets: dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5432;Database=agristore;Username=postgres;Password=yourpass;SSL Mode=Prefer" --project Backend/AgriStore.Api
3. Chạy migration: dotnet ef database update --project Backend/AgriStore.Api
4. Seed data tự chạy khi Startup (IdentitySeeder.SeedAsync)
Cấu hình file config: appsettings.Development.json chỉ là template, dùng User Secrets cho production values
Lưu ý đường dẫn tương đối: Không hard-code đường dẫn tuyệt đối

3.3 Test cases
Bảng test tối thiểu 20 test:
TC	Chức năng	Bước thực hiện	Dữ liệu	KQ mong đợi	KQ thực tế
TC01	Đăng ký tài khoản	POST /api/auth/register với email mới	Email: test@test.com, Pass: Test@123	201 Created, userId trả về	Pass
TC02	Đăng ký trùng email	POST /api/auth/register với email đã tồn tại	Email: admin@agristore.local	409 Conflict	Pass
TC03	Đăng nhập user	POST /api/auth/user/login	Email: customer@..., Pass: Customer@123	200 OK, accessToken + refresh cookie	Pass
TC04	Đăng nhập sai mật khẩu	POST /api/auth/user/login	Email: customer@..., Pass: wrong	401 Unauthorized	Pass
TC05	Đăng nhập admin vào user portal	POST /api/auth/user/login với admin	Email: admin@..., Pass: Admin@123	403 Forbidden (wrong portal)	Pass
TC06	Refresh token	POST /api/auth/user/refresh (có cookie)	-	200 OK, accessToken mới	Pass
TC07	Xem danh sách sản phẩm	GET /api/products?page=1&pageSize=10	-	200 OK, items[], totalCount	Pass
TC08	Tìm kiếm sản phẩm	GET /api/products?search=tao	-	200 OK, filtered items	Pass
TC09	Lọc sản phẩm theo danh mục	GET /api/products?categoryId={guid}	-	200 OK, filtered items	Pass
TC10	Tạo sản phẩm (Admin)	POST /api/products (Bearer token Admin)	Code: SP001, Name: Táo, Price: 50000	201 Created	Pass
TC11	Tạo sản phẩm trùng Code	POST /api/products với Code đã tồn tại	Code: SP001	409 Conflict	Pass
TC12	Thêm vào giỏ hàng	Frontend: Click "Thêm vào giỏ"	ProductId, Qty: 2	Cart cập nhật SL=2	Pass
TC13	Đặt hàng thành công	Checkout flow đầy đủ	Address, COD, Cart có hàng	201 OrderCreated, Cart clear	Pass
TC14	Đặt hàng hết hàng	Checkout khi Inventory.Quantity < CartQty	Sản phẩm chỉ còn 1, đặt 5	400 "Chỉ còn 1"	Pass
TC15	Tạo Purchase Order	POST /api/purchase-orders	SupplierId, WarehouseId, Details	201 PO Created (Draft)	Pass
TC16	Nhận hàng (Receive PO)	PUT /api/purchase-orders/{id}/receive	ReceivedQuantity cho từng line	200 OK, Inventory cập nhật, StockTransaction tạo	Pass
TC17	Cập nhật trạng thái đơn	PUT /api/orders/{id}/status	Status: Confirmed	200 OK, ReservedQuantity cập nhật	Pass
TC18	Hủy đơn hàng	PUT /api/orders/{id}/status	Status: Cancelled	200 OK, ReservedQuantity hoàn lại	Pass
TC19	Báo cáo doanh thu	GET /api/reports/revenue?fromDate=2026-01-01&toDate=2026-12-31&groupBy=day	-	200 OK, data chart	Pass
TC20	Phân quyền RBAC	Admin tạo Role, gán Permission	Role: TestRole, Permissions: products.view, products.manage	201 RoleCreated, Policy hoạt động	Pass
TC21	Unit test: AccountApiTests.CustomerCanUpdateOwnProfileAndOnlyReadTheirOwnOrders	xUnit test	Seed 2 users, 2 customers, 2 orders	Pass: Profile update OK, Orders chỉ thấy của mình	Pass
TC22	Integration test: PurchaseOrderApiTests.FullPurchaseOrderFlow	xUnit test	Create PO, Add details, Receive	Pass: PO status Received, Inventory updated	Pass

KẾT LUẬN & HƯỚNG PHÁT TRIỂN
Kết quả đạt được
Hệ thống AgriStore đã hoàn thành cốt lõi 2 phân hệ:
- Storefront (End-user): Trang chủ, danh sách/chi tiết sản phẩm (có thuộc tính nông nghiệp: xuất xứ, ngày thu hoạch, chứng nhận VietGAP, nhiệt độ bảo quản, mùa vụ), giỏ hàng, đặt hàng đa phương thức thanh toán (COD, Chuyển khoản, Tiền mặt), tài khoản khách hàng (hồ sơ, lịch sử đơn, đổi mật khẩu), đăng ký/đăng nhập JWT với portal phân biệt user/admin.
- Admin/Management: Dashboard real-time (KPI, biểu đồ Recharts), Quản lý sản phẩm đầy đủ (CRUD, upload Cloudinary, thuộc tính nông nghiệp), Danh mục phân cấp, Đơn vị tính, Đơn hàng (luồng trạng thái hoàn chỉnh), Nhập hàng theo lô (Purchase Order - Draft/Ordered/Received, nhận hàng cập nhật tồn kho FIFO), Tồn kho (Available, Reserved, cảnh báo MinStockAlert), Khách hàng, Nhân viên (tạo, gán role Manager/Staff, khóa/mở, reset pass), Phân quyền RBAC chi tiết (21 permissions, 5 modules, policy-based), Báo cáo (Doanh thu theo thời gian/nhóm, Top sản phẩm, Nhập-Xuất-Tồn), Voucher/Coupon, Đánh giá sản phẩm.
Cơ sở dữ liệu: 27 bảng PostgreSQL với constraints, index, check constraints (SKU format, giá > 0, tồn kho >= 0), seed data roles/permissions.
Kiến trúc: Clean Architecture pattern (Controller → Service → EF Core), DTO records, FluentValidation, JWT Auth với refresh token rotation (HttpOnly cookie), CORS cho frontend.
Testing: xUnit integration tests với WebApplicationFactory (AccountApiTests, PurchaseOrderApiTests, AuthPortalApiTests, ProductCategoryApiTests, ProductReviewApiTests, ProductImageStorageTests, InventoryWarehouseStockTransactionApiTests, ProductInventoryOrderApiTests, OrderPaymentReportApiTests, SupplierApiTests).

Hạn chế
- Chưa triển khai thanh toán online thực tế (VNPay, MoMo, VietQR) - chỉ mô phỏng COD/BankTransfer/Cash
- Refresh token chưa lưu vào DB (stateless) - logout chỉ xóa cookie, chưa có token revocation list
- Chưa có real-time notification (SignalR) cho đơn hàng mới, tồn kho thấp
- Chưa có POS (Point of Sale) màn hình thu ngân tại quầy với cân điện tử
- Chưa có mobile app (React Native/Flutter)
- Performance: Chưa tối ưu query phức tạp (Index, Materialized view cho báo cáo), chưa caching (Redis)
- Security: Chưa rate limiting, chưa WAF, chưa audit log chi tiết cho mọi action
- UI/UX: Chưa responsive hoàn chỉnh mobile, chưa accessibility (WCAG), chưa dark mode
- Testing: Chưa unit test service layer isolate, chưa E2E test (Playwright/Cypress), coverage chưa đạt 80%

Hướng phát triển
- Thanh toán online: Tích hợp VNPay, MoMo, VietQR Dynamic (QR ngân hàng)
- Phân quyền chi tiết hơn: Resource-based permission (scope theo Warehouse/Branch), Policy-based UI components
- Real-time: SignalR hub cho Dashboard live, Notification push, Order status broadcast
- POS Module: Màn hình thu ngân nhanh (<15s/đơn), tích hợp cân điện tử (RS232/USB), in hóa đơn nhiệt
- Mobile App: React Native/Expo cho khách hàng và nhân viên giao hàng
- Performance: Redis caching (Product catalog, Category tree), Read replicas cho báo cáo, Background jobs (Hangfire) cho email, export Excel
- Supply Chain: Forecasting nhu cầu, Auto reorder point, Supplier portal
- Analytics: BI dashboard nâng cao (cohort, retention, CLV), ML gợi ý sản phẩm
- Multi-tenancy: Hỗ trợ nhiều cửa hàng/chi nhánh trên cùng hệ thống
- Compliance: GDPR/PDPA (xuất/xóa dữ liệu cá nhân), VAT invoice điện tử

PHỤ LỤC
Link Git: https://github.com/chauthanh258/AgriStore-Management-System (branch Thanh)
Cấu trúc thư mục: Xem 2.4.1
File database: Migrations trong Backend/AgriStore.Api/Migrations/, Seed data trong IdentitySeeder.cs
Ảnh chụp màn hình chức năng chính: [Chèn tại mục 2.2.3]
Bảng phân công chi tiết: [Xem 1.5]