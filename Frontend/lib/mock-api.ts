import { categories, customer, orders, products } from "../data/mock";
import type { Category, CategoryRequest, CheckoutQuoteRequest, CheckoutQuoteResponse, CreateOnlineOrderRequest, Order, PaginatedResponse, Product, ProductImage, ProductQuery, ProductRequest, Unit, UnitRequest } from "../types/api";

const mockOrdersByCheckoutRequestId = new Map<
  string,
  { fingerprint: string; order: Order }
>();

function getMockOrderFingerprint(request: CreateOnlineOrderRequest) {
  return JSON.stringify({
    shippingAddressId: request.shippingAddressId,
    shippingMethodId: request.shippingMethodId,
    warehouseId: request.warehouseId ?? null,
    note: request.note ?? null,
    couponCode: request.couponCode?.trim().toUpperCase() ?? null,
    paymentMethod: request.paymentMethod,
    items: [...request.items]
      .sort((left, right) =>
        left.productId.localeCompare(right.productId) ||
        left.quantity - right.quantity
      )
      .map(({ productId, quantity }) => ({ productId, quantity }))
  });
}

function findMockOrderForRequest(request: CreateOnlineOrderRequest) {
  const existing = mockOrdersByCheckoutRequestId.get(request.checkoutRequestId);
  if (!existing) return null;

  const fingerprint = getMockOrderFingerprint(request);
  if (existing.fingerprint !== fingerprint) {
    throw new Error("Mã yêu cầu này đã được sử dụng cho nội dung đơn hàng khác.");
  }

  return existing.order;
}

export const units: Unit[] = [
  { id: "unit-kg", name: "Kilogram", symbol: "kg", isActive: true },
  { id: "unit-box", name: "Hộp", symbol: "hộp", isActive: true },
  { id: "unit-bundle", name: "Bó", symbol: "bó", isActive: true },
  { id: "unit-bag", name: "Túi", symbol: "túi", isActive: true }
];

export async function mockUnits(): Promise<PaginatedResponse<Unit>> {
  return { items: units.filter((unit) => unit.isActive), page: 1, pageSize: 100, totalCount: units.length, totalPages: 1 };
}

export async function mockCreateUnit(request: UnitRequest) {
  const unit: Unit = { id: `unit-${Date.now()}`, ...request, isActive: true };
  units.push(unit);
  return unit;
}

export async function mockUpdateUnit(id: string, request: UnitRequest) {
  const index = units.findIndex((unit) => unit.id === id);
  if (index < 0) throw new Error("Không tìm thấy đơn vị.");
  units[index] = { ...units[index], ...request };
  return units[index];
}

export async function mockDeleteUnit(id: string) {
  const unit = units.find((item) => item.id === id);
  if (!unit) throw new Error("Không tìm thấy đơn vị.");
  unit.isActive = false;
}

export async function mockProducts(params: ProductQuery = {}): Promise<PaginatedResponse<Product>> {
  await new Promise((resolve) => setTimeout(resolve, 180));
  let result = [...products];
  if (params.search) result = result.filter((product) =>
    product.name.toLowerCase().includes(params.search!.toLowerCase()) ||
    product.code.toLowerCase().includes(params.search!.toLowerCase())
  );
  if (params.categoryId) result = result.filter((product) => product.categoryId === params.categoryId);
  if (params.unitId) result = result.filter((product) => product.unitId === params.unitId);
  if (params.minPrice !== undefined) result = result.filter((product) => product.sellingPrice >= params.minPrice!);
  if (params.maxPrice !== undefined) result = result.filter((product) => product.sellingPrice <= params.maxPrice!);
  if (params.isFeatured !== undefined) result = result.filter((product) => product.isFeatured === params.isFeatured);
  if (params.isActive !== undefined) result = result.filter((product) => product.isActive === params.isActive);
  if (params.sortBy) {
    result.sort((a, b) => {
      const left = a[params.sortBy!];
      const right = b[params.sortBy!];
      return typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right));
    });
  }
  if (params.sortDirection === "desc") result.reverse();
  const page = params.page ?? 1;
  const pageSize = params.pageSize ?? 20;
  return { items: result.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: result.length, totalPages: Math.ceil(result.length / pageSize) };
}

export async function mockProduct(id: string) {
  await new Promise((resolve) => setTimeout(resolve, 120));
  const product = products.find((item) => item.id === id);
  if (!product) throw new Error("Không tìm thấy sản phẩm.");
  return { ...product, images: product.images ?? (product.mainImageUrl ? [{ id: `${id}-image`, imageUrl: product.mainImageUrl, isMain: true, sortOrder: 0 }] : []) };
}

export async function mockCreateProduct(request: ProductRequest) {
  const product: Product = {
    ...request,
    id: `prod-${Date.now()}`,
    categoryName: categories.find((item) => item.id === request.categoryId)?.name ?? "",
    unitName: request.unitId,
    description: request.description ?? null,
    shortDescription: request.shortDescription ?? null,
    expiryDays: request.expiryDays ?? 0,
    createdAt: new Date().toISOString(),
    updatedAt: null,
    mainImageUrl: ""
  };
  products.unshift(product);
  return product;
}

export async function mockUpdateProduct(id: string, request: ProductRequest) {
  const index = products.findIndex((product) => product.id === id);
  if (index < 0) throw new Error("Không tìm thấy sản phẩm.");
  products[index] = {
    ...products[index],
    ...request,
    categoryName: categories.find((item) => item.id === request.categoryId)?.name ?? "",
    unitName: request.unitId,
    description: request.description ?? null,
    shortDescription: request.shortDescription ?? null,
    expiryDays: request.expiryDays ?? 0,
    updatedAt: new Date().toISOString()
  };
  return products[index];
}

export async function mockDeleteProduct(id: string) {
  const index = products.findIndex((product) => product.id === id);
  if (index < 0) throw new Error("Không tìm thấy sản phẩm.");
  products.splice(index, 1);
}

export async function mockCategories(params: { search?: string; isActive?: boolean } = {}): Promise<PaginatedResponse<Category>> {
  let result = [...categories];
  if (params.search) result = result.filter((item) => item.name.toLowerCase().includes(params.search!.toLowerCase()));
  if (params.isActive !== undefined) result = result.filter((item) => item.isActive === params.isActive);
  return { items: result, page: 1, pageSize: 100, totalCount: result.length, totalPages: 1 };
}

export async function mockCreateCategory(request: CategoryRequest) {
  const category: Category = { ...request, id: `cat-${Date.now()}`, description: request.description ?? null, parentId: request.parentId ?? null, image: request.image ?? null };
  categories.push(category);
  return category;
}

export async function mockUpdateCategory(id: string, request: CategoryRequest) {
  const index = categories.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Không tìm thấy danh mục.");
  categories[index] = { ...categories[index], ...request, description: request.description ?? null, parentId: request.parentId ?? null, image: request.image ?? null };
  return categories[index];
}

export async function mockSetCategoryStatus(id: string, isActive: boolean) {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error("Không tìm thấy danh mục.");
  category.isActive = isActive;
  return category;
}

export async function mockDeleteCategory(id: string) {
  const category = categories.find((item) => item.id === id);
  if (!category) throw new Error("Không tìm thấy danh mục.");
  if (products.some((item) => item.categoryId === id)) throw new Error("Không thể xóa danh mục đang có sản phẩm.");
  categories.splice(categories.indexOf(category), 1);
}

export async function mockUploadProductImage(id: string, file: File) {
  const product = products.find((item) => item.id === id);
  if (!product) throw new Error("Không tìm thấy sản phẩm.");
  const image: ProductImage = { id: `${id}-image-${Date.now()}`, imageUrl: URL.createObjectURL(file), isMain: !product.images?.length, sortOrder: product.images?.length ?? 0 };
  product.images = [...(product.images ?? []), image];
  if (image.isMain) product.mainImageUrl = image.imageUrl;
  return image;
}

export async function mockSetProductMainImage(id: string, imageId: string) {
  const product = products.find((item) => item.id === id);
  const image = product?.images?.find((item) => item.id === imageId);
  if (!product || !image) throw new Error("Không tìm thấy ảnh sản phẩm.");
  product.images = product.images!.map((item) => ({ ...item, isMain: item.id === imageId }));
  product.mainImageUrl = image.imageUrl;
  return image;
}

export async function mockDeleteProductImage(id: string, imageId: string) {
  const product = products.find((item) => item.id === id);
  if (!product?.images?.some((item) => item.id === imageId)) throw new Error("Không tìm thấy ảnh sản phẩm.");
  const remaining = product.images.filter((item) => item.id !== imageId);
  if (product.images.find((item) => item.id === imageId)?.isMain && remaining.length) remaining[0].isMain = true;
  product.images = remaining;
  product.mainImageUrl = remaining.find((item) => item.isMain)?.imageUrl ?? "";
}

export async function mockOrder(request: CreateOnlineOrderRequest): Promise<Order> {
  const existingOrder = findMockOrderForRequest(request);
  if (existingOrder) return existingOrder;

  await new Promise((resolve) => setTimeout(resolve, 450));
  const concurrentOrder = findMockOrderForRequest(request);
  if (concurrentOrder) return concurrentOrder;

  const details = request.items.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId)!;
    return { productId: product.id, productCode: product.code, productName: product.name, quantity: item.quantity, unitPrice: product.sellingPrice, discount: 0, totalPrice: product.sellingPrice * item.quantity };
  });
  const subTotal = details.reduce((sum, item) => sum + item.totalPrice, 0);
  const order: Order = { id: `order-${Date.now()}`, code: `AGR-2026-${String(orders.length + 9882)}`, warehouseId: request.warehouseId ?? null, customerId: null, userId: null, orderDate: new Date().toISOString(), status: "Pending", shippingAddressId: request.shippingAddressId, shippingMethodId: request.shippingMethodId, subTotal, discountAmount: 0, shippingFee: 0, totalAmount: subTotal, note: request.note ?? null, couponId: null, details, paymentMethod: "CashOnDelivery", paymentStatus: "Pending" };
  orders.unshift(order);
  mockOrdersByCheckoutRequestId.set(request.checkoutRequestId, {
    fingerprint: getMockOrderFingerprint(request),
    order
  });
  return order;
}

export async function mockCheckoutQuote(
  request: CheckoutQuoteRequest,
  shippingFee: number
): Promise<CheckoutQuoteResponse> {
  await new Promise((resolve) => setTimeout(resolve, 180));
  if (request.couponCode?.trim()) {
    throw new Error("Voucher cần được kiểm tra bởi API. Tắt chế độ mock để áp dụng mã.");
  }

  const items = request.items.map((item) => {
    const product = products.find((candidate) => candidate.id === item.productId);
    if (!product) throw new Error("Không tìm thấy sản phẩm trong dữ liệu mô phỏng.");
    return {
      productId: product.id,
      productCode: product.code,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: product.sellingPrice,
      totalPrice: product.sellingPrice * item.quantity
    };
  });
  const subTotal = items.reduce((total, item) => total + item.totalPrice, 0);

  return {
    items,
    subTotal,
    couponId: null,
    couponCode: null,
    discountAmount: 0,
    shippingFee,
    totalAmount: subTotal + shippingFee,
    availableCoupons: []
  };
}

export { categories, customer, orders };
