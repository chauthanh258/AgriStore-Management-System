# AgriStore Backend

ASP.NET Core Web API .NET 10 cho hệ thống quản lý cửa hàng nông phẩm.

## Yêu cầu

- .NET 10 SDK
- PostgreSQL đang chạy local
- Database `agristore`

## Cấu hình local

`appsettings.Development.json` chỉ chứa mẫu. Không ghi password database thật vào file này hoặc commit lên Git. Dùng User Secrets tại thư mục workspace:

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=<external-host>;Port=5432;Database=<database>;Username=<username>;Password=<password>;SSL Mode=Require" --project Backend/AgriStore.Api
dotnet user-secrets set "Jwt:Key" "<chuoi-ky-it-nhat-32-ky-tu>" --project Backend/AgriStore.Api
dotnet user-secrets set "Jwt:Issuer" "AgriStore.Api" --project Backend/AgriStore.Api
dotnet user-secrets set "Jwt:Audience" "AgriStore.Client" --project Backend/AgriStore.Api
dotnet user-secrets set "Cloudinary:CloudName" "<cloud-name>" --project Backend/AgriStore.Api
dotnet user-secrets set "Cloudinary:ApiKey" "<api-key>" --project Backend/AgriStore.Api
dotnet user-secrets set "Cloudinary:ApiSecret" "<api-secret>" --project Backend/AgriStore.Api
```

Thay các giá trị trong dấu `<...>` bằng thông tin tương ứng. Với PostgreSQL, dùng **External Database URL** của nhà cung cấp; host nội bộ như `dpg-...` có thể không truy cập được từ máy local, vì vậy hãy dùng external host/domain và giữ `SSL Mode=Require` nếu nhà cung cấp yêu cầu SSL.

Ảnh sản phẩm mới được upload lên Cloudinary. Cấu hình `Cloudinary:CloudName`, `Cloudinary:ApiKey` và `Cloudinary:ApiSecret` bằng User Secrets khi chạy local hoặc bằng biến môi trường tương ứng khi deploy. Không commit API secret vào repository. Ảnh local đã lưu trước đây không được chuyển lên Cloudinary; URL cũ trong database vẫn được giữ nguyên nhưng ảnh chỉ tiếp tục hiển thị nếu file local cũ còn được host.

Kiểm tra secret đã lưu:

```powershell
dotnet user-secrets list --project Backend/AgriStore.Api
```

Không commit password hoặc JWT key vào repository.

## Migration và chạy API

```powershell
dotnet restore Backend/AgriStore.Api
dotnet ef database update --project Backend/AgriStore.Api --startup-project Backend/AgriStore.Api
dotnet run --project Backend/AgriStore.Api
```

Migration `AddCommerceSchema` tạo 26 bảng nghiệp vụ theo `DATABASE_TABLE` và dữ liệu mẫu cho danh mục, sản phẩm, kho, nhập hàng, khách hàng, đơn hàng, thanh toán, giao hàng, coupon, review và audit log.

Khi API khởi động, hệ thống tự động seed bốn role và bốn tài khoản development:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@agristore.local` | `AgriStore123` |
| Manager | `manager@agristore.local` | `AgriStore123` |
| Staff | `staff@agristore.local` | `AgriStore123` |
| Customer | `customer@agristore.local` | `AgriStore123` |

Các tài khoản trên chỉ dùng cho development. Không sử dụng mật khẩu này trong production.

Swagger chạy tại URL được in trong terminal, thường là `http://localhost:5274/swagger`.

## Cách sử dụng API

### 1. Đăng ký và đăng nhập

Đăng ký tài khoản Customer bằng `POST /api/auth/register`:

```json
{
- `UsersController`: quản lý người dùng và trạng thái tài khoản. `Admin` và `Manager` có thể quản lý user; chỉ `Admin` được gán/xóa role.
- `RolesController`: CRUD role tại `/api/roles`. Các role hệ thống `Admin`, `Manager`, `Staff`, `Customer` không được đổi tên hoặc xóa.
- `Auth`: đăng nhập, đăng ký, đổi mật khẩu, quên/đặt lại mật khẩu
  "phoneNumber": "0900000000",

Các policy chính:

| Policy | Role |
| --- | --- |
| `ManageRoles`, `AssignRoles` | Admin |
| `ManageUsers` | Admin, Manager |
| `ViewProducts` | Admin, Manager, Customer |
| `ManageProducts`, `ManageCatalog` | Admin, Manager |
| `ManageOperations` | Admin, Manager, Staff |

Role được ghi trong JWT tại thời điểm đăng nhập. Thay đổi role sẽ áp dụng cho token mới; token cũ có thể tiếp tục giữ claim cũ đến khi hết hạn vì hệ thống chưa có cơ chế revoke JWT server-side.
  "password": "AgriStore123"
}
```

User/Customer đăng nhập bằng `POST /api/auth/user/login`; tài khoản
Admin/Manager/Staff đăng nhập bằng `POST /api/auth/admin/login`:

Hai endpoint nhận cùng body:

```json
{
  "email": "admin@agristore.local",
  "password": "AgriStore123"
}
```

Mỗi endpoint chỉ chấp nhận role tương ứng. Response chứa `accessToken` (JWT);
API đặt refresh token vào cookie `HttpOnly` riêng cho từng portal, nên refresh
token không xuất hiện trong JSON response.

Gọi `POST /api/auth/user/refresh` hoặc `POST /api/auth/admin/refresh` để cấp
access token mới; cookie được xoay vòng và không thể dùng chéo portal. Đăng
xuất qua endpoint `/api/auth/user/logout` hoặc `/api/auth/admin/logout` tương ứng.

Admin/Manager tạo tài khoản nhân viên qua `POST /api/users/staff`. Hệ thống sinh
mật khẩu tạm, chỉ trả về một lần; nhân viên phải đổi mật khẩu ở lần đăng nhập
quản trị đầu tiên trước khi gọi các API khác.

Đổi mật khẩu dùng `POST /api/auth/change-password` và yêu cầu access token.
Luồng quên mật khẩu gồm `POST /api/auth/forgot-password` và
`POST /api/auth/reset-password`. Hiện tại đây là cơ chế demo: reset token được
trả trong response của forgot-password để có thể kiểm thử local. Production
cần gửi token qua email và không trả token trong response.

Phiên bản hiện tại chưa lưu refresh token vào database. Vì vậy logout chỉ xóa
cookie của client; một refresh token đã bị sao chép vẫn có thể dùng đến khi hết
hạn. Production nên bổ sung bảng refresh token để revoke và rotation server-side.

### 2. Gọi endpoint có xác thực

Thêm header:

```
Authorization: Bearer <token>
```

### 3. Các module chính

- `UsersController`: quản lý người dùng (`GET /api/users`, `GET /api/users/{id}`, `PUT /api/users/{id}`, `PATCH /api/users/{id}/status`). Các endpoint yêu cầu role `Admin` hoặc `Manager`; Manager không được thao tác tài khoản Admin.
- `Auth`: đăng nhập, đăng ký, đổi mật khẩu, quên/đặt lại mật khẩu
- `ProductReviewsController`: xem review đã duyệt tại `GET /api/products/{productId}/reviews`; khách hàng có đơn hoàn tất chứa sản phẩm được tạo review tại `POST /api/products/{productId}/reviews`; Admin/Manager xem cả review chờ duyệt bằng `includePending=true`, duyệt hoặc từ chối bằng `PATCH /api/product-reviews/{reviewId}/approval`; chủ review hoặc Admin/Manager có thể xóa bằng `DELETE /api/product-reviews/{reviewId}`. Đăng ký Customer yêu cầu số điện thoại để tạo hồ sơ khách hàng được liên kết với tài khoản.
- Sản phẩm: mã SKU được trim và lưu chữ hoa, chỉ gồm chữ/số và dấu `.`, `_`, `-`; mã phải duy nhất không phân biệt hoa thường. Giá vốn không âm, giá bán lớn hơn 0, ngưỡng tồn kho không âm; hạn sử dụng nếu có phải lớn hơn 0. Giới hạn phần thập phân lần lượt là 2, 2 và 3 chữ số. Migration validation chuẩn hóa mã và tên hiện có; sẽ dừng nếu dữ liệu vi phạm các ràng buộc mới hoặc mã trùng/sai định dạng sau chuẩn hóa, cần làm sạch dữ liệu trước khi áp dụng.
- Các bảng nghiệp vụ: sản phẩm, danh mục, kho, đơn hàng, thanh toán, giao hàng, coupon, review, audit log

### 4. Kiểm tra Swagger

Truy cập `http://localhost:5274/swagger` để xem đầy đủ endpoint, thử gọi và xem schema.

## Cấu trúc chính

- `Domain/Entities`: entity Identity tùy biến.
- `Data`: DbContext, seeder và migration.
- `Controllers`: HTTP endpoints theo từng module.
- `DTOs`: request/response contract.
- `Services`: nghiệp vụ ứng dụng.
