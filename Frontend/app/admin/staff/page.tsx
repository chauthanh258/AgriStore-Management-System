"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  AdminModal,
  DataTable,
  IconButton,
  PageHeader,
  StatusBadge
} from "../../../components/admin/admin-ui";
import { users as mockUsers } from "../../../data/admin-mock";
import { useAuth } from "../../../providers/auth-provider";
import {
  createStaffAccount,
  deleteUserById,
  getUserById,
  getUsers,
  setUserStatus,
  updateUser
} from "../../../services/users/user.service";
import {
  getPermissions,
  getRolePermissions,
  getRoles,
  updateRolePermissions
} from "../../../services/roles/role.service";
import { getWarehouses } from "../../../services/warehouses/warehouse.service";
import type {
  Permission,
  Role,
  UpdateRolePermissionsRequest,
  UpdateUserRequest,
  UserResponse,
  Warehouse
} from "../../../types/api";
import type { AdminUser } from "../../../types/admin";
import { Plus, Edit, Trash2, UserCheck, UserX } from "lucide-react";

const useMock = process.env.NEXT_PUBLIC_USE_MOCK_API !== "false";

const SYSTEM_ROLES = ["Admin", "Manager", "Staff", "Customer"] as const;
const STAFF_LIST_ROLES = ["Admin", "Manager", "Staff"] as const;
const MOCK_PERMISSIONS: Permission[] = [
  { code: "users.read", name: "Xem người dùng", description: null, module: "users", action: "read" },
  { code: "users.manage", name: "Quản lý người dùng", description: null, module: "users", action: "manage" },
  { code: "users.assign_roles", name: "Gán vai trò", description: null, module: "users", action: "assign_roles" },
  { code: "roles.manage", name: "Quản lý vai trò", description: null, module: "roles", action: "manage" },
  { code: "roles.assign_permissions", name: "Gán permission cho vai trò", description: null, module: "roles", action: "assign_permissions" },
  { code: "products.view", name: "Xem sản phẩm", description: null, module: "products", action: "view" },
  { code: "products.manage", name: "Quản lý sản phẩm", description: null, module: "products", action: "manage" },
  { code: "catalog.manage", name: "Quản lý danh mục", description: null, module: "catalog", action: "manage" },
  { code: "operations.manage", name: "Quản lý vận hành", description: null, module: "operations", action: "manage" },
  { code: "customers.manage", name: "Quản lý khách hàng", description: null, module: "customers", action: "manage" },
  { code: "reports.view", name: "Xem báo cáo", description: null, module: "reports", action: "view" }
];
const MOCK_ROLE_PERMISSIONS: Record<string, string[]> = {
  Admin: [],
  Manager: [
    "users.read", "users.manage", "products.view", "products.manage",
    "catalog.manage", "operations.manage", "customers.manage", "reports.view"
  ],
  Staff: ["operations.manage", "reports.view"],
  Customer: ["products.view"]
};
const MOCK_WAREHOUSES: Warehouse[] = [
  {
    id: "warehouse-dalat",
    name: "Kho Tổng Đà Lạt",
    address: "Đà Lạt",
    phone: null,
    isDefault: true,
    isActive: true
  },
  {
    id: "warehouse-quan3",
    name: "Kho Chi nhánh Quận 3",
    address: "Quận 3",
    phone: null,
    isDefault: false,
    isActive: true
  }
];
const MODULE_LABELS: Record<string, string> = {
  users: "Người dùng",
  roles: "Vai trò",
  products: "Sản phẩm",
  catalog: "Danh mục & đơn vị",
  operations: "Vận hành",
  customers: "Khách hàng",
  reports: "Báo cáo"
};

interface UserFormData extends UpdateUserRequest {
  isActive: boolean;
}

const emptyUserForm: UserFormData = {
  fullName: "",
  email: "",
  phoneNumber: "",
  avatar: "",
  roles: [],
  warehouseId: null,
  isActive: true
};

function errorMessage(error: unknown) {
  const response = (error as { response?: { data?: { detail?: string } } }).response;
  return (
    response?.data?.detail ??
    (error instanceof Error ? error.message : "Có lỗi xảy ra, vui lòng thử lại.")
  );
}

// Convert AdminUser (mock) to UserResponse (API) format
function toUserResponse(user: AdminUser | UserResponse): UserResponse {
  if ("userName" in user) {
    return user; // Already UserResponse
  }
  // Convert AdminUser to UserResponse
  return {
    id: user.id,
    userName: user.email, // Use email as username for mock
    email: user.email,
    fullName: user.fullName,
    phoneNumber: user.phoneNumber,
    avatar: null,
    isActive: user.isActive,
    createdAt: new Date().toISOString(), // Mock creation date
    updatedAt: null,
    roles: user.roles,
    warehouseId: null,
    warehouseName: null
  };
}

export default function StaffPage() {
  const { hasPermission, permissionError, session } = useAuth();
  const canViewUsers = useMock || hasPermission("users.read") || hasPermission("users.manage");
  const canManageUsers = useMock || hasPermission("users.manage");
  const canAssignRoles = useMock || hasPermission("users.assign_roles");
  const canManageRolePermissions = useMock || hasPermission("roles.assign_permissions");
  const actorIsAdmin = session?.roles.some((role) => role.toLowerCase() === "admin") ?? false;
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [apiUsers, setApiUsers] = useState<UserResponse[] | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  // User CRUD modals
  const [userModal, setUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<UserResponse | null>(null);
  const [userForm, setUserForm] = useState<UserFormData>(emptyUserForm);
  const [staffRole, setStaffRole] = useState<"Manager" | "Staff">("Staff");
  const [createdAccount, setCreatedAccount] = useState<{ email: string; temporaryPassword: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserResponse | null>(null);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [permissionRoles, setPermissionRoles] = useState<Role[]>([]);
  const [permissionCatalog, setPermissionCatalog] = useState<Permission[]>([]);
  const [permissionRoleId, setPermissionRoleId] = useState("");
  const [rolePermissionCodes, setRolePermissionCodes] = useState<string[]>([]);
  const [permissionPanelLoading, setPermissionPanelLoading] = useState(false);
  const [permissionSaving, setPermissionSaving] = useState(false);
  const [permissionLoadFailed, setPermissionLoadFailed] = useState(false);
  const permissionRequestSequence = useRef(0);
  const [warehouseList, setWarehouseList] = useState<Warehouse[]>(() =>
    useMock ? MOCK_WAREHOUSES : []
  );
  const [warehouseLoading, setWarehouseLoading] = useState(!useMock);

  // Combine API users with mock users (converted to UserResponse)
  const mockUsersConverted = mockUsers.map(toUserResponse);
  const currentUsers = apiUsers ?? (useMock ? mockUsersConverted : []);
  const staffUsers = currentUsers.filter((user) =>
    STAFF_LIST_ROLES.some((role) => user.roles.includes(role))
  );

  // Load users
  const loadUsers = useCallback(async () => {
    try {
      const result = await getUsers({ page: 1, pageSize: 100 });
      setApiUsers(result.items);
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialUsers() {
      if (!canViewUsers) {
        return;
      }
      try {
        const result = await getUsers({ page: 1, pageSize: 100 });
        if (active) setApiUsers(result.items);
      } catch (loadError) {
        if (active) {
          setError(errorMessage(loadError));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInitialUsers();
    return () => {
      active = false;
    };
  }, [canViewUsers]);

  useEffect(() => {
    let active = true;
    if (useMock) return () => {
      active = false;
    };
    getWarehouses()
      .then((result) => {
        if (active) setWarehouseList(result.filter((warehouse) => warehouse.isActive));
      })
      .catch((loadError) => {
        if (active) setError(errorMessage(loadError));
      })
      .finally(() => {
        if (active) setWarehouseLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (tab !== "roles") return;
    let active = true;
    const requestSequence = ++permissionRequestSequence.current;

    async function loadPermissionPanel() {
      setPermissionPanelLoading(true);
      setPermissionLoadFailed(false);
      setRolePermissionCodes([]);
      setError("");
      try {
        if (useMock) {
          const mockRoles: Role[] = SYSTEM_ROLES.map((name) => ({
            id: name,
            name,
            description: null,
            createdAt: "",
            userCount: 0,
            isSystemRole: true
          }));
          if (!active) return;
          setPermissionRoles(mockRoles);
          setPermissionCatalog(MOCK_PERMISSIONS);
          setPermissionRoleId("Manager");
          setRolePermissionCodes(MOCK_ROLE_PERMISSIONS.Manager);
          return;
        }

        const [roles, permissions] = await Promise.all([getRoles(), getPermissions()]);
        if (!active || requestSequence !== permissionRequestSequence.current) return;
        setPermissionRoles(roles);
        setPermissionCatalog(permissions);
        const firstEditableRole = roles.find((role) => role.name !== "Admin") ?? roles[0];
        setPermissionRoleId(firstEditableRole?.id ?? "");
        if (firstEditableRole) {
          const rolePermissions = await getRolePermissions(firstEditableRole.id);
          if (!active || requestSequence !== permissionRequestSequence.current) return;
          setRolePermissionCodes(rolePermissions.permissionCodes);
        } else {
          setRolePermissionCodes([]);
        }
      } catch (loadError) {
        if (active && requestSequence === permissionRequestSequence.current) {
          setError(errorMessage(loadError));
          setPermissionLoadFailed(true);
        }
      } finally {
        if (active && requestSequence === permissionRequestSequence.current) {
          setPermissionPanelLoading(false);
        }
      }
    }

    void loadPermissionPanel();
    return () => {
      active = false;
    };
  }, [tab]);

  // --- User CRUD Operations ---

  function openCreateUser() {
    setEditingUser(null);
    setUserForm({ ...emptyUserForm, isActive: true });
    setStaffRole("Staff");
    setCreatedAccount(null);
    setError("");
    setUserModal(true);
  }

  async function openEditUser(user: UserResponse) {
    try {
      const detail = useMock ? user : await getUserById(user.id);
      setEditingUser(detail);
      setUserForm({
        fullName: detail.fullName,
        email: detail.email ?? "",
        phoneNumber: detail.phoneNumber ?? "",
        avatar: detail.avatar ?? "",
        roles: detail.roles,
        warehouseId: detail.warehouseId,
        isActive: detail.isActive
      });
      setError("");
      setUserModal(true);
    } catch (loadError) {
      setError(errorMessage(loadError));
    }
  }

  async function submitUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userForm.fullName.trim() || !userForm.email.trim()) {
      setError("Họ tên và Email là bắt buộc.");
      return;
    }
    const requiresWarehouse = editingUser
      ? (userForm.roles ?? []).some((role) => role === "Manager" || role === "Staff")
      : true;
    if (requiresWarehouse && !userForm.warehouseId) {
      setError("Nhân viên phải được gán một kho đang hoạt động.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      if (editingUser) {
        const { isActive, roles, ...userFields } = userForm;
        const updateData: UpdateUserRequest = canAssignRoles
          ? { ...userFields, roles }
          : userFields;
        await updateUser(editingUser.id, updateData);
        // Handle status separately if needed
        if (isActive !== editingUser.isActive) {
          await setUserStatus(editingUser.id, isActive);
        }
      } else {
        if (useMock) {
          const newUser: UserResponse = {
            id: `user-${Date.now()}`,
            userName: userForm.email,
            email: userForm.email,
            fullName: userForm.fullName,
            phoneNumber: userForm.phoneNumber || null,
            avatar: userForm.avatar || null,
            isActive: userForm.isActive,
            createdAt: new Date().toISOString(),
            updatedAt: null,
            roles: userForm.roles ?? [],
            warehouseId: userForm.warehouseId ?? null,
            warehouseName: MOCK_WAREHOUSES.find(
              (warehouse) => warehouse.id === userForm.warehouseId
            )?.name ?? null
          };
          setApiUsers((prev) => (prev ? [newUser, ...prev] : [newUser]));
        } else {
          const created = await createStaffAccount({
            fullName: userForm.fullName.trim(),
            email: userForm.email.trim(),
            phoneNumber: userForm.phoneNumber?.trim() || undefined,
            warehouseId: userForm.warehouseId ?? "",
            role: staffRole
          });
          setCreatedAccount({
            email: created.user.email ?? userForm.email.trim(),
            temporaryPassword: created.temporaryPassword
          });
        }
      }
      setUserModal(false);
      await loadUsers();
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleUserStatus(user: UserResponse) {
    try {
      await setUserStatus(user.id, !user.isActive);
      await loadUsers();
    } catch (actionError) {
      setError(errorMessage(actionError));
    }
  }

  function deleteUser(user: UserResponse) {
    setError("");
    setDeleteTarget(user);
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    const deletedUser = deleteTarget;
    setDeleteSubmitting(true);
    setError("");
    try {
      if (useMock && deletedUser.id.startsWith("user-")) {
        setApiUsers((previous) =>
          (previous ?? mockUsersConverted).filter((user) => user.id !== deletedUser.id)
        );
      } else {
        await deleteUserById(deletedUser.id);
        await loadUsers();
      }
      setDeleteTarget(null);
      setDeleteSuccess(deletedUser.fullName);
    } catch (actionError) {
      setError(errorMessage(actionError));
    } finally {
      setDeleteSubmitting(false);
    }
  }

  // --- Role Management Operations ---

  function toggleUserRole(role: string) {
    setUserForm((current) => {
      const currentRoles = current.roles ?? [];
      return {
        ...current,
        roles: currentRoles.includes(role)
          ? currentRoles.filter((item) => item !== role)
          : [...currentRoles, role]
      };
    });
  }

  async function selectPermissionRole(roleId: string) {
    const requestSequence = ++permissionRequestSequence.current;
    setPermissionRoleId(roleId);
    if (useMock) {
      const roleName = permissionRoles.find((role) => role.id === roleId)?.name ?? "";
      setRolePermissionCodes(MOCK_ROLE_PERMISSIONS[roleName] ?? []);
      setPermissionLoadFailed(false);
      return;
    }

    setRolePermissionCodes([]);
    setPermissionLoadFailed(false);
    setPermissionPanelLoading(true);
    try {
      const rolePermissions = await getRolePermissions(roleId);
      if (requestSequence === permissionRequestSequence.current) {
        setRolePermissionCodes(rolePermissions.permissionCodes);
      }
    } catch (loadError) {
      if (requestSequence === permissionRequestSequence.current) {
        setError(errorMessage(loadError));
        setPermissionLoadFailed(true);
      }
    } finally {
      if (requestSequence === permissionRequestSequence.current) {
        setPermissionPanelLoading(false);
      }
    }
  }

  function togglePermission(code: string) {
    setRolePermissionCodes((current) =>
      current.includes(code) ? current.filter((item) => item !== code) : [...current, code]
    );
  }

  async function saveRolePermissions() {
    const role = permissionRoles.find((item) => item.id === permissionRoleId);
    if (!role || role.name === "Admin") return;

    setPermissionSaving(true);
    setError("");
    try {
      if (!useMock) {
        const request: UpdateRolePermissionsRequest = { permissionCodes: rolePermissionCodes };
        const saved = await updateRolePermissions(role.id, request);
        setRolePermissionCodes(saved.permissionCodes);
      } else {
        MOCK_ROLE_PERMISSIONS[role.name] = rolePermissionCodes;
      }
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setPermissionSaving(false);
    }
  }

  // --- Render ---

  return (
    <>
      {(error || permissionError) && (
        <div className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-xs text-red-700">{error || permissionError}</div>
      )}
      <PageHeader
        eyebrow="HỆ THỐNG & BẢO MẬT › NHÂN VIÊN & PHÂN QUYỀN (RBAC)"
        title="Quản Lý Nhân Viên & Phân Quyền Hệ Thống"
        description="Quản lý danh sách tài khoản, vai trò, quyền truy cập và audit log."
        action={
          tab === "users" && canManageUsers && (
            <button
              onClick={openCreateUser}
              className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white flex items-center gap-1"
            >
              <Plus className="h-4 w-4" /> Thêm Nhân Viên Mới (F1)
            </button>
          )
        }
      />
      <div className="mb-4 flex gap-2 border-b border-[#dfe8dd]">
        <button
          onClick={() => setTab("users")}
          className={
            `px-4 py-3 text-xs font-bold ${tab === "users" ? "border-b-2 border-[#006948] text-[#006948]" : "text-[#66736a]"}`
          }
        >
          Danh sách nhân viên
        </button>
        {canManageRolePermissions && <button
          onClick={() => setTab("roles")}
          className={
            `px-4 py-3 text-xs font-bold ${tab === "roles" ? "border-b-2 border-[#006948] text-[#006948]" : "text-[#66736a]"}`
          }
        >
          Phân quyền
        </button>}
      </div>

      {tab === "users" ? !canViewUsers ? (
        <div className="rounded-xl border border-[#dfe8dd] bg-white p-8 text-center text-sm text-[#66736a]">
          Tài khoản hiện tại không có permission xem danh sách người dùng.
        </div>
      ) : (
        <div className="rounded-xl border border-[#dfe8dd] bg-white p-4">
          <DataTable headers={["Mã NV & Họ tên", "Tài khoản & Liên hệ", "Vai trò phân quyền", "Kho phụ trách", "Trạng thái", "Thao tác"]}>
            {loading ? (
              <tr>
                <td className="px-3 py-6 text-center" colSpan={6}>
                  Đang tải...
                </td>
              </tr>
            ) : (
              staffUsers.map((user) => (
                <tr className="hover:bg-[#f8fbf7]" key={user.id}>
                  <td className="px-3 py-3">
                    <b>{user.fullName}</b>
                    <small className="block text-[10px] text-[#66736a]">{user.id}</small>
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-[#006948]">{user.email ?? "—"}</span>
                    <small className="block text-[10px] text-[#66736a]">{user.phoneNumber ?? "—"}</small>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {user.roles.map((role) => (
                        <StatusBadge key={role} tone="blue">{role}</StatusBadge>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className="text-[#006948]">{user.warehouseName ?? "—"}</span>
                    {user.warehouseId && (
                      <small className="block text-[10px] text-[#66736a]">{user.warehouseId}</small>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge tone={user.isActive ? "green" : "gray"}>
                      {user.isActive ? "Đang hoạt động" : "Đã khóa"}
                    </StatusBadge>
                  </td>
                  <td className="space-x-2 px-3 py-3">
                    {canManageUsers && (
                      !user.roles.some((role) => role.toLowerCase() === "admin") || actorIsAdmin
                    ) && (
                      <>
                        <IconButton label={`Sửa ${user.fullName}`} onClick={() => openEditUser(user)}>
                          <Edit className="h-4 w-4" />
                        </IconButton>
                        <IconButton
                          label={user.isActive ? `Khóa ${user.fullName}` : `Mở khóa ${user.fullName}`}
                          onClick={() => toggleUserStatus(user)}
                        >
                          {user.isActive ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        </IconButton>
                        {canAssignRoles && (
                          <IconButton
                            label={`Xóa ${user.fullName}`}
                            tone="danger"
                            onClick={() => deleteUser(user)}
                          >
                            <Trash2 className="h-4 w-4" />
                        </IconButton>)}
                      </>
                    )}
                  </td>
                </tr>
              ))
            )}
          </DataTable>
          {!loading && staffUsers.length === 0 && (
            <div className="mt-4 text-center text-[#66736a] text-sm">Chưa có nhân viên nào.</div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-[#dfe8dd] bg-white p-5">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <label className="min-w-60 text-xs font-semibold text-[#33443a]">
              Vai trò cần cấu hình
              <select
                className="mt-2 block w-full rounded-lg border border-[#dfe8dd] bg-white p-3"
                value={permissionRoleId}
                onChange={(event) => void selectPermissionRole(event.target.value)}
                disabled={permissionPanelLoading || permissionSaving || permissionRoles.length === 0}
              >
                {permissionRoles.map((role) => (
                  <option key={role.id} value={role.id}>{role.name}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={saveRolePermissions}
              disabled={permissionSaving || permissionPanelLoading || permissionLoadFailed || !permissionRoleId || permissionRoles.find((role) => role.id === permissionRoleId)?.name === "Admin"}
              className="rounded-lg bg-[#006948] px-4 py-3 text-xs font-bold text-white disabled:opacity-50"
            >
              {permissionSaving ? "Đang lưu..." : "Lưu permission"}
            </button>
          </div>
          {permissionPanelLoading ? (
            <p className="py-8 text-center text-sm text-[#66736a]">Đang tải danh mục quyền...</p>
          ) : permissionRoles.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#66736a]">Chưa có role để cấu hình.</p>
          ) : permissionRoles.find((role) => role.id === permissionRoleId)?.name === "Admin" ? (
            <div className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">
              Admin luôn có toàn quyền; không cần gán permission riêng.
            </div>
          ) : (
            <div className="space-y-5">
              <p className="text-xs text-[#66736a]">
                Permission được cấp cho mọi người dùng đang thuộc role này. Backend vẫn kiểm tra quyền trên từng API.
              </p>
              {[...new Set(permissionCatalog.map((permission) => permission.module))].map((module) => (
                <section key={module} className="rounded-lg border border-[#e7eee5]">
                  <h3 className="border-b border-[#e7eee5] bg-[#f8fbf7] px-4 py-3 text-sm font-bold text-[#33443a]">
                    {MODULE_LABELS[module] ?? module}
                  </h3>
                  <div className="grid gap-3 p-4 sm:grid-cols-2">
                    {permissionCatalog
                      .filter((permission) => permission.module === module)
                      .map((permission) => (
                        <label key={permission.code} className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={rolePermissionCodes.includes(permission.code)}
                            onChange={() => togglePermission(permission.code)}
                            disabled={permissionPanelLoading || permissionSaving || permissionLoadFailed}
                            className="mt-0.5 h-4 w-4 rounded border-[#dfe8dd] text-[#006948] focus:ring-[#9bd2b9]"
                          />
                          <span>
                            <span className="block text-xs font-semibold text-[#33443a]">{permission.name}</span>
                            <span className="mt-1 block text-[10px] text-[#66736a]">
                              {permission.description ?? permission.code}
                            </span>
                          </span>
                        </label>
                      ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create/Edit User Modal */}
      {userModal && (
        <AdminModal
          title={editingUser ? "Sửa nhân viên" : "Thêm nhân viên mới"}
          description="Thông tin tài khoản và phân quyền cơ bản."
          onClose={() => setUserModal(false)}
          footer={
            <>
              <button type="button" className="rounded-lg border px-4 py-2 text-xs" onClick={() => setUserModal(false)}>
                Hủy
              </button>
              <button
                type="submit"
                form="user-form"
                disabled={submitting}
                className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {submitting ? "Đang lưu..." : editingUser ? "Cập nhật nhân viên" : "Tạo nhân viên"}
              </button>
            </>
          }
        >
          <form id="user-form" onSubmit={submitUser} className="grid gap-4 sm:grid-cols-2 text-xs">
            <label className="text-xs">
              Họ tên <span className="text-red-500">*</span>
              <input
                required
                className="mt-1 w-full rounded-lg border p-3"
                value={userForm.fullName}
                onChange={(event) => setUserForm({ ...userForm, fullName: event.target.value })}
                placeholder="Nguyễn Văn An"
              />
            </label>
            <label className="text-xs">
              Email <span className="text-red-500">*</span>
              <input
                required
                type="email"
                className="mt-1 w-full rounded-lg border p-3"
                value={userForm.email}
                onChange={(event) => setUserForm({ ...userForm, email: event.target.value })}
                placeholder="an.nguyen@agristore.vn"
              />
            </label>
            <label className="text-xs">
              Số điện thoại
              <input
                className="mt-1 w-full rounded-lg border p-3"
                value={userForm.phoneNumber ?? ""}
                onChange={(event) => setUserForm({ ...userForm, phoneNumber: event.target.value })}
                placeholder="0901 234 567"
              />
            </label>
            <label className="text-xs">
              Avatar URL
              <input
                className="mt-1 w-full rounded-lg border p-3"
                value={userForm.avatar ?? ""}
                onChange={(event) => setUserForm({ ...userForm, avatar: event.target.value })}
                placeholder="https://example.com/avatar.jpg"
              />
            </label>
            {canAssignRoles && <label className="text-xs sm:col-span-2">
              {editingUser ? "Vai trò" : "Vai trò nhân viên"}
              {!editingUser && (
                <select
                  className="mt-1 w-full rounded-lg border p-3"
                  value={staffRole}
                  onChange={(event) => setStaffRole(event.target.value as "Manager" | "Staff")}
                >
                  <option value="Staff">Staff</option>
                  {session?.roles.includes("Admin") && <option value="Manager">Manager</option>}
                </select>
              )}
              {editingUser && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {SYSTEM_ROLES.map((role) => (
                    <label key={role} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={(userForm.roles ?? []).includes(role)}
                        onChange={() => toggleUserRole(role)}
                        className="h-4 w-4 rounded border-[#dfe8dd] text-[#006948] focus:ring-[#9bd2b9]"
                      />
                      <span>{role}</span>
                    </label>
                  ))}
                </div>
              )}
            </label>}
            {canManageUsers && <label className="text-xs sm:col-span-2">
              Kho phụ trách <span className="text-red-500">*</span>
              <select
                required
                disabled={warehouseLoading}
                className="mt-1 w-full rounded-lg border p-3"
                value={userForm.warehouseId ?? ""}
                onChange={(event) => setUserForm({ ...userForm, warehouseId: event.target.value || null })}
              >
                <option value="">Chọn kho</option>
                {warehouseList.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>
                ))}
              </select>
              {warehouseLoading && (
                <span className="mt-1 block text-[10px] text-[#66736a]">Đang tải danh sách kho...</span>
              )}
            </label>}
            <label className="text-xs sm:col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                checked={userForm.isActive ?? true}
                onChange={(event) => setUserForm({ ...userForm, isActive: event.target.checked })}
                className="h-4 w-4 rounded border-[#dfe8dd] text-[#006948] focus:ring-[#9bd2b9]"
              />
              <span>Đang hoạt động</span>
            </label>
            {error && (
              <div className="col-span-2 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>
            )}
          </form>
        </AdminModal>
      )}

      {createdAccount && (
        <AdminModal
          title="Tài khoản nhân viên đã được tạo"
          description="Hãy chuyển thông tin mật khẩu tạm cho nhân viên qua kênh an toàn. Mật khẩu này chỉ hiển thị lần này."
          onClose={() => setCreatedAccount(null)}
          footer={
            <button
              type="button"
              className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white"
              onClick={() => setCreatedAccount(null)}
            >
              Đã lưu an toàn
            </button>
          }
        >
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs text-[#66736a]">Email đăng nhập</p>
              <p className="mt-1 font-semibold">{createdAccount.email}</p>
            </div>
            <div>
              <p className="text-xs text-[#66736a]">Mật khẩu tạm (hiển thị một lần)</p>
              <code className="mt-1 block select-all rounded-lg bg-[#f1f6ee] p-3 font-mono font-bold">
                {createdAccount.temporaryPassword}
              </code>
            </div>
            <p className="text-xs text-[#66736a]">
              Nhân viên sẽ phải đổi mật khẩu này trước khi truy cập các chức năng quản trị.
            </p>
          </div>
        </AdminModal>
      )}

      {deleteTarget && (
        <AdminModal
          title="Xác nhận xóa nhân viên"
          description="Thao tác này sẽ xóa vĩnh viễn tài khoản và không thể hoàn tác."
          onClose={() => {
            if (!deleteSubmitting) setDeleteTarget(null);
          }}
          footer={
            <>
              <button
                type="button"
                className="rounded-lg border px-4 py-2 text-xs"
                onClick={() => setDeleteTarget(null)}
                disabled={deleteSubmitting}
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteUser()}
                disabled={deleteSubmitting}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              >
                {deleteSubmitting ? "Đang xóa..." : "Xóa vĩnh viễn"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <p>Bạn sắp xóa tài khoản nhân viên:</p>
            <p className="rounded-lg bg-red-50 p-3 font-semibold text-red-700">{deleteTarget.fullName}</p>
            {error && <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          </div>
        </AdminModal>
      )}
      {deleteSuccess && (
        <AdminModal
          title="Xóa nhân viên thành công"
          description="Tài khoản đã được xóa khỏi hệ thống."
          onClose={() => setDeleteSuccess(null)}
          footer={
            <button
              type="button"
              className="rounded-lg bg-[#006948] px-4 py-2 text-xs font-bold text-white"
              onClick={() => setDeleteSuccess(null)}
            >
              Đóng
            </button>
          }
        >
          <p>
            Đã xóa tài khoản <strong>{deleteSuccess}</strong>.
          </p>
          {error && <div role="alert" className="mt-3 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">{error}</div>}
        </AdminModal>
      )}
    </>
  );
}