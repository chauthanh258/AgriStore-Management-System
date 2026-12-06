import apiClient from "../../lib/axios/client";
import type { Coupon, CouponRequest, PaginatedResponse } from "../../types/api";

export async function getCoupons(params: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
} = {}) {
  const response = await apiClient.get<PaginatedResponse<Coupon>>("/api/coupons", { params });
  return response.data;
}

export async function createCoupon(request: CouponRequest) {
  const response = await apiClient.post<Coupon>("/api/coupons", request);
  return response.data;
}

export async function updateCoupon(id: string, request: CouponRequest) {
  const response = await apiClient.put<Coupon>(`/api/coupons/${id}`, request);
  return response.data;
}

export async function deleteCoupon(id: string) {
  await apiClient.delete(`/api/coupons/${id}`);
}
