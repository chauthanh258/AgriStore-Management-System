import apiClient from "../../lib/axios/client";
import type {
  AccountOrderListQuery,
  AccountOrderListResponse,
  CheckoutQuoteRequest,
  CheckoutQuoteResponse,
  CreateOnlineOrderRequest,
  CustomerOrderDetailResponse,
  Order
} from "../../types/api";

export async function createOnlineOrder(request: CreateOnlineOrderRequest) {
  const response = await apiClient.post<Order>("/api/orders/online", request);
  return response.data;
}

export async function getCheckoutQuote(request: CheckoutQuoteRequest) {
  const response = await apiClient.post<CheckoutQuoteResponse>(
    "/api/account/checkout/quote",
    request
  );
  return response.data;
}

export async function getAccountOrders(params: AccountOrderListQuery = {}) {
  const response = await apiClient.get<AccountOrderListResponse>("/api/account/orders", { params });
  return response.data;
}

export async function getAccountOrderDetails(orderId: string) {
  const response = await apiClient.get<CustomerOrderDetailResponse>(
    `/api/account/orders/${orderId}`
  );
  return response.data;
}
