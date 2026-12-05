import apiClient from "../../lib/axios/client";
import type {
  AccountOrderListResponse,
  CreateOnlineOrderRequest,
  Order
} from "../../types/api";

export async function createOnlineOrder(request: CreateOnlineOrderRequest) {
  const response = await apiClient.post<Order>("/api/orders/online", request);
  return response.data;
}

export async function getAccountOrders(params: { page?: number; pageSize?: number; orderId?: string } = {}) {
  const response = await apiClient.get<AccountOrderListResponse>("/api/account/orders", { params });
  return response.data;
}
