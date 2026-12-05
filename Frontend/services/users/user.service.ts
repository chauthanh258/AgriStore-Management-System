import apiClient from "../../lib/axios/client";
import type {
  CreateStaffAccountRequest,
  PaginatedResponse,
  StaffAccountCreatedResponse,
  UpdateOwnProfileRequest,
  UpdateUserRequest,
  UserListQuery,
  UserResponse
} from "../../types/api";

export async function getMyProfile() {
  const response = await apiClient.get<UserResponse>("/api/users/me");
  return response.data;
}

export async function updateMyProfile(request: UpdateOwnProfileRequest) {
  const response = await apiClient.put<UserResponse>("/api/users/me", request);
  return response.data;
}

export async function createStaffAccount(request: CreateStaffAccountRequest) {
  const response = await apiClient.post<StaffAccountCreatedResponse>("/api/users/staff", request);
  return response.data;
}

export async function getUsers(params: UserListQuery = {}) {
  const response = await apiClient.get<PaginatedResponse<UserResponse>>("/api/users", { params });
  return response.data;
}

export async function getUserById(id: string) {
  const response = await apiClient.get<UserResponse>(`/api/users/${id}`);
  return response.data;
}

export async function updateUser(id: string, request: UpdateUserRequest) {
  const response = await apiClient.put<UserResponse>(`/api/users/${id}`, request);
  return response.data;
}

export async function setUserStatus(id: string, isActive: boolean) {
  const response = await apiClient.patch<UserResponse>(`/api/users/${id}/status`, { isActive });
  return response.data;
}

export async function deleteUserById(id: string) {
  await apiClient.delete(`/api/users/${id}`);
}

export async function addUserRole(id: string, roleName: string) {
  const response = await apiClient.post<{ userId: string; roles: string[] }>(
    `/api/users/${id}/roles/${encodeURIComponent(roleName)}`
  );
  return response.data;
}

export async function removeUserRole(id: string, roleName: string) {
  const response = await apiClient.delete<{ userId: string; roles: string[] }>(
    `/api/users/${id}/roles/${encodeURIComponent(roleName)}`
  );
  return response.data;
}
