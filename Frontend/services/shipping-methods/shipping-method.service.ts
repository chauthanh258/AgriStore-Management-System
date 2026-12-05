import apiClient from "../../lib/axios/client";
import type { PaginatedResponse } from "../../types/api";
import type { ShippingMethod, ShippingMethodRequest } from "../../types/shipping-method";

export async function getShippingMethods(params: { isActive?: boolean } = {}) {
  const pageSize = 100;
  const firstResponse = await apiClient.get<PaginatedResponse<ShippingMethod>>(
    "/api/shipping-methods",
    { params: { page: 1, pageSize, ...params } }
  );
  const firstPage = firstResponse.data;
  const items = [...firstPage.items];

  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const response = await apiClient.get<PaginatedResponse<ShippingMethod>>(
      "/api/shipping-methods",
      { params: { page, pageSize, ...params } }
    );
    items.push(...response.data.items);
  }

  return { ...firstPage, items };
}

export async function createShippingMethod(request: ShippingMethodRequest) {
  const response = await apiClient.post<ShippingMethod>("/api/shipping-methods", request);
  return response.data;
}

export async function updateShippingMethod(id: string, request: ShippingMethodRequest) {
  const response = await apiClient.put<ShippingMethod>(`/api/shipping-methods/${id}`, request);
  return response.data;
}

export async function deleteShippingMethod(id: string) {
  await apiClient.delete(`/api/shipping-methods/${id}`);
}

