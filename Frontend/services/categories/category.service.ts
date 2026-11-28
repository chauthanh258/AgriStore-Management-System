import apiClient from "../../lib/axios/client";
import type { Category, CategoryRequest, PaginatedResponse } from "../../types/api";

export async function getCategories(params: { search?: string; isActive?: boolean } = {}) {
  const pageSize = 100;
  const firstPageResponse = await apiClient.get<PaginatedResponse<Category>>("/api/categories", {
    params: { page: 1, pageSize, ...params },
  });
  const firstPage = firstPageResponse.data;
  const items = [...firstPage.items];

  for (let page = 2; page <= firstPage.totalPages; page += 1) {
    const response = await apiClient.get<PaginatedResponse<Category>>("/api/categories", {
      params: { page, pageSize, ...params },
    });
    items.push(...response.data.items);
  }

  return { ...firstPage, items };
}

export async function createCategory(request: CategoryRequest) {
  const response = await apiClient.post<Category>("/api/categories", request);
  return response.data;
}

export async function getCategoryById(id: string) {
  const response = await apiClient.get<Category>(`/api/categories/${id}`);
  return response.data;
}

export async function updateCategory(id: string, request: CategoryRequest) {
  const response = await apiClient.put<Category>(`/api/categories/${id}`, request);
  return response.data;
}

export async function setCategoryStatus(id: string, isActive: boolean) {
  const response = await apiClient.patch<Category>(`/api/categories/${id}/status`, { isActive });
  return response.data;
}

export async function deleteCategory(id: string) {
  await apiClient.delete(`/api/categories/${id}`);
}
