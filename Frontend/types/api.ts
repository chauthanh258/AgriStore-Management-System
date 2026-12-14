export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface RoleRequest {
  name: string;
  description?: string;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string[]>;
}

export interface AddressBookItem extends Address {
  customerId: string;
  customerName: string;
}

export type AddressBookResponse = PaginatedResponse<AddressBookItem>;

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  token: string;
  newPassword: string;
}

export interface PasswordResetResponse {
  message: string;
  resetToken?: string | null;
}

export interface ProductImage {
  id: string;
  imageUrl: string;
  isMain: boolean;
  sortOrder: number;
}

export interface CategoryRequest {
  name: string;
  description?: string;
  parentId?: string | null;
  image?: string;
  isActive: boolean;
  sortOrder: number;
}

export interface Product {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  categoryName: string;
  unitId: string;
  unitName: string;
  description: string | null;
  shortDescription: string | null;
  costPrice: number;
  sellingPrice: number;
  minStockAlert: number;
  expiryDays: number;
  isActive: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string | null;
  mainImageUrl: string;
  images?: ProductImage[];
}

export interface Unit {
  id: string;
  name: string;
  symbol?: string | null;
  abbreviation?: string | null;
  isActive?: boolean;
}

export interface UnitRequest {
  name: string;
  symbol: string;
  description?: string;
}

export interface ProductRequest {
  code: string;
  name: string;
  categoryId: string;
  unitId: string;
  description?: string;
  shortDescription?: string;
  costPrice: number;
  sellingPrice: number;
  minStockAlert: number;
  expiryDays?: number;
  isActive: boolean;
  isFeatured: boolean;
}

export interface ProductReview {
  id: string;
  productId: string;
  customerName: string;
  rating: number;
  comment: string | null;
  isApproved: boolean;
  createdAt: string;
}

export interface CreateProductReviewRequest {
  rating: number;
  comment?: string;
}

export interface SetProductReviewApprovalRequest {
  isApproved: boolean;
}

export interface Category {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  image: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface Address {
  id: string;
  receiverName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  detailAddress: string;
  isDefault: boolean;
}

export interface AddressRequest {
  receiverName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  detailAddress: string;
  isDefault: boolean;
}

export interface Customer {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  loyaltyPoints: number;
  notes: string | null;
  segment: string | null;
  addresses: Address[];
}

export interface LoyaltyPointTransaction {
  id: string;
  changePoints: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
  createdBy: string | null;
}

export interface AdjustLoyaltyPointsRequest {
  changePoints: number;
  reason: string;
}

export interface GrossProfitReport {
  fromDate: string;
  toDate: string;
  netSales: number;
  costOfGoodsSold: number;
  grossProfit: number;
  includedPaidOrderCount: number;
  excludedPaidOrderCount: number;
}

export interface Coupon {
  id: string;
  code: string;
  description: string | null;
  discountType: "Percent" | "Fixed";
  discountValue: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
  startDate: string;
  endDate: string;
  usageLimit: number | null;
  usedCount: number;
  isActive: boolean;
  status: "Active" | "Scheduled" | "Expired" | "Exhausted" | "Inactive";
}

export interface CouponRequest {
  code: string;
  description: string | null;
  discountType: "Percent" | "Fixed";
  discountValue: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
  startDate: string;
  endDate: string;
  usageLimit: number | null;
  isActive: boolean;
}

export interface UpdateAccountProfileRequest {
  fullName: string;
  phone: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  notes?: string | null;
}

export interface AccountOrderDetail {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  totalPrice: number;
}

export interface AccountOrder {
  id: string;
  code: string;
  warehouseId: string | null;
  customerId: string | null;
  userId: string | null;
  orderDate: string;
  status: string;
  shippingAddressId: string | null;
  shippingMethodId: string | null;
  subTotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  note: string | null;
  couponId: string | null;
  details: AccountOrderDetail[];
  paymentMethod?: string | null;
  paymentStatus?: string | null;
}

export interface AccountOrderListResponse {
  items: AccountOrder[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface AccountOrderListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  orderId?: string;
}

export interface CheckoutQuoteRequest {
  shippingAddressId: string;
  shippingMethodId: string;
  couponCode?: string | null;
  autoApplyBest?: boolean;
  items: Array<{ productId: string; quantity: number }>;
}

export interface CouponOption {
  code: string;
  description: string | null;
  discountType: "Percent" | "Fixed";
  discountValue: number;
  minOrderAmount: number | null;
  maxDiscount: number | null;
  discountAmount: number;
}

export interface CheckoutQuoteResponse {
  items: Array<{
    productId: string;
    productCode: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  subTotal: number;
  couponId: string | null;
  couponCode: string | null;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  availableCoupons: CouponOption[];
}

export interface CustomerOrderDetailResponse {
  order: AccountOrder;
  shippingAddress: {
    receiverName: string;
    phone: string;
    province: string;
    district: string;
    ward: string;
    detailAddress: string;
  } | null;
  shippingMethodName: string | null;
  payment: {
    paymentMethod: string;
    amount: number;
    status: string;
    paidAt: string | null;
  } | null;
  delivery: {
    trackingCode: string | null;
    shipperName: string | null;
    shipperPhone: string | null;
    status: string;
    shippedAt: string | null;
    deliveredAt: string | null;
  } | null;
}

export interface OrderDetail {
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  totalPrice: number;
}

export interface Order {
  id: string;
  code: string;
  warehouseId: string | null;
  customerId: string | null;
  userId: string | null;
  orderDate: string;
  status: string;
  shippingAddressId: string | null;
  shippingMethodId: string | null;
  subTotal: number;
  discountAmount: number;
  shippingFee: number;
  totalAmount: number;
  note: string | null;
  couponId: string | null;
  details: OrderDetail[];
  paymentMethod?: string | null;
  paymentStatus?: string | null;
}

export interface PosOrderRequest {
  customerId?: string | null;
  warehouseId?: string | null;
  note?: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface PosCouponPreviewRequest {
  warehouseId?: string | null;
  couponCode?: string | null;
  autoApplyBest?: boolean;
  items: Array<{ productId: string; quantity: number }>;
}

export interface CouponPreviewResponse {
  subTotal: number;
  couponCode: string | null;
  discountAmount: number;
  totalAmount: number;
  availableCoupons: CouponOption[];
}

export interface OrderListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  customerId?: string;
  fromDate?: string;
  toDate?: string;
  warehouseId?: string;
}

export interface UpdateOrderStatusRequest {
  status: string;
}

export interface UpdateOrderRequest {
  customerId?: string | null;
  shippingAddressId?: string | null;
  shippingMethodId?: string | null;
  warehouseId?: string | null;
  note?: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface InventoryItem {
  productId: string;
  productCode: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  minStockAlert: number;
  isLowStock: boolean;
}

export interface StockTransferRequest {
  transferId: string;
  sourceWarehouseId: string;
  destinationWarehouseId: string;
  notes?: string;
  lines: Array<{
    productId: string;
    quantity: number;
  }>;
}

export interface StockTransferResponse {
  transferId: string;
  outboundTransaction: StockTransaction;
  inboundTransaction: StockTransaction;
}

export interface Warehouse {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface CreateWarehouseRequest {
  name: string;
  address?: string | null;
  phone?: string | null;
  isDefault: boolean;
}

export interface UpdateWarehouseRequest {
  name: string;
  address: string | null;
  phone: string | null;
  isDefault: boolean;
  isActive: boolean;
}

export interface UpdateWarehouseResponse {
  message: string;
}

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  taxCode?: string | null;
  isActive: boolean;
  notes?: string | null;
}

export interface SupplierRequest {
  code: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxCode?: string;
  notes?: string;
}

export interface StockTransactionLine {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  quantity: number;
  quantityBefore?: number | null;
  quantityAfter?: number | null;
  countedQuantity?: number | null;
}

export interface StockTransaction {
  id: string;
  batchId: string;
  warehouseId: string;
  warehouseName: string;
  transactionType: string;
  referenceType?: string | null;
  referenceId?: string | null;
  notes?: string | null;
  createdBy?: string | null;
  createdAt: string;
  lines: StockTransactionLine[];
}

export interface StockTransactionQuery {
  transactionType?: "Import" | "Export" | "Count" | "Adjust";
  productId?: string;
  warehouseId?: string;
  referenceType?: string;
  referenceId?: string;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
}

export interface StockTransactionRequest {
  warehouseId: string;
  transactionType: "Import" | "Export" | "Count" | "Adjust";
  referenceType?: string;
  referenceId?: string;
  notes?: string;
  lines: Array<{
    productId: string;
    quantity?: number;
    adjustment?: number;
    countedQuantity?: number;
  }>;
}

export interface RevenueReport {
  groupBy: string;
  fromDate: string;
  toDate: string;
  totalRevenue: number;
  paidOrderCount: number;
  periods: Array<{ period: string; revenue: number; paidOrderCount: number }>;
}

export interface TopSellingProduct {
  productId: string;
  productCode: string;
  productName: string;
  quantitySold: number;
  revenue: number;
}

export interface SalesBreakdown {
  fromDate: string;
  toDate: string;
  ordersByStatus: Array<{
    status: string;
    orderCount: number;
    totalAmount: number;
  }>;
  paidPaymentsByMethod: Array<{
    paymentMethod: string;
    paymentCount: number;
    totalAmount: number;
  }>;
}

export interface UserListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  isActive?: boolean;
}

export interface UpdateUserRolesRequest {
  roles: string[];
}

export interface Role {
  id: string;
  name: string;
  description?: string | null;
  createdAt: string;
  userCount: number;
  isSystemRole: boolean;
}

export interface Permission {
  code: string;
  name: string;
  description: string | null;
  module: string;
  action: string;
}

export interface RolePermissions {
  roleId: string;
  roleName: string;
  permissionCodes: string[];
  isSystemRole: boolean;
  hasFullAccess: boolean;
}

export interface UpdateRolePermissionsRequest {
  permissionCodes: string[];
}

export interface ProductQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  unitId?: string;
  minPrice?: number;
  maxPrice?: number;
  isFeatured?: boolean;
  isActive?: boolean;
  sortBy?: "name" | "code" | "sellingPrice" | "createdAt";
  sortDirection?: "asc" | "desc";
}

export interface CreateOnlineOrderRequest {
  shippingAddressId: string;
  shippingMethodId: string;
  warehouseId?: string | null;
  note?: string;
  couponCode?: string | null;
  paymentMethod: "CashOnDelivery";
  checkoutRequestId: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface AuthResponse {
  accessToken: string;
  accessTokenExpiresAt: string;
  userId: string;
  email: string;
  fullName: string;
  roles: string[];
  mustChangePassword: boolean;
  warehouseId: string | null;
  warehouseName: string | null;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  phoneNumber: string;
  password: string;
}

export interface CreateStaffAccountRequest {
  fullName: string;
  email: string;
  phoneNumber?: string;
  warehouseId: string;
  role: "Manager" | "Staff";
}

export interface StaffAccountCreatedResponse {
  user: UserResponse;
  temporaryPassword: string;
}

export interface RegisterResponse {
  userId: string;
  email: string;
  fullName: string;
  roles: string[];
}

export interface UserResponse {
  id: string;
  userName: string | null;
  email: string | null;
  fullName: string;
  phoneNumber: string | null;
  avatar: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string | null;
  roles: string[];
  warehouseId: string | null;
  warehouseName: string | null;
}

export interface UpdateUserRequest {
  fullName: string;
  email: string;
  phoneNumber?: string;
  avatar?: string;
  roles?: string[];
  warehouseId?: string | null;
}

export interface UpdateOwnProfileRequest {
  fullName: string;
  email: string;
  phoneNumber?: string | null;
  avatar?: string | null;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}
